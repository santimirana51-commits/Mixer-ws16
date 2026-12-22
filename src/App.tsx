import { useCallback, useEffect, useRef, useState } from 'react';
import { AudioEngine } from './audio/AudioEngine';
import { GuiPrefsModal } from './components/GuiPrefsModal';
import { JuceExportModal } from './components/JuceExportModal';
import { RoutingModal } from './components/RoutingModal';
import { SnapshotModal } from './components/SnapshotModal';
import { UsbRecorderModal, type RecordedTake } from './components/UsbRecorderModal';
import { XAirSidebar } from './components/XAirSidebar';
import { XAirStrip } from './components/XAirStrip';
import { XAirUpperPanel } from './components/XAirUpperPanel';
import { XAIR_TAB_ICONS } from './data/assets';
import {
  BUILT_IN_SCENES,
  cloneState,
  createDefaultMixerState,
  DEFAULT_GUI_PREFS,
} from './data/presets';
import type {
  ChannelMeterData,
  ChannelSourceType,
  ChannelState,
  GuiPreferences,
  MasterMeterData,
  MasterState,
  MixerScene,
  MixerState,
  SofTarget,
  XAirTab,
} from './types/mixer';

const STORAGE_STATE_KEY = 'konsol_xair_state_v4';
const STORAGE_SCENES_KEY = 'konsol_xair_scenes_v4';
const STORAGE_PREFS_KEY = 'konsol_xair_prefs_v4';
const STORAGE_UI_KEY = 'konsol_xair_ui_v4';

interface PersistedUiState {
  activeTab: XAirTab;
  selectedChannelId: string;
  sofTarget: SofTarget;
  dcaSpill: number | null;
  mixerLayer: 'all' | 'in1' | 'in2' | 'ret';
  activeSceneId: string | null;
}

const VALID_TABS: XAirTab[] = ['mixer', 'channel', 'input', 'gate', 'eq', 'comp', 'sends', 'main', 'fx', 'meter'];

function loadUiState(): PersistedUiState {
  const fallback: PersistedUiState = {
    activeTab: 'channel',
    selectedChannelId: 'ch-1',
    sofTarget: 'main',
    dcaSpill: null,
    mixerLayer: 'all',
    activeSceneId: 'scene-studio',
  };
  try {
    const raw = localStorage.getItem(STORAGE_UI_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedUiState>;
      return {
        activeTab: parsed.activeTab && VALID_TABS.includes(parsed.activeTab) ? parsed.activeTab : fallback.activeTab,
        selectedChannelId: typeof parsed.selectedChannelId === 'string' && parsed.selectedChannelId ? parsed.selectedChannelId : fallback.selectedChannelId,
        sofTarget: typeof parsed.sofTarget === 'string' ? parsed.sofTarget : fallback.sofTarget,
        dcaSpill: typeof parsed.dcaSpill === 'number' || parsed.dcaSpill === null ? parsed.dcaSpill : fallback.dcaSpill,
        mixerLayer:
          parsed.mixerLayer === 'all' || parsed.mixerLayer === 'in1' || parsed.mixerLayer === 'in2' || parsed.mixerLayer === 'ret'
            ? parsed.mixerLayer
            : fallback.mixerLayer,
        activeSceneId:
          typeof parsed.activeSceneId === 'string' || parsed.activeSceneId === null
            ? parsed.activeSceneId
            : fallback.activeSceneId,
      };
    }
  } catch {
    // ignore corrupt UI storage
  }
  return fallback;
}

function loadInitialState(): MixerState {
  const defaults = createDefaultMixerState();
  try {
    const raw = localStorage.getItem(STORAGE_STATE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<MixerState>;
      if (parsed && Array.isArray(parsed.channels) && parsed.channels.length === 21) {
        return {
          ...defaults,
          ...parsed,
          master: {
            ...defaults.master,
            ...(parsed.master ?? {}),
            fxBypass: parsed.master?.fxBypass ?? defaults.master.fxBypass,
            fxTypes:
              Array.isArray(parsed.master?.fxTypes) && parsed.master.fxTypes.length === 4
                ? parsed.master.fxTypes
                : defaults.master.fxTypes,
            fxParams:
              Array.isArray(parsed.master?.fxParams) && parsed.master.fxParams.length === 4
                ? parsed.master.fxParams
                : defaults.master.fxParams,
            geqEnabled: parsed.master?.geqEnabled ?? defaults.master.geqEnabled,
            geqBands:
              Array.isArray(parsed.master?.geqBands) && parsed.master.geqBands.length === 31
                ? parsed.master.geqBands
                : defaults.master.geqBands,
          },
        };
      }
    }
  } catch {
    // ignore corrupt storage
  }
  return defaults;
}

function loadCustomScenes(): MixerScene[] {
  try {
    const raw = localStorage.getItem(STORAGE_SCENES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MixerScene[];
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // ignore
  }
  return [];
}

function loadPrefs(): GuiPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_PREFS_KEY);
    if (raw) return { ...DEFAULT_GUI_PREFS, ...(JSON.parse(raw) as Partial<GuiPreferences>) };
  } catch {
    // ignore
  }
  return DEFAULT_GUI_PREFS;
}

const TOP_TABS: { id: XAirTab; label: string }[] = [
  { id: 'mixer', label: 'Mixer' },
  { id: 'channel', label: 'Channel' },
  { id: 'input', label: 'Input' },
  { id: 'gate', label: 'Gate' },
  { id: 'eq', label: 'EQ' },
  { id: 'comp', label: 'Comp' },
  { id: 'sends', label: 'Sends' },
  { id: 'main', label: 'Main' },
  { id: 'fx', label: 'FX' },
  { id: 'meter', label: 'Meter' },
];

export default function App() {
  const engineRef = useRef<AudioEngine | null>(null);
  if (!engineRef.current) engineRef.current = new AudioEngine();
  const mixerScrollRef = useRef<HTMLDivElement | null>(null);
  const faderScrollRef = useRef<HTMLElement | null>(null);
  const syncingScrollRef = useRef<'mixer' | 'fader' | null>(null);

  const [initialUi] = useState<PersistedUiState>(loadUiState);
  const [mixer, setMixer] = useState<MixerState>(loadInitialState);
  const [customScenes, setCustomScenes] = useState<MixerScene[]>(loadCustomScenes);
  const [prefs, setPrefs] = useState<GuiPreferences>(loadPrefs);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(initialUi.activeSceneId);

  const [activeTab, setActiveTab] = useState<XAirTab>(initialUi.activeTab);
  const [selectedChannelId, setSelectedChannelId] = useState<string>(initialUi.selectedChannelId);
  const [sofTarget, setSofTarget] = useState<SofTarget>(initialUi.sofTarget);
  const [dcaSpill, setDcaSpill] = useState<number | null>(initialUi.dcaSpill);
  const [mixerLayer, setMixerLayer] = useState<'all' | 'in1' | 'in2' | 'ret'>(initialUi.mixerLayer);
  const [phantomWarning, setPhantomWarning] = useState<string | null>(null);
  const warningTimerRef = useRef<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recSeconds, setRecSeconds] = useState(0);
  const [recordedTakes, setRecordedTakes] = useState<RecordedTake[]>([]);
  const [micError, setMicError] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<Partial<ChannelState> | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [showRoutingModal, setShowRoutingModal] = useState(false);
  const [showSnapshotModal, setShowSnapshotModal] = useState(false);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [showRecorderModal, setShowRecorderModal] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const [channelMeters, setChannelMeters] = useState<Record<string, ChannelMeterData>>({});
  const [masterMeter, setMasterMeter] = useState<MasterMeterData>({
    peakL: 0,
    peakR: 0,
    rmsL: 0,
    rmsR: 0,
    clipped: false,
    gainReductionDb: 0,
    busPeaks: [0, 0, 0, 0, 0, 0],
    busRms: [0, 0, 0, 0, 0, 0],
    fxSendPeaks: [0, 0, 0, 0],
    fxSendRms: [0, 0, 0, 0],
    soloPeakL: 0,
    soloPeakR: 0,
    soloRmsL: 0,
    soloRmsR: 0,
  });

  const allScenes = [...BUILT_IN_SCENES, ...customScenes];

  useEffect(() => {
    engineRef.current?.syncState(mixer);
    try {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(mixer));
    } catch {
      // ignore
    }
  }, [mixer]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SCENES_KEY, JSON.stringify(customScenes));
    } catch {
      // ignore
    }
  }, [customScenes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  useEffect(() => {
    try {
      const ui: PersistedUiState = {
        activeTab,
        selectedChannelId,
        sofTarget,
        dcaSpill,
        mixerLayer,
        activeSceneId,
      };
      localStorage.setItem(STORAGE_UI_KEY, JSON.stringify(ui));
    } catch {
      // ignore
    }
  }, [activeTab, selectedChannelId, sofTarget, dcaSpill, mixerLayer, activeSceneId]);

  useEffect(() => {
    let rafId = 0;
    let lastPush = 0;
    const tick = (ts: number) => {
      if (ts - lastPush >= 42) {
        lastPush = ts;
        if (engineRef.current?.isInitialized()) {
          setChannelMeters(engineRef.current.getChannelMeters());
          setMasterMeter(engineRef.current.getMasterMeter());
          if (engineRef.current.isRecording()) {
            setRecSeconds(engineRef.current.getRecordingSeconds());
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    return () => {
      if (warningTimerRef.current !== null) window.clearTimeout(warningTimerRef.current);
      engineRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    const scroller = faderScrollRef.current;
    if (!scroller) return;
    const strip = scroller.querySelector<HTMLElement>(`[data-channel-id="${selectedChannelId}"]`);
    if (strip) {
      const sLeft = strip.offsetLeft;
      const sRight = sLeft + strip.offsetWidth;
      if (sLeft < scroller.scrollLeft) {
        scroller.scrollLeft = sLeft;
      } else if (sRight > scroller.scrollLeft + scroller.clientWidth) {
        scroller.scrollLeft = sRight - scroller.clientWidth;
      }
    }
  }, [selectedChannelId, activeTab]);

  const updateChannel = useCallback(
    (channelId: string, patch: Partial<ChannelState>) => {
      if (patch.phantom48v === true) {
        const chRef = mixer.channels.find((c) => c.id === channelId);
        if (chRef && !chRef.phantom48v && !chRef.mute) {
          setPhantomWarning(`+48V aktif di ${chRef.stripKind === 'input' ? `CH ${String(chRef.index).padStart(2, '0')}` : chRef.name} (tidak dimute)`);
          if (warningTimerRef.current !== null) window.clearTimeout(warningTimerRef.current);
          warningTimerRef.current = window.setTimeout(() => setPhantomWarning(null), 3500);
        }
      }
      setMixer((prev) => {
        const idx = prev.channels.findIndex((c) => c.id === channelId);
        if (idx === -1) return prev;
        const target = prev.channels[idx];
        const nextChannels = prev.channels.map((ch, i) => {
          if (patch.solo === true && prefs.soloExclusive && ch.id !== channelId && ch.solo) {
            return { ...ch, solo: false };
          }
          if (i === idx) return { ...ch, ...patch };
          return ch;
        });

        // Stereo Link mirror (odd-even pair)
        if (target.stripKind === 'input') {
          const oddIdx = target.index % 2 === 1 ? idx : idx - 1;
          const evenIdx = oddIdx + 1;
          if (nextChannels[oddIdx]?.linkedToNext && nextChannels[evenIdx]?.stripKind === 'input') {
            const sibIdx = idx === oddIdx ? evenIdx : oddIdx;
            const sync: Partial<ChannelState> = {};
            if (patch.faderDb !== undefined) sync.faderDb = patch.faderDb;
            if (patch.gainDb !== undefined) sync.gainDb = patch.gainDb;
            if (patch.usbTrimDb !== undefined) sync.usbTrimDb = patch.usbTrimDb;
            if (patch.mute !== undefined) sync.mute = patch.mute;
            if (patch.solo !== undefined) sync.solo = patch.solo;
            if (patch.phantom48v !== undefined) sync.phantom48v = patch.phantom48v;
            if (patch.phaseInvert !== undefined) sync.phaseInvert = patch.phaseInvert;
            if (patch.insertSlot !== undefined) sync.insertSlot = patch.insertSlot;
            if (patch.hpfEnabled !== undefined) sync.hpfEnabled = patch.hpfEnabled;
            if (patch.hpfFreq !== undefined) sync.hpfFreq = patch.hpfFreq;
            if (patch.gateEnabled !== undefined) sync.gateEnabled = patch.gateEnabled;
            if (patch.gateMode !== undefined) sync.gateMode = patch.gateMode;
            if (patch.gateThresholdDb !== undefined) sync.gateThresholdDb = patch.gateThresholdDb;
            if (patch.gateRangeDb !== undefined) sync.gateRangeDb = patch.gateRangeDb;
            if (patch.gateAttackMs !== undefined) sync.gateAttackMs = patch.gateAttackMs;
            if (patch.gateHoldMs !== undefined) sync.gateHoldMs = patch.gateHoldMs;
            if (patch.gateReleaseMs !== undefined) sync.gateReleaseMs = patch.gateReleaseMs;
            if (patch.gateScOn !== undefined) sync.gateScOn = patch.gateScOn;
            if (patch.gateScFreq !== undefined) sync.gateScFreq = patch.gateScFreq;
            if (patch.gateScSrc !== undefined) sync.gateScSrc = patch.gateScSrc;
            if (patch.eqBypass !== undefined) sync.eqBypass = patch.eqBypass;
            if (patch.eqLowMode !== undefined) sync.eqLowMode = patch.eqLowMode;
            if (patch.eqLowDb !== undefined) sync.eqLowDb = patch.eqLowDb;
            if (patch.eqLowFreq !== undefined) sync.eqLowFreq = patch.eqLowFreq;
            if (patch.eqLowQ !== undefined) sync.eqLowQ = patch.eqLowQ;
            if (patch.eqLowMidMode !== undefined) sync.eqLowMidMode = patch.eqLowMidMode;
            if (patch.eqLowMidDb !== undefined) sync.eqLowMidDb = patch.eqLowMidDb;
            if (patch.eqLowMidFreq !== undefined) sync.eqLowMidFreq = patch.eqLowMidFreq;
            if (patch.eqLowMidQ !== undefined) sync.eqLowMidQ = patch.eqLowMidQ;
            if (patch.eqHighMidMode !== undefined) sync.eqHighMidMode = patch.eqHighMidMode;
            if (patch.eqHighMidDb !== undefined) sync.eqHighMidDb = patch.eqHighMidDb;
            if (patch.eqHighMidFreq !== undefined) sync.eqHighMidFreq = patch.eqHighMidFreq;
            if (patch.eqHighMidQ !== undefined) sync.eqHighMidQ = patch.eqHighMidQ;
            if (patch.eqHighMode !== undefined) sync.eqHighMode = patch.eqHighMode;
            if (patch.eqHighDb !== undefined) sync.eqHighDb = patch.eqHighDb;
            if (patch.eqHighFreq !== undefined) sync.eqHighFreq = patch.eqHighFreq;
            if (patch.eqHighQ !== undefined) sync.eqHighQ = patch.eqHighQ;
            if (patch.compEnabled !== undefined) sync.compEnabled = patch.compEnabled;
            if (patch.compMode !== undefined) sync.compMode = patch.compMode;
            if (patch.compKnee !== undefined) sync.compKnee = patch.compKnee;
            if (patch.compThresholdDb !== undefined) sync.compThresholdDb = patch.compThresholdDb;
            if (patch.compRatio !== undefined) sync.compRatio = patch.compRatio;
            if (patch.compMix !== undefined) sync.compMix = patch.compMix;
            if (patch.compGainDb !== undefined) sync.compGainDb = patch.compGainDb;
            if (patch.compAttackMs !== undefined) sync.compAttackMs = patch.compAttackMs;
            if (patch.compHoldMs !== undefined) sync.compHoldMs = patch.compHoldMs;
            if (patch.compReleaseMs !== undefined) sync.compReleaseMs = patch.compReleaseMs;
            if (patch.compEnvScale !== undefined) sync.compEnvScale = patch.compEnvScale;
            if (patch.compDetect !== undefined) sync.compDetect = patch.compDetect;
            if (patch.compAutoTime !== undefined) sync.compAutoTime = patch.compAutoTime;
            if (patch.compScOn !== undefined) sync.compScOn = patch.compScOn;
            if (patch.compScFreq !== undefined) sync.compScFreq = patch.compScFreq;
            if (patch.compScType !== undefined) sync.compScType = patch.compScType;
            if (patch.compScSrc !== undefined) sync.compScSrc = patch.compScSrc;
            if (patch.busSends !== undefined) sync.busSends = [...patch.busSends] as ChannelState['busSends'];
            if (patch.fxSends !== undefined) sync.fxSends = [...patch.fxSends] as ChannelState['fxSends'];
            if (patch.pan !== undefined) sync.pan = Number((-patch.pan).toFixed(2));
            if (Object.keys(sync).length > 0) {
              nextChannels[sibIdx] = { ...nextChannels[sibIdx], ...sync };
            }
          }
        }

        return { ...prev, channels: nextChannels };
      });
    },
    [mixer.channels, prefs.soloExclusive],
  );

  const handleToggleStereoLink = useCallback((channelId: string) => {
    setMixer((prev) => {
      const idx = prev.channels.findIndex((c) => c.id === channelId);
      if (idx === -1) return prev;
      const target = prev.channels[idx];
      if (target.stripKind !== 'input') return prev;
      const oddIdx = target.index % 2 === 1 ? idx : idx - 1;
      const evenIdx = oddIdx + 1;
      const odd = prev.channels[oddIdx];
      const even = prev.channels[evenIdx];
      if (!odd || !even || even.stripKind !== 'input') return prev;
      const nextLinked = !odd.linkedToNext;
      const nextChannels = [...prev.channels];
      if (nextLinked) {
        // Real X-AIR Edit behavior: odd auto-pans hard Left (-100), even auto-pans hard Right (+100),
        // and preamp/EQ/dynamics/sends mirror from the odd master channel.
        nextChannels[oddIdx] = { ...odd, linkedToNext: true, pan: -1 };
        nextChannels[evenIdx] = {
          ...even,
          gainDb: odd.gainDb,
          usbTrimDb: odd.usbTrimDb,
          faderDb: odd.faderDb,
          phantom48v: odd.phantom48v,
          phaseInvert: odd.phaseInvert,
          insertSlot: odd.insertSlot,
          mute: odd.mute,
          solo: odd.solo,
          pan: 1,
          hpfEnabled: odd.hpfEnabled,
          hpfFreq: odd.hpfFreq,
          gateEnabled: odd.gateEnabled,
          gateMode: odd.gateMode,
          gateThresholdDb: odd.gateThresholdDb,
          gateRangeDb: odd.gateRangeDb,
          gateAttackMs: odd.gateAttackMs,
          gateHoldMs: odd.gateHoldMs,
          gateReleaseMs: odd.gateReleaseMs,
          gateScOn: odd.gateScOn,
          gateScFreq: odd.gateScFreq,
          gateScSrc: odd.gateScSrc,
          eqBypass: odd.eqBypass,
          eqLowMode: odd.eqLowMode,
          eqLowDb: odd.eqLowDb,
          eqLowFreq: odd.eqLowFreq,
          eqLowQ: odd.eqLowQ,
          eqLowMidMode: odd.eqLowMidMode,
          eqLowMidDb: odd.eqLowMidDb,
          eqLowMidFreq: odd.eqLowMidFreq,
          eqLowMidQ: odd.eqLowMidQ,
          eqHighMidMode: odd.eqHighMidMode,
          eqHighMidDb: odd.eqHighMidDb,
          eqHighMidFreq: odd.eqHighMidFreq,
          eqHighMidQ: odd.eqHighMidQ,
          eqHighMode: odd.eqHighMode,
          eqHighDb: odd.eqHighDb,
          eqHighFreq: odd.eqHighFreq,
          eqHighQ: odd.eqHighQ,
          compEnabled: odd.compEnabled,
          compMode: odd.compMode,
          compKnee: odd.compKnee,
          compThresholdDb: odd.compThresholdDb,
          compRatio: odd.compRatio,
          compMix: odd.compMix,
          compGainDb: odd.compGainDb,
          compAttackMs: odd.compAttackMs,
          compHoldMs: odd.compHoldMs,
          compReleaseMs: odd.compReleaseMs,
          compEnvScale: odd.compEnvScale,
          compDetect: odd.compDetect,
          compAutoTime: odd.compAutoTime,
          compScOn: odd.compScOn,
          compScFreq: odd.compScFreq,
          compScType: odd.compScType,
          compScSrc: odd.compScSrc,
          busSends: [...odd.busSends] as ChannelState['busSends'],
          fxSends: [...odd.fxSends] as ChannelState['fxSends'],
        };
      } else {
        nextChannels[oddIdx] = { ...odd, linkedToNext: false };
      }
      return { ...prev, channels: nextChannels };
    });
  }, []);

  const handleHorizontalScroll = useCallback((source: 'mixer' | 'fader', scrollLeft: number) => {
    if (syncingScrollRef.current && syncingScrollRef.current !== source) return;
    syncingScrollRef.current = source;
    const target = source === 'mixer' ? faderScrollRef.current : mixerScrollRef.current;
    if (target && Math.abs(target.scrollLeft - scrollLeft) > 0.5) {
      target.scrollLeft = scrollLeft;
    }
    requestAnimationFrame(() => {
      if (syncingScrollRef.current === source) syncingScrollRef.current = null;
    });
  }, []);

  const updateMaster = useCallback((patch: Partial<MasterState>) => {
    setMixer((prev) => ({ ...prev, master: { ...prev.master, ...patch } }));
  }, []);

  const handleTogglePlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
    } else {
      engine.start(mixer);
      setIsPlaying(true);
    }
  }, [isPlaying, mixer]);

  const handleStartRecording = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.startRecording(mixer);
    setRecSeconds(0);
    setIsRecording(true);
  }, [mixer]);

  const handleStopRecording = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const result = engine.stopRecording();
    setIsRecording(false);
    setRecSeconds(0);
    if (result) {
      const now = new Date();
      const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      setRecordedTakes((prev) => [
        {
          id: `take-${Date.now()}`,
          name: `Master LR Take ${prev.length + 1}`,
          url: result.url,
          blob: result.blob,
          durationSec: result.durationSec,
          createdAt: timeStr,
        },
        ...prev,
      ]);
    }
  }, []);

  const handleLoadTakeToAux = useCallback(
    async (take: RecordedTake) => {
      const engine = engineRef.current;
      if (!engine) return;
      const auxCh = mixer.channels.find((c) => c.stripKind === 'aux');
      if (!auxCh) return;
      try {
        await engine.loadAudioBlobForChannel(auxCh.id, take.blob, mixer);
        updateChannel(auxCh.id, { sourceType: 'file', fileName: `${take.name}.wav`, mute: false, faderDb: 0 });
        setSelectedChannelId(auxCh.id);
        setShowRecorderModal(false);
      } catch {
        setMicError('Gagal memuat rekaman WAV ke kanal Aux.');
      }
    },
    [mixer, updateChannel],
  );

  const handleSelectSourceForChannel = useCallback(
    async (channelId: string, source: ChannelSourceType) => {
      setMicError(null);
      const engine = engineRef.current;
      if (!engine) return;
      if (source !== 'mic') engine.disableMicForChannel(channelId);
      if (source !== 'file') engine.stopFileLoop(channelId);
      if (source === 'mic') {
        try {
          await engine.enableMicForChannel(channelId, mixer);
          updateChannel(channelId, { sourceType: 'mic' });
        } catch {
          setMicError('Izin mikrofon ditolak atau tidak tersedia.');
          updateChannel(channelId, { sourceType: 'synth' });
        }
        return;
      }
      updateChannel(channelId, { sourceType: source });
    },
    [mixer, updateChannel],
  );

  const handleSelectSource = useCallback(
    (source: ChannelSourceType) => handleSelectSourceForChannel(selectedChannelId, source),
    [handleSelectSourceForChannel, selectedChannelId],
  );

  const handleUploadFile = useCallback(
    async (file: File) => {
      const engine = engineRef.current;
      if (!engine) return;
      try {
        await engine.loadFileForChannel(selectedChannelId, file, mixer);
        updateChannel(selectedChannelId, { sourceType: 'file', fileName: file.name });
      } catch {
        setMicError('Format audio tidak didukung. Gunakan WAV/MP3/OGG.');
      }
    },
    [mixer, selectedChannelId, updateChannel],
  );

  const handleCopyChannel = useCallback(() => {
    const ch = mixer.channels.find((c) => c.id === selectedChannelId);
    if (!ch) return;
    const {
      id: _id,
      index: _idx,
      name: _name,
      stripKind: _sk,
      instrument: _ins,
      ...rest
    } = ch;
    void _id;
    void _idx;
    void _name;
    void _sk;
    void _ins;
    setClipboard(JSON.parse(JSON.stringify(rest)) as Partial<ChannelState>);
  }, [mixer.channels, selectedChannelId]);

  const handlePasteChannel = useCallback(() => {
    if (!clipboard) return;
    updateChannel(selectedChannelId, clipboard);
  }, [clipboard, selectedChannelId, updateChannel]);

  const performReset = useCallback(() => {
    setMixer(createDefaultMixerState());
    setActiveSceneId('scene-studio');
    setSofTarget('main');
    setConfirmResetOpen(false);
    engineRef.current?.resetClips();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'Escape') {
        setShowExportModal(false);
        setShowRoutingModal(false);
        setShowSnapshotModal(false);
        setShowPrefsModal(false);
        setShowRecorderModal(false);
        setConfirmResetOpen(false);
        setSofTarget('main');
        setDcaSpill(null);
      } else if (/^[1-8]$/.test(e.key)) {
        const ch = mixer.channels[Number(e.key) - 1];
        if (ch) setSelectedChannelId(ch.id);
      } else if (e.key.toLowerCase() === 'm') {
        if (selectedChannelId === 'master') {
          updateMaster({ mute: !mixer.master.mute });
        } else {
          const ch = mixer.channels.find((c) => c.id === selectedChannelId);
          if (ch) updateChannel(ch.id, { mute: !ch.mute });
        }
      } else if (e.key.toLowerCase() === 's') {
        if (selectedChannelId === 'master') {
          updateMaster({ solo: !mixer.master.solo });
        } else {
          const ch = mixer.channels.find((c) => c.id === selectedChannelId);
          if (ch) updateChannel(ch.id, { solo: !ch.solo });
        }
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const list =
          dcaSpill !== null
            ? mixer.channels.filter((ch) => ch.dcaGroups.includes(dcaSpill))
            : mixerLayer === 'in1'
              ? mixer.channels.filter((ch) => ch.stripKind === 'input' && ch.index <= 8)
              : mixerLayer === 'in2'
                ? mixer.channels.filter((ch) => ch.stripKind === 'input' && ch.index > 8)
                : mixerLayer === 'ret'
                  ? mixer.channels.filter((ch) => ch.stripKind !== 'input')
                  : mixer.channels;
        if (list.length === 0) return;
        const cur = list.findIndex((c) => c.id === selectedChannelId);
        const nextIdx =
          cur === -1
            ? 0
            : e.key === 'ArrowRight'
              ? Math.min(list.length - 1, cur + 1)
              : Math.max(0, cur - 1);
        setSelectedChannelId(list[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    dcaSpill,
    handleTogglePlay,
    mixer.channels,
    mixer.master.mute,
    mixer.master.solo,
    mixerLayer,
    selectedChannelId,
    updateChannel,
    updateMaster,
  ]);

  const isMasterSelected = selectedChannelId === 'master';
  const selectedIndex = Math.max(0, mixer.channels.findIndex((c) => c.id === selectedChannelId));
  const selectedChannel = mixer.channels[selectedIndex];
  const nextChannel = mixer.channels[selectedIndex + 1];
  const visibleChannels =
    dcaSpill !== null
      ? mixer.channels.filter((ch) => ch.dcaGroups.includes(dcaSpill))
      : mixerLayer === 'in1'
        ? mixer.channels.filter((ch) => ch.stripKind === 'input' && ch.index <= 8)
        : mixerLayer === 'in2'
          ? mixer.channels.filter((ch) => ch.stripKind === 'input' && ch.index > 8)
          : mixerLayer === 'ret'
            ? mixer.channels.filter((ch) => ch.stripKind !== 'input')
            : mixer.channels;
  const bottomChannels =
    activeTab === 'mixer' || dcaSpill !== null ? visibleChannels : mixer.channels;
  const zoom = Math.max(0.75, Math.min(1.25, prefs.scaleFactor ?? 1));

  return (
    <div
      className="flex bg-[#1B1D20] text-[#E5E7EB] overflow-hidden select-none"
      style={{
        width: `${100 / zoom}vw`,
        height: `${100 / zoom}vh`,
        zoom,
      }}
      onWheel={(e) => {
        if (prefs.disableMouseWheel) e.preventDefault();
      }}
    >
      {/* LEFT MAIN WORKSPACE (Top 10-tab bar + Upper DSP Panel + Bottom Fader Bank) */}
      <div className="flex-1 min-w-0 flex flex-col h-full">
        {/* Iconic X-AIR Edit Top Tab Bar — Mouse-down instant switching */}
        <nav className="h-[36px] shrink-0 bg-[#2A2C2F] border-b border-[#111214] flex items-stretch overflow-x-auto">
          {TOP_TABS.map((t) => {
            const icons = XAIR_TAB_ICONS[t.id];
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onMouseDown={() => setActiveTab(t.id)}
                className={`flex items-center gap-1.5 px-3 text-[12px] font-medium border-r border-[#17181A] transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#36383B] text-[#24E0E8] border-b-2 border-b-[#24E0E8]'
                    : 'bg-gradient-to-b from-[#333539] to-[#282A2D] text-[#B8BCC4] hover:text-white'
                }`}
              >
                <img
                  src={active ? icons.on : icons.off}
                  alt=""
                  draggable={false}
                  className="w-[20px] h-[20px] object-contain shrink-0 pointer-events-none"
                />
                {t.label}
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-1.5 shrink-0 px-2">
            {phantomWarning && (
              <div className="flex items-center gap-1.5 px-2 py-0.5 bg-[#452408] border border-[#F59E0B] text-[#FCD34D] text-[10px] font-semibold rounded-[1px] whitespace-nowrap">
                <span>{phantomWarning}</span>
                <button
                  type="button"
                  onClick={() => setPhantomWarning(null)}
                  className="text-[#FDE68A] hover:text-white leading-none"
                >
                  ×
                </button>
              </div>
            )}

            {dcaSpill === null && activeTab === 'mixer' && (
              <div className="flex items-center bg-[#1D1F22] border border-[#141517] rounded-[2px] overflow-hidden">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'in1', label: '1–8' },
                    { id: 'in2', label: '9–16' },
                    { id: 'ret', label: 'Aux/FX' },
                  ] as const
                ).map((ly) => (
                  <button
                    key={ly.id}
                    type="button"
                    onClick={() => setMixerLayer(ly.id)}
                    className={`px-2 py-1 text-[10px] font-mono border-r border-[#141517] last:border-r-0 transition-colors whitespace-nowrap ${
                      mixerLayer === ly.id
                        ? 'bg-[#24E0E8] text-black font-bold'
                        : 'text-[#9CA3AF] hover:text-white hover:bg-[#2B2E33]'
                    }`}
                  >
                    {ly.label}
                  </button>
                ))}
              </div>
            )}

            {dcaSpill !== null && (
              <div className="flex items-center gap-2 px-2.5 h-full bg-[#142F38] border-l border-[#24E0E8]/60 text-[11px] text-[#67E8F9] whitespace-nowrap">
                <span>DCA {dcaSpill} Spill ({visibleChannels.length})</span>
                <button
                  type="button"
                  onClick={() => setDcaSpill(null)}
                  className="px-1.5 py-0.5 bg-[#24E0E8] text-black font-semibold text-[10px] rounded-[1px]"
                >
                  Tampil Semua
                </button>
              </div>
            )}

            {sofTarget !== 'main' && (
              <div className="flex items-center gap-2 px-2.5 h-full bg-[#142F38] border-l border-[#24E0E8]/60 text-[11px] text-[#67E8F9] whitespace-nowrap">
                <span>SOF: {sofTarget.toUpperCase()}</span>
                <button
                  type="button"
                  onClick={() => setSofTarget('main')}
                  className="px-1.5 py-0.5 bg-[#24E0E8] text-black font-semibold text-[10px] rounded-[1px]"
                >
                  Exit
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* Upper Tab Panel (Mixer / Channel / Input / Gate / EQ / Comp / Sends / Main / FX / Meter) */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <XAirUpperPanel
            tab={activeTab}
            channels={activeTab === 'mixer' ? visibleChannels : mixer.channels}
            selectedChannel={selectedChannel}
            nextChannel={nextChannel}
            isMasterSelected={isMasterSelected}
            master={mixer.master}
            channelMeters={channelMeters}
            masterMeter={masterMeter}
            prefs={prefs}
            sofTarget={sofTarget}
            sampleRate={engineRef.current?.getSampleRate() ?? 48000}
            micError={micError}
            mixerScrollRef={mixerScrollRef}
            onMixerScroll={(left) => handleHorizontalScroll('mixer', left)}
            getFftData={(chId, postEq) => engineRef.current?.getFftData(chId, postEq) ?? null}
            onSelectChannel={setSelectedChannelId}
            onSwitchTab={setActiveTab}
            onToggleStereoLink={handleToggleStereoLink}
            onUpdateChannel={updateChannel}
            onUpdateMaster={updateMaster}
            onUpdatePrefs={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
            onSelectSource={(src) => void handleSelectSource(src)}
            onUploadFile={(file) => void handleUploadFile(file)}
            onResetClips={() => engineRef.current?.resetClips()}
          />
        </div>

        {/* Always-Visible Bottom Fader Bank: 01..16 Inputs + Red Aux + Lime-Green FX 1..4 */}
        <section
          ref={faderScrollRef}
          onScroll={(e) => {
            if (activeTab === 'mixer') {
              handleHorizontalScroll('fader', e.currentTarget.scrollLeft);
            }
          }}
          className="h-[clamp(245px,43vh,375px)] shrink-0 flex items-stretch bg-[#18191B] border-t border-[#090A0C] overflow-x-auto mixer-scroll"
        >
          {bottomChannels.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-[#9CA3AF]">
              <span>Belum ada kanal di DCA Group {dcaSpill}. Atur penugasan di tab Main.</span>
              <button
                type="button"
                onClick={() => setDcaSpill(null)}
                className="px-3 py-1 bg-[#24E0E8] text-black font-semibold text-[11px] rounded-[2px]"
              >
                Kembali ke Semua Kanal
              </button>
            </div>
          ) : (
            bottomChannels.map((ch) => {
              const muteGroupForced = ch.muteGroups.some((g) => mixer.muteGroupsActive[g - 1]);
              return (
                <XAirStrip
                  key={ch.id}
                  channel={ch}
                  selected={!isMasterSelected && ch.id === selectedChannel.id}
                  meter={channelMeters[ch.id]}
                  sofTarget={sofTarget}
                  prefs={prefs}
                  muteGroupForced={muteGroupForced}
                  muteGroupsActive={mixer.muteGroupsActive}
                  dcaActive={mixer.dcaActive}
                  seamlessTopBorder={activeTab === 'mixer'}
                  onSelect={() => setSelectedChannelId(ch.id)}
                  onUpdate={(patch) => updateChannel(ch.id, patch)}
                  onResetClip={() => engineRef.current?.resetClips()}
                />
              );
            })
          )}
        </section>
      </div>

      {/* RIGHT GUNMETAL UTILITY & MASTER RAIL (EXACT X-AIR EDIT LAYOUT) */}
      <XAirSidebar
        channels={mixer.channels}
        channelMeters={channelMeters}
        selectedChannel={selectedChannel}
        isMasterSelected={isMasterSelected}
        master={mixer.master}
        masterMeter={masterMeter}
        isPlaying={isPlaying}
        isRecording={isRecording}
        recSeconds={recSeconds}
        bpm={mixer.bpm}
        sofTarget={sofTarget}
        muteGroupsActive={mixer.muteGroupsActive}
        dcaActive={mixer.dcaActive}
        dcaSpill={dcaSpill}
        autoMixX={mixer.autoMixX}
        autoMixY={mixer.autoMixY}
        hasClipboard={clipboard !== null}
        onTogglePlay={handleTogglePlay}
        onOpenRecorder={() => setShowRecorderModal(true)}
        onChangeBpm={(bpm) => setMixer((p) => ({ ...p, bpm }))}
        onOpenSetup={() => setShowPrefsModal(true)}
        onOpenRouting={() => setShowRoutingModal(true)}
        onOpenExport={() => setShowExportModal(true)}
        onOpenSnapshots={() => setShowSnapshotModal(true)}
        onSwitchTab={setActiveTab}
        onResetClips={() => engineRef.current?.resetClips()}
        onReset={() => (prefs.confirmPopups ? setConfirmResetOpen(true) : performReset())}
        onCopyChannel={handleCopyChannel}
        onPasteChannel={handlePasteChannel}
        onToggleAutoMix={(axis) =>
          setMixer((p) => ({
            ...p,
            autoMixX: axis === 'X' ? !p.autoMixX : p.autoMixX,
            autoMixY: axis === 'Y' ? !p.autoMixY : p.autoMixY,
          }))
        }
        onToggleDca={(idx) =>
          setMixer((p) => {
            const next: [boolean, boolean, boolean, boolean] = [...p.dcaActive];
            next[idx] = !next[idx];
            return { ...p, dcaActive: next };
          })
        }
        onSetDcaSpill={setDcaSpill}
        onToggleMuteGroup={(idx) =>
          setMixer((p) => {
            const next: [boolean, boolean, boolean, boolean] = [...p.muteGroupsActive];
            next[idx] = !next[idx];
            return { ...p, muteGroupsActive: next };
          })
        }
        onClearSolo={() =>
          setMixer((p) => ({
            ...p,
            channels: p.channels.map((ch) => ({ ...ch, solo: false })),
            master: { ...p.master, solo: false },
          }))
        }
        onSetSofTarget={setSofTarget}
        onSelectMaster={() => setSelectedChannelId('master')}
        onUpdateMaster={updateMaster}
      />

      {/* Utility Modals */}
      <JuceExportModal open={showExportModal} state={mixer} onClose={() => setShowExportModal(false)} />

      <RoutingModal
        open={showRoutingModal}
        channels={mixer.channels}
        onChangeSource={(chId, src) => void handleSelectSourceForChannel(chId, src)}
        onUpdateChannel={updateChannel}
        onClose={() => setShowRoutingModal(false)}
      />

      <SnapshotModal
        open={showSnapshotModal}
        scenes={allScenes}
        activeSceneId={activeSceneId}
        currentState={mixer}
        onLoadScene={(scene) => {
          setMixer(cloneState(scene.state));
          setActiveSceneId(scene.id);
        }}
        onSaveScene={(name) => {
          const id = `custom-${Date.now()}`;
          setCustomScenes((p) => [...p, { id, name, state: cloneState(mixer) }]);
          setActiveSceneId(id);
        }}
        onDeleteScene={(id) => {
          setCustomScenes((p) => p.filter((s) => s.id !== id));
          setActiveSceneId((c) => (c === id ? null : c));
        }}
        onImportSceneJson={(state, name) => {
          const id = `import-${Date.now()}`;
          setCustomScenes((p) => [...p, { id, name, state: cloneState(state) }]);
          setMixer(cloneState(state));
          setActiveSceneId(id);
        }}
        onClose={() => setShowSnapshotModal(false)}
      />

      <GuiPrefsModal
        open={showPrefsModal}
        prefs={prefs}
        onChange={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
        onClose={() => setShowPrefsModal(false)}
      />

      <UsbRecorderModal
        open={showRecorderModal}
        isRecording={isRecording}
        elapsedSec={recSeconds}
        takes={recordedTakes}
        onStart={handleStartRecording}
        onStop={handleStopRecording}
        onLoadToAux={(take) => void handleLoadTakeToAux(take)}
        onDeleteTake={(id) =>
          setRecordedTakes((prev) => {
            const target = prev.find((t) => t.id === id);
            if (target) URL.revokeObjectURL(target.url);
            return prev.filter((t) => t.id !== id);
          })
        }
        onClose={() => setShowRecorderModal(false)}
      />

      {confirmResetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="w-full max-w-[360px] bg-[#222427] border border-[#444] rounded-[2px] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm font-semibold text-white">Reset Seluruh Konsol?</h3>
            <p className="text-xs text-[#A0A4AB] mt-1.5 leading-relaxed">
              Semua fader, EQ, Gate, Comp, pan, dan FX akan dikembalikan ke posisi Studio Balance awal.
            </p>
            <div className="flex items-center justify-end gap-2 mt-4">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-1.5 text-xs bg-[#3A3C3F] border border-[#141517] text-white"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={performReset}
                className="px-3 py-1.5 text-xs font-semibold bg-[#C91D1D] border border-[#FF5A5A] text-white"
              >
                Ya, Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
