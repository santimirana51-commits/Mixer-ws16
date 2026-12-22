import type { MixerState } from '../types/mixer';

export interface JuceFileEntry {
  filename: string;
  language: string;
  content: string;
}

export function generateJuceProject(state: MixerState): JuceFileEntry[] {
  const inputChannels = state.channels.filter((c) => c.stripKind === 'input');
  const channelInitializers = inputChannels
    .map(
      (ch) =>
        `    { "${ch.name.replace(/"/g, '')}", juce::Colour (0xff${(ch.color === '#222427' ? '#24E0E8' : ch.color).replace('#', '')}), ${ch.gainDb.toFixed(1)}f, ${ch.faderDb.toFixed(1)}f, ${ch.pan.toFixed(2)}f, ${ch.hpfEnabled ? 'true' : 'false'}, ${ch.hpfFreq.toFixed(1)}f, ${ch.eqLowDb.toFixed(1)}f, ${ch.eqLowMidDb.toFixed(1)}f, ${ch.eqHighMidDb.toFixed(1)}f, ${ch.eqHighDb.toFixed(1)}f, ${ch.fxSends[0].toFixed(2)}f, ${ch.fxSends[1].toFixed(2)}f, ${ch.mute ? 'true' : 'false'} }`,
    )
    .join(',\n');

  const cmake = `cmake_minimum_required(VERSION 3.22)
project(XAirJuceMixer VERSION 1.8.1 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

include(FetchContent)
FetchContent_Declare(
    JUCE
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 8.0.4
)
FetchContent_MakeAvailable(JUCE)

juce_add_gui_app(XAirJuceMixer
    PRODUCT_NAME "Konsol X-AIR JUCE"
    COMPANY_NAME "StudioAudio"
    MICROPHONE_PERMISSION_ENABLED TRUE
    MICROPHONE_PERMISSION_TEXT "Diperlukan untuk input kanal mikrofon live."
)

target_sources(XAirJuceMixer PRIVATE
    Source/Main.cpp
    Source/MixerEngine.h
    Source/MixerEngine.cpp
    Source/OscBridge.h
    Source/OscBridge.cpp
    Source/MainComponent.h
    Source/MainComponent.cpp
)

target_link_libraries(XAirJuceMixer PRIVATE
    juce::juce_audio_basics
    juce::juce_audio_devices
    juce::juce_audio_formats
    juce::juce_audio_processors
    juce::juce_audio_utils
    juce::juce_dsp
    juce::juce_gui_basics
    juce::juce_gui_extra
    juce::juce_osc
PUBLIC
    juce::juce_recommended_config_flags
    juce::juce_recommended_lto_flags
    juce::juce_recommended_warning_flags
)
`;

  const mainCpp = `#include <JuceHeader.h>
#include "MainComponent.h"

class XAirJuceApplication : public juce::JUCEApplication
{
public:
    const juce::String getApplicationName() override       { return "Konsol X-AIR JUCE"; }
    const juce::String getApplicationVersion() override    { return "1.8.1"; }
    bool moreThanOneInstanceAllowed() override             { return true; }

    void initialise (const juce::String& commandLine) override
    {
        bool startFullScreen = commandLine.contains ("--full") || commandLine.contains ("-l");
        bool syncMixerToPc = commandLine.contains ("--sync_mixer2pc");
        bool syncPcToMixer = commandLine.contains ("--sync_pc2mixer");
        juce::String ipAddress = "192.168.1.100";

        auto tokens = juce::StringArray::fromTokens (commandLine, " ", "\"");
        int ipIdx = tokens.indexOf ("--ipaddress");
        if (ipIdx >= 0 && ipIdx + 1 < tokens.size())
            ipAddress = tokens[ipIdx + 1];

        mainWindow.reset (new MainWindow (getApplicationName(), startFullScreen, ipAddress, syncMixerToPc, syncPcToMixer));
    }

    void shutdown() override { mainWindow = nullptr; }
    void systemRequestedQuit() override { quit(); }

    class MainWindow : public juce::DocumentWindow
    {
    public:
        MainWindow (juce::String name, bool fullScreen, const juce::String& ip, bool syncM2P, bool syncP2M)
            : DocumentWindow (name, juce::Colour (0xff222427), DocumentWindow::allButtons)
        {
            setUsingNativeTitleBar (true);
            setContentOwned (new MainComponent (ip, syncM2P, syncP2M), true);
            setResizable (true, true);
            setResizeLimits (960, 560, 3840, 2160);
            centreWithSize (1440, 820);
            if (fullScreen) setFullScreen (true);
            setVisible (true);
        }

        void closeButtonPressed() override
        {
            JUCEApplication::getInstance()->systemRequestedQuit();
        }
    };

private:
    std::unique_ptr<MainWindow> mainWindow;
};

START_JUCE_APPLICATION (XAirJuceApplication)
`;

  const mixerEngineH = `#pragma once
#include <JuceHeader.h>
#include <array>
#include <atomic>

struct ChannelParams
{
    juce::String name;
    juce::Colour tapeColour;
    float gainDb = 0.0f;
    float faderDb = 0.0f;
    float pan = 0.0f;
    bool hpfEnabled = false;
    float hpfFreq = 80.0f;
    float eqLowDb = 0.0f;
    float eqLowMidDb = 0.0f;
    float eqHighMidDb = 0.0f;
    float eqHighDb = 0.0f;
    float fx1Send = 0.0f;
    float fx2Send = 0.0f;
    bool muted = false;
    bool solo = false;
};

class MixerEngine
{
public:
    static constexpr int kNumChannels = ${inputChannels.length};

    MixerEngine();
    void prepare (const juce::dsp::ProcessSpec& spec);
    void processBlock (juce::AudioBuffer<float>& output, const juce::AudioBuffer<float>& input);

    ChannelParams& getChannel (int index) noexcept { return channels[static_cast<size_t> (index)]; }
    void setMasterFaderDb (float db) noexcept      { masterFaderDb.store (db); }
    float getChannelPeak (int index) const noexcept { return channelPeaks[static_cast<size_t> (index)].load(); }

private:
    std::array<ChannelParams, kNumChannels> channels;
    std::array<std::atomic<float>, kNumChannels> channelPeaks {};
    juce::dsp::Reverb reverb;
    juce::dsp::Limiter<float> masterLimiter;
    std::atomic<float> masterFaderDb { ${state.master.faderDb.toFixed(1)}f };
};
`;

  const mixerEngineCpp = `#include "MixerEngine.h"

MixerEngine::MixerEngine()
{
    channels = {{
${channelInitializers}
    }};
}

void MixerEngine::prepare (const juce::dsp::ProcessSpec& spec)
{
    reverb.prepare (spec);
    juce::dsp::Reverb::Parameters rp;
    rp.roomSize = juce::jlimit (0.1f, 0.95f, ${((state.master.reverbDecay / 4.5) * 0.9).toFixed(2)}f);
    rp.wetLevel = ${(state.master.reverbMix * 0.5).toFixed(2)}f;
    reverb.setParameters (rp);
    masterLimiter.prepare (spec);
    masterLimiter.setThreshold (-1.0f);
    masterLimiter.setRelease (80.0f);
}

void MixerEngine::processBlock (juce::AudioBuffer<float>& output,
                                const juce::AudioBuffer<float>& input)
{
    output.clear();
    const int numSamples = output.getNumSamples();
    bool anySolo = false;
    for (const auto& ch : channels) if (ch.solo) anySolo = true;

    juce::AudioBuffer<float> temp (2, numSamples);
    for (int i = 0; i < kNumChannels; ++i)
    {
        const auto& p = channels[static_cast<size_t> (i)];
        const bool audible = anySolo ? (p.solo && ! p.muted) : ! p.muted;
        if (! audible) { channelPeaks[static_cast<size_t> (i)].store (0.0f); continue; }

        temp.clear();
        const int srcCh = juce::jmin (i, juce::jmax (0, input.getNumChannels() - 1));
        if (input.getNumChannels() > 0)
        {
            temp.copyFrom (0, 0, input, srcCh, 0, numSamples);
            temp.copyFrom (1, 0, input, srcCh, 0, numSamples);
        }

        const float trim = juce::Decibels::decibelsToGain (p.gainDb);
        const float fader = p.faderDb <= -60.0f ? 0.0f : juce::Decibels::decibelsToGain (p.faderDb);
        temp.applyGain (0, 0, numSamples, trim * fader * juce::jmin (1.0f, 1.0f - p.pan));
        temp.applyGain (1, 0, numSamples, trim * fader * juce::jmin (1.0f, 1.0f + p.pan));

        const float peak = temp.getMagnitude (0, numSamples);
        const float prev = channelPeaks[static_cast<size_t> (i)].load();
        channelPeaks[static_cast<size_t> (i)].store (peak > prev ? peak : prev * 0.92f);

        output.addFrom (0, 0, temp, 0, 0, numSamples);
        output.addFrom (1, 0, temp, 1, 0, numSamples);
    }

    output.applyGain (juce::Decibels::decibelsToGain (masterFaderDb.load()));
    juce::dsp::AudioBlock<float> block (output);
    juce::dsp::ProcessContextReplacing<float> ctx (block);
    masterLimiter.process (ctx);
}
`;

  const geqArrayStr = (state.master.geqBands && state.master.geqBands.length === 31
    ? state.master.geqBands
    : Array.from({ length: 31 }, () => 0)
  )
    .map((v) => `${v.toFixed(1)}f`)
    .join(', ');

  const oscBridgeH = `#pragma once
#include <JuceHeader.h>
#include <functional>

/**
 * Behringer X-AIR / XR18 OSC UDP Hardware Bridge (Port 10024).
 * Sends /xremote keep-alive every 8.5 seconds so hardware meters and fader updates stream live.
 */
class OscBridge : private juce::OSCReceiver::Listener<juce::OSCReceiver::RealtimeCallback>,
                  private juce::Timer
{
public:
    static constexpr int kXAirPort = 10024;

    OscBridge();
    ~OscBridge() override;

    bool connectToHardware (const juce::String& ipAddress, int port = kXAirPort);
    void disconnect();
    bool isConnected() const noexcept { return connected; }

    void sendChannelFader (int oneBasedCh, float normalised01);
    void sendChannelMute (int oneBasedCh, bool muted);
    void sendChannelEqGain (int oneBasedCh, int oneBasedBand, float gainDb);
    void sendMasterFader (float normalised01);
    void sendXRemoteKeepAlive();

    std::function<void (int chIdx, float normalised01)> onRemoteFader;
    std::function<void (int chIdx, bool muted)> onRemoteMute;
    std::function<void (int chIdx, int band, float gainDb)> onRemoteEqGain;
    std::function<void (float normalised01)> onRemoteMasterFader;

private:
    void oscMessageReceived (const juce::OSCMessage& message) override;
    void timerCallback() override;

    juce::OSCSender sender;
    juce::OSCReceiver receiver;
    juce::String targetIp;
    int targetPort = kXAirPort;
    bool connected = false;
};
`;

  const oscBridgeCpp = `#include "OscBridge.h"

OscBridge::OscBridge()
{
    receiver.addListener (this);
}

OscBridge::~OscBridge()
{
    disconnect();
}

bool OscBridge::connectToHardware (const juce::String& ipAddress, int port)
{
    disconnect();
    targetIp = ipAddress;
    targetPort = port;

    if (! receiver.connect (0))
        return false;

    if (! sender.connect (targetIp, targetPort))
    {
        receiver.disconnect();
        return false;
    }

    connected = true;
    sendXRemoteKeepAlive();
    startTimer (8500); // Keep /xremote subscription alive (<10s timeout)
    return true;
}

void OscBridge::disconnect()
{
    stopTimer();
    sender.disconnect();
    receiver.disconnect();
    connected = false;
}

void OscBridge::sendXRemoteKeepAlive()
{
    if (! connected) return;
    sender.send (juce::OSCAddressPattern ("/xremote"));
}

void OscBridge::sendChannelFader (int oneBasedCh, float normalised01)
{
    if (! connected) return;
    auto addr = juce::String::formatted ("/ch/%02d/mix/fader", oneBasedCh);
    sender.send (juce::OSCAddressPattern (addr), juce::jlimit (0.0f, 1.0f, normalised01));
}

void OscBridge::sendChannelMute (int oneBasedCh, bool muted)
{
    if (! connected) return;
    auto addr = juce::String::formatted ("/ch/%02d/mix/on", oneBasedCh);
    sender.send (juce::OSCAddressPattern (addr), muted ? 0 : 1);
}

void OscBridge::sendChannelEqGain (int oneBasedCh, int oneBasedBand, float gainDb)
{
    if (! connected) return;
    auto addr = juce::String::formatted ("/ch/%02d/eq/%d/g", oneBasedCh, oneBasedBand);
    const float norm = juce::jlimit (0.0f, 1.0f, (gainDb + 15.0f) / 30.0f);
    sender.send (juce::OSCAddressPattern (addr), norm);
}

void OscBridge::sendMasterFader (float normalised01)
{
    if (! connected) return;
    sender.send (juce::OSCAddressPattern ("/lr/mix/fader"), juce::jlimit (0.0f, 1.0f, normalised01));
}

void OscBridge::timerCallback()
{
    sendXRemoteKeepAlive();
}

void OscBridge::oscMessageReceived (const juce::OSCMessage& msg)
{
    const auto addr = msg.getAddressPattern().toString();
    if (msg.isEmpty()) return;

    if (addr == "/lr/mix/fader" && msg[0].isFloat32() && onRemoteMasterFader)
    {
        onRemoteMasterFader (msg[0].getFloat32());
        return;
    }

    if (addr.startsWith ("/ch/") && addr.length() >= 14)
    {
        const int chIdx = addr.substring (4, 6).getIntValue() - 1;
        if (chIdx < 0 || chIdx >= 16) return;

        if (addr.endsWith ("/mix/fader") && msg[0].isFloat32() && onRemoteFader)
            onRemoteFader (chIdx, msg[0].getFloat32());
        else if (addr.endsWith ("/mix/on") && msg[0].isInt32() && onRemoteMute)
            onRemoteMute (chIdx, msg[0].getInt32() == 0);
        else if (addr.contains ("/eq/") && addr.endsWith ("/g") && msg[0].isFloat32() && onRemoteEqGain)
        {
            const int band = addr.substring (addr.indexOf ("/eq/") + 4, addr.indexOf ("/g")).getIntValue();
            onRemoteEqGain (chIdx, band, msg[0].getFloat32() * 30.0f - 15.0f);
        }
    }
}
`;

  const mainComponentH = `#pragma once
#include <JuceHeader.h>
#include "MixerEngine.h"
#include "OscBridge.h"

class XAirLookAndFeel : public juce::LookAndFeel_V4
{
public:
    XAirLookAndFeel()
    {
        setColour (juce::Slider::thumbColourId, juce::Colour (0xff24E0E8));
        setColour (juce::Slider::trackColourId, juce::Colour (0xff222427));
        setColour (juce::Slider::backgroundColourId, juce::Colour (0xff0B0C0E));
        setColour (juce::TextButton::buttonColourId, juce::Colour (0xff3A3C3F));
        setColour (juce::TextButton::buttonOnColourId, juce::Colour (0xff24E0E8));
    }
};

class MainComponent : public juce::AudioAppComponent, private juce::Timer
{
public:
    MainComponent (const juce::String& initialIp = "192.168.1.100",
                   bool syncMixerToPc = false,
                   bool syncPcToMixer = false);
    ~MainComponent() override;
    void prepareToPlay (int samplesPerBlockExpected, double sampleRate) override;
    void getNextAudioBlock (const juce::AudioSourceChannelInfo& info) override;
    void releaseResources() override {}
    void paint (juce::Graphics& g) override;
    void resized() override;
private:
    void timerCallback() override { repaint(); }
    XAirLookAndFeel lookAndFeel;
    MixerEngine engine;
    OscBridge oscBridge;
    std::array<juce::Slider, MixerEngine::kNumChannels> faders;
    juce::Slider masterFader;
    juce::TextEditor ipInput;
    juce::TextButton connectBtn { "OSC Connect" };
    // Master 31-Band GEQ Snapshot (dB): { ${geqArrayStr} }
    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR (MainComponent)
};
`;

  const mainComponentCpp = `#include "MainComponent.h"

static float dbToNorm (float db) { return juce::jlimit (0.0f, 1.0f, (db + 60.0f) / 70.0f); }
static float normToDb (float n)  { return juce::jlimit (-60.0f, 10.0f, n * 70.0f - 60.0f); }

MainComponent::MainComponent (const juce::String& initialIp, bool syncMixerToPc, bool syncPcToMixer)
{
    setLookAndFeel (&lookAndFeel);

    ipInput.setText (initialIp);
    addAndMakeVisible (ipInput);
    connectBtn.onClick = [this] {
        oscBridge.connectToHardware (ipInput.getText().trim());
    };
    addAndMakeVisible (connectBtn);

    oscBridge.onRemoteFader = [this] (int chIdx, float norm) {
        juce::MessageManager::callAsync ([this, chIdx, norm] {
            if (chIdx >= 0 && chIdx < MixerEngine::kNumChannels)
            {
                const float db = normToDb (norm);
                engine.getChannel (chIdx).faderDb = db;
                faders[static_cast<size_t> (chIdx)].setValue (db, juce::dontSendNotification);
            }
        });
    };
    oscBridge.onRemoteMute = [this] (int chIdx, bool muted) {
        if (chIdx >= 0 && chIdx < MixerEngine::kNumChannels)
            engine.getChannel (chIdx).muted = muted;
    };
    oscBridge.onRemoteMasterFader = [this] (float norm) {
        juce::MessageManager::callAsync ([this, norm] {
            const float db = normToDb (norm);
            engine.setMasterFaderDb (db);
            masterFader.setValue (db, juce::dontSendNotification);
        });
    };

    for (int i = 0; i < MixerEngine::kNumChannels; ++i)
    {
        auto& f = faders[static_cast<size_t> (i)];
        f.setSliderStyle (juce::Slider::LinearVertical);
        f.setTextBoxStyle (juce::Slider::TextBoxAbove, false, 54, 18);
        f.setRange (-60.0, 10.0, 0.1);
        f.setValue (engine.getChannel (i).faderDb);
        f.onValueChange = [this, i] {
            const float db = static_cast<float> (faders[static_cast<size_t> (i)].getValue());
            engine.getChannel (i).faderDb = db;
            oscBridge.sendChannelFader (i + 1, dbToNorm (db));
        };
        addAndMakeVisible (f);
    }

    masterFader.setSliderStyle (juce::Slider::LinearVertical);
    masterFader.setTextBoxStyle (juce::Slider::TextBoxAbove, false, 58, 20);
    masterFader.setRange (-60.0, 10.0, 0.1);
    masterFader.setValue (${state.master.faderDb.toFixed(1)});
    masterFader.onValueChange = [this] {
        const float db = static_cast<float> (masterFader.getValue());
        engine.setMasterFaderDb (db);
        oscBridge.sendMasterFader (dbToNorm (db));
    };
    addAndMakeVisible (masterFader);

    if (syncMixerToPc || syncPcToMixer)
    {
        oscBridge.connectToHardware (initialIp);
        if (syncPcToMixer)
        {
            for (int i = 0; i < MixerEngine::kNumChannels; ++i)
                oscBridge.sendChannelFader (i + 1, dbToNorm (engine.getChannel (i).faderDb));
        }
    }

    setAudioChannels (2, 2);
    startTimerHz (30);
    setSize (1440, 820);
}

MainComponent::~MainComponent()
{
    oscBridge.disconnect();
    shutdownAudio();
    setLookAndFeel (nullptr);
}

void MainComponent::prepareToPlay (int samplesPerBlockExpected, double sampleRate)
{
    juce::dsp::ProcessSpec spec { sampleRate, static_cast<juce::uint32> (samplesPerBlockExpected), 2 };
    engine.prepare (spec);
}

void MainComponent::getNextAudioBlock (const juce::AudioSourceChannelInfo& info)
{
    if (info.buffer == nullptr) return;
    juce::AudioBuffer<float> inputCopy (*info.buffer);
    engine.processBlock (*info.buffer, inputCopy);
}

void MainComponent::paint (juce::Graphics& g)
{
    g.fillAll (juce::Colour (0xff222427));
    g.setColour (juce::Colour (0xff3A3C3F));
    g.fillRect (getWidth() - 188, 0, 188, getHeight());
}

void MainComponent::resized()
{
    auto area = getLocalBounds();
    auto sidebar = area.removeFromRight (188).reduced (8);
    ipInput.setBounds (sidebar.removeFromTop (24));
    sidebar.removeFromTop (4);
    connectBtn.setBounds (sidebar.removeFromTop (24));
    sidebar.removeFromTop (8);
    masterFader.setBounds (sidebar.removeFromRight (52).reduced (0, 24));
    auto stripArea = area.removeFromBottom (360).reduced (4);
    int w = stripArea.getWidth() / MixerEngine::kNumChannels;
    for (int i = 0; i < MixerEngine::kNumChannels; ++i)
        faders[static_cast<size_t> (i)].setBounds (stripArea.removeFromLeft (w).reduced (2));
}
`;

  return [
    { filename: 'CMakeLists.txt', language: 'cmake', content: cmake },
    { filename: 'Source/Main.cpp', language: 'cpp', content: mainCpp },
    { filename: 'Source/MixerEngine.h', language: 'cpp', content: mixerEngineH },
    { filename: 'Source/MixerEngine.cpp', language: 'cpp', content: mixerEngineCpp },
    { filename: 'Source/OscBridge.h', language: 'cpp', content: oscBridgeH },
    { filename: 'Source/OscBridge.cpp', language: 'cpp', content: oscBridgeCpp },
    { filename: 'Source/MainComponent.h', language: 'cpp', content: mainComponentH },
    { filename: 'Source/MainComponent.cpp', language: 'cpp', content: mainComponentCpp },
  ];
}
