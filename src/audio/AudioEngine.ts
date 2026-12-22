import { dbToGain } from '../data/presets';
import { GEQ_FREQS } from '../types/mixer';
import type {
  ChannelMeterData,
  ChannelState,
  EqBandMode,
  MasterMeterData,
  MasterState,
  MixerState,
  SendTapPoint,
  SynthInstrument,
} from '../types/mixer';

interface ChannelNodes {
  input: GainNode;
  trimGain: GainNode;
  hpf: BiquadFilterNode;
  eqLow: BiquadFilterNode;
  eqLowMid: BiquadFilterNode;
  eqHighMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  comp: DynamicsCompressorNode;
  compKeyGain: GainNode;
  compMakeup: GainNode;
  compDry: GainNode;
  compWet: GainNode;
  gateGain: GainNode;
  gateScFilter: BiquadFilterNode;
  gateScAnalyser: AnalyserNode;
  gateScBuffer: Float32Array<ArrayBuffer>;
  gateScSourceNode: AudioNode | null;
  compScFilter: BiquadFilterNode;
  compScAnalyser: AnalyserNode;
  compScBuffer: Float32Array<ArrayBuffer>;
  compScSourceNode: AudioNode | null;
  panner: StereoPannerNode;
  autoMixGain: GainNode;
  fader: GainNode;
  mainSend: GainNode;
  busSends: [GainNode, GainNode, GainNode, GainNode, GainNode, GainNode];
  busTapNodes: (AudioNode | null)[];
  soloSend: GainNode;
  fxSends: [GainNode, GainNode, GainNode, GainNode];
  fxTapNodes: (AudioNode | null)[];
  insertSendGain: GainNode;
  insertSlotIndex: number;
  analyserPre: AnalyserNode;
  analyserPost: AnalyserNode;
  timeBuffer: Float32Array<ArrayBuffer>;
  preTimeBuffer: Float32Array<ArrayBuffer>;
  peakHoldDb: number;
  prePeakHoldDb: number;
  clipped: boolean;
  gateGrDb: number;
  gateCurrentGrDb: number;
  gateHoldUntilMs: number;
  compKeyGrDb: number;
  compCurrentGrDb: number;
  compHoldUntilMs: number;
  autoMixGrDb: number;
  lastRms: number;
  fileBuffer: AudioBuffer | null;
  fileSource: AudioBufferSourceNode | null;
  micStream: MediaStream | null;
  micSource: MediaStreamAudioSourceNode | null;
}

function parseKeyChannelId(src?: string): string | null {
  if (!src || src === 'Self') return null;
  const match = /^Ch\s+(\d+)$/i.exec(src.trim());
  if (!match) return null;
  return `ch-${Number(match[1])}`;
}

function applySideChainFilterParams(filter: BiquadFilterNode, enabled: boolean, freqHz: number, filterType: number, now: number): void {
  if (!enabled) {
    filter.type = 'allpass';
    filter.frequency.setTargetAtTime(1000, now, 0.02);
    filter.Q.setTargetAtTime(0.7, now, 0.02);
    return;
  }
  const fType = Math.max(1, Math.min(6, Math.round(filterType)));
  const safeFreq = Math.max(20, Math.min(18000, freqHz || 990));
  if (fType === 1 || fType === 2) {
    filter.type = 'highpass';
    filter.Q.setTargetAtTime(fType === 1 ? 0.5 : 0.9, now, 0.02);
  } else if (fType === 3 || fType === 4) {
    filter.type = 'lowpass';
    filter.Q.setTargetAtTime(fType === 3 ? 0.5 : 0.9, now, 0.02);
  } else {
    filter.type = 'bandpass';
    filter.Q.setTargetAtTime(fType === 6 ? 3.5 : 1.2, now, 0.02);
  }
  filter.frequency.setTargetAtTime(safeFreq, now, 0.02);
}

function evalCompEnvelopeGrDb(
  detectDb: number,
  thresholdDb: number,
  ratio: number,
  knee: number,
  mode: 'Comp' | 'Exp',
): number {
  const safeRatio = Math.max(1, ratio);
  if (mode === 'Exp') {
    if (detectDb >= thresholdDb) return 0;
    const under = thresholdDb - detectDb;
    return -Math.min(48, under * (safeRatio - 1));
  }
  const kneeWidth = knee * 2.5;
  const slope = 1 / safeRatio - 1;
  if (kneeWidth > 0 && Math.abs(detectDb - thresholdDb) < kneeWidth / 2) {
    const x = detectDb - thresholdDb + kneeWidth / 2;
    return Math.max(-48, Math.min(0, (slope * x * x) / (2 * kneeWidth)));
  }
  if (detectDb > thresholdDb) {
    return Math.max(-48, Math.min(0, (detectDb - thresholdDb) * slope));
  }
  return 0;
}

function mapEqBandMode(mode: EqBandMode | undefined, fallback: BiquadFilterType): BiquadFilterType {
  switch (mode) {
    case 'LCut':
      return 'highpass';
    case 'HCut':
      return 'lowpass';
    case 'LShv':
      return 'lowshelf';
    case 'HShv':
      return 'highshelf';
    case 'PEQ':
    case 'VEQ':
      return 'peaking';
    default:
      return fallback;
  }
}

const MIDI_TO_HZ = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

const BASS_NOTES: (number | null)[] = [
  33, null, null, 33, null, 36, null, 33, null, null, 33, null, 40, null, 38, null,
  29, null, null, 29, null, 33, null, 29, null, null, 29, null, 36, null, 33, null,
  36, null, null, 36, null, 40, null, 36, null, null, 36, null, 43, null, 40, null,
  31, null, null, 31, null, 35, null, 31, null, null, 38, null, 35, null, 33, null,
];

const CHORD_VOICINGS: number[][] = [
  [57, 60, 64, 67, 71],
  [53, 57, 60, 64, 69],
  [55, 60, 64, 67, 71],
  [55, 59, 62, 64, 67],
];

const VOCAL_LINE: (number | null)[] = [
  null, null, 72, null, 71, null, 69, null, null, null, 64, null, 67, null, 69, null,
  null, null, 69, null, 72, null, 74, null, 72, null, null, null, 69, null, null, null,
  null, null, 76, null, 74, null, 72, null, null, null, 71, null, 72, null, 74, null,
  71, null, null, null, 69, null, 67, null, null, null, 64, null, null, null, null, null,
];

const GUITAR_ARP = [0, 2, 1, 3, 2, 4, 3, 1];

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private channelNodes = new Map<string, ChannelNodes>();

  private masterBus: GainNode | null = null;
  private masterEqLow: BiquadFilterNode | null = null;
  private masterEqLowMid: BiquadFilterNode | null = null;
  private masterEqHighMid: BiquadFilterNode | null = null;
  private masterEqHigh: BiquadFilterNode | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private masterCompKeyGain: GainNode | null = null;
  private masterCompMakeup: GainNode | null = null;
  private masterCompDry: GainNode | null = null;
  private masterCompWet: GainNode | null = null;
  private masterCompScFilter: BiquadFilterNode | null = null;
  private masterCompScAnalyser: AnalyserNode | null = null;
  private masterCompScBuf = new Float32Array(new ArrayBuffer(256 * 4));
  private masterCompScSourceNode: AudioNode | null = null;
  private masterCompCurrentGrDb = 0;
  private masterCompHoldUntilMs = 0;
  private masterBalance: StereoPannerNode | null = null;
  private geqFilters: BiquadFilterNode[] = [];
  private masterFader: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterFftAnalyser: AnalyserNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private recorderNode: ScriptProcessorNode | null = null;
  private recorderSink: GainNode | null = null;
  private recording = false;
  private recStartMs = 0;
  private recChunksL: Float32Array[] = [];
  private recChunksR: Float32Array[] = [];
  private timeBufL = new Float32Array(new ArrayBuffer(512 * 4));
  private timeBufR = new Float32Array(new ArrayBuffer(512 * 4));
  private fftBuffer = new Uint8Array(new ArrayBuffer(2048));
  private channelFftBuffer = new Uint8Array(new ArrayBuffer(1024));
  private masterPeakHoldDbL = -96;
  private masterPeakHoldDbR = -96;
  private masterClipped = false;
  private lastMeterTime = 0;

  // Silent pull sink so off-output bus/send/solo Analysers stay active in Web Audio
  private silentMeterSink: GainNode | null = null;

  // 6 Real Aux Bus Outputs (Bus 1..6)
  private busInputs: GainNode[] = [];
  private busMasterGains: GainNode[] = [];
  private busAnalysers: AnalyserNode[] = [];
  private busPeaks: number[] = [-96, -96, -96, -96, -96, -96];
  private busTimeBuffers: Float32Array<ArrayBuffer>[] = [];

  // Real Mon/Solo Stereo Monitor Bus
  private soloBus: GainNode | null = null;
  private soloMasterTap: GainNode | null = null;
  private soloFxSends: GainNode[] = [];
  private soloSplitter: ChannelSplitterNode | null = null;
  private soloAnalyserL: AnalyserNode | null = null;
  private soloAnalyserR: AnalyserNode | null = null;
  private soloBufL = new Float32Array(new ArrayBuffer(256 * 4));
  private soloBufR = new Float32Array(new ArrayBuffer(256 * 4));
  private soloPeakHoldDbL = -96;
  private soloPeakHoldDbR = -96;

  // 4 Real FX Buses (FX1 Hall Reverb, FX2 Stereo Delay, FX3 Chorus, FX4 Room)
  private fxInputs: GainNode[] = [];
  private fxReturns: GainNode[] = [];
  private fxSendAnalysers: AnalyserNode[] = [];
  private fxSendPeaks: number[] = [-96, -96, -96, -96];
  private fxSendTimeBuffers: Float32Array<ArrayBuffer>[] = [];
  private fxAnalysers: AnalyserNode[] = [];
  private fxPeaks: number[] = [-96, -96, -96, -96];
  private fxTimeBuffers: Float32Array<ArrayBuffer>[] = [];
  private masterInsertGain: GainNode | null = null;
  private masterInsertSlotIndex = -1;

  private reverbConvolver: ConvolverNode | null = null;
  private reverbPreDelay: DelayNode | null = null;
  private reverbLoCut: BiquadFilterNode | null = null;
  private reverbHiCut: BiquadFilterNode | null = null;
  private reverbWetGain: GainNode | null = null;
  private reverbDryGain: GainNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;
  private delayWetGain: GainNode | null = null;
  private delayDryGain: GainNode | null = null;
  private chorusLfo: OscillatorNode | null = null;
  private chorusDepthGain: GainNode | null = null;
  private chorusWetGain: GainNode | null = null;
  private chorusDryGain: GainNode | null = null;
  private roomConvolver: ConvolverNode | null = null;
  private roomPreDelay: DelayNode | null = null;
  private roomLoCut: BiquadFilterNode | null = null;
  private roomFilter: BiquadFilterNode | null = null;
  private roomWetGain: GainNode | null = null;
  private roomDryGain: GainNode | null = null;

  private lastReverbDecay = 2.2;
  private lastRoomSize = 1.1;
  private lastReverbMode: 'hall' | 'gated' | 'reverse' = 'hall';
  private lastRoomMode: 'hall' | 'gated' | 'reverse' = 'hall';

  private currentState: MixerState | null = null;
  private isPlaying = false;
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;

  public getSampleRate(): number {
    return this.ctx?.sampleRate ?? 48000;
  }

  public isInitialized(): boolean {
    return this.ctx !== null;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public ensureInitialized(state: MixerState): void {
    this.currentState = state;
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    this.noiseBuffer = this.createNoiseBuffer(this.ctx);

    this.masterBus = this.ctx.createGain();
    this.masterFader = this.ctx.createGain();
    this.masterLimiter = this.ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -1.2;
    this.masterLimiter.knee.value = 0;
    this.masterLimiter.ratio.value = 20;
    this.masterLimiter.attack.value = 0.002;
    this.masterLimiter.release.value = 0.12;

    this.masterFftAnalyser = this.ctx.createAnalyser();
    this.masterFftAnalyser.fftSize = 4096;
    this.masterFftAnalyser.minDecibels = -90;
    this.masterFftAnalyser.maxDecibels = -10;
    this.masterFftAnalyser.smoothingTimeConstant = 0.25;
    this.fftBuffer = new Uint8Array(new ArrayBuffer(this.masterFftAnalyser.frequencyBinCount));

    this.splitter = this.ctx.createChannelSplitter(2);
    this.analyserL = this.ctx.createAnalyser();
    this.analyserR = this.ctx.createAnalyser();
    this.analyserL.fftSize = 512;
    this.analyserR.fftSize = 512;
    this.timeBufL = new Float32Array(new ArrayBuffer(this.analyserL.fftSize * 4));
    this.timeBufR = new Float32Array(new ArrayBuffer(this.analyserR.fftSize * 4));

    this.masterEqLow = this.ctx.createBiquadFilter();
    this.masterEqLow.type = 'peaking';
    this.masterEqLowMid = this.ctx.createBiquadFilter();
    this.masterEqLowMid.type = 'peaking';
    this.masterEqHighMid = this.ctx.createBiquadFilter();
    this.masterEqHighMid.type = 'peaking';
    this.masterEqHigh = this.ctx.createBiquadFilter();
    this.masterEqHigh.type = 'highshelf';

    this.masterComp = this.ctx.createDynamicsCompressor();
    this.masterComp.knee.value = 8;
    this.masterCompKeyGain = this.ctx.createGain();
    this.masterCompKeyGain.gain.value = 1;
    this.masterCompMakeup = this.ctx.createGain();
    this.masterCompMakeup.gain.value = 1;
    this.masterCompDry = this.ctx.createGain();
    this.masterCompDry.gain.value = 0;
    this.masterCompWet = this.ctx.createGain();
    this.masterCompWet.gain.value = 1;
    this.masterCompScFilter = this.ctx.createBiquadFilter();
    this.masterCompScFilter.type = 'allpass';
    this.masterCompScAnalyser = this.ctx.createAnalyser();
    this.masterCompScAnalyser.fftSize = 256;
    this.masterCompScBuf = new Float32Array(new ArrayBuffer(256 * 4));
    this.masterBalance = this.ctx.createStereoPanner();

    // 31-band ISO Graphic EQ on master bus
    this.geqFilters = GEQ_FREQS.map((freq) => {
      const f = this.ctx!.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 4.3;
      f.gain.value = 0;
      return f;
    });

    // Silent sink for off-speaker analyser pull (created early so side-chain analysers attach cleanly)
    this.silentMeterSink = this.ctx.createGain();
    this.silentMeterSink.gain.value = 0;
    this.silentMeterSink.connect(this.ctx.destination);

    this.masterBus.connect(this.masterEqLow);
    this.masterEqLow.connect(this.masterEqLowMid);
    this.masterEqLowMid.connect(this.masterEqHighMid);
    this.masterEqHighMid.connect(this.masterEqHigh);
    this.masterEqHigh.connect(this.masterCompDry);
    this.masterCompDry.connect(this.masterBalance);
    this.masterEqHigh.connect(this.masterComp);
    this.masterComp.connect(this.masterCompKeyGain);
    this.masterCompKeyGain.connect(this.masterCompMakeup);
    this.masterCompMakeup.connect(this.masterCompWet);
    this.masterCompWet.connect(this.masterBalance);

    this.masterEqHigh.connect(this.masterCompScFilter);
    this.masterCompScSourceNode = this.masterEqHigh;
    this.masterCompScFilter.connect(this.masterCompScAnalyser);
    this.masterCompScAnalyser.connect(this.silentMeterSink);

    this.masterBalance.connect(this.geqFilters[0]);
    for (let i = 0; i < this.geqFilters.length - 1; i++) {
      this.geqFilters[i].connect(this.geqFilters[i + 1]);
    }
    this.geqFilters[this.geqFilters.length - 1].connect(this.masterFader);
    this.masterFader.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterFftAnalyser);
    this.masterFftAnalyser.connect(this.ctx.destination);
    this.masterFftAnalyser.connect(this.splitter);
    this.splitter.connect(this.analyserL, 0);
    this.splitter.connect(this.analyserR, 1);

    // Stereo WAV recorder tap (silent sink prevents double audio monitoring)
    if (typeof this.ctx.createScriptProcessor === 'function') {
      this.recorderNode = this.ctx.createScriptProcessor(4096, 2, 2);
      this.recorderSink = this.ctx.createGain();
      this.recorderSink.gain.value = 0;
      this.recorderNode.onaudioprocess = (ev) => {
        if (!this.recording) return;
        const inL = ev.inputBuffer.getChannelData(0);
        const inR = ev.inputBuffer.numberOfChannels > 1 ? ev.inputBuffer.getChannelData(1) : inL;
        this.recChunksL.push(new Float32Array(inL));
        this.recChunksR.push(new Float32Array(inR));
      };
      this.masterLimiter.connect(this.recorderNode);
      this.recorderNode.connect(this.recorderSink);
      this.recorderSink.connect(this.ctx.destination);
    }

    // Off-speaker silentMeterSink already initialized above before bus/side-chain routing

    // Initialize 6 Aux Buses with real summing GainNodes + Analysers
    this.busInputs = [0, 1, 2, 3, 4, 5].map(() => this.ctx!.createGain());
    this.busMasterGains = [0, 1, 2, 3, 4, 5].map(() => this.ctx!.createGain());
    this.busAnalysers = [0, 1, 2, 3, 4, 5].map(() => {
      const a = this.ctx!.createAnalyser();
      a.fftSize = 256;
      return a;
    });
    this.busTimeBuffers = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(new ArrayBuffer(256 * 4)));
    for (let i = 0; i < 6; i++) {
      this.busInputs[i].connect(this.busMasterGains[i]);
      this.busMasterGains[i].connect(this.busAnalysers[i]);
      this.busAnalysers[i].connect(this.silentMeterSink);
    }

    // Initialize Mon/Solo stereo analyser graph
    this.soloBus = this.ctx.createGain();
    this.soloMasterTap = this.ctx.createGain();
    this.soloMasterTap.gain.value = 0;
    this.soloSplitter = this.ctx.createChannelSplitter(2);
    this.soloAnalyserL = this.ctx.createAnalyser();
    this.soloAnalyserR = this.ctx.createAnalyser();
    this.soloAnalyserL.fftSize = 256;
    this.soloAnalyserR.fftSize = 256;
    this.soloBufL = new Float32Array(new ArrayBuffer(256 * 4));
    this.soloBufR = new Float32Array(new ArrayBuffer(256 * 4));
    this.masterFftAnalyser.connect(this.soloMasterTap);
    this.soloMasterTap.connect(this.soloBus);
    this.soloBus.connect(this.soloSplitter);
    this.soloSplitter.connect(this.soloAnalyserL, 0);
    this.soloSplitter.connect(this.soloAnalyserR, 1);
    this.soloAnalyserL.connect(this.silentMeterSink);
    this.soloAnalyserR.connect(this.silentMeterSink);

    // Initialize 4 FX slots + FX Send Analysers
    this.fxInputs = [0, 1, 2, 3].map(() => this.ctx!.createGain());
    this.fxReturns = [0, 1, 2, 3].map(() => this.ctx!.createGain());
    this.soloFxSends = [0, 1, 2, 3].map(() => {
      const g = this.ctx!.createGain();
      g.gain.value = 0;
      return g;
    });
    this.fxSendAnalysers = [0, 1, 2, 3].map(() => {
      const a = this.ctx!.createAnalyser();
      a.fftSize = 256;
      return a;
    });
    this.fxSendTimeBuffers = [0, 1, 2, 3].map(() => new Float32Array(new ArrayBuffer(256 * 4)));
    this.fxAnalysers = [0, 1, 2, 3].map(() => {
      const a = this.ctx!.createAnalyser();
      a.fftSize = 256;
      return a;
    });
    this.fxTimeBuffers = [0, 1, 2, 3].map(() => new Float32Array(new ArrayBuffer(256 * 4)));

    for (let i = 0; i < 4; i++) {
      this.fxInputs[i].connect(this.fxSendAnalysers[i]);
      this.fxSendAnalysers[i].connect(this.silentMeterSink);
    }

    // FX 1: Hall / Lexicon Reverb (pre-delay, lo-cut, hi-cut, wet/dry mix)
    this.reverbPreDelay = this.ctx.createDelay(0.3);
    this.reverbPreDelay.delayTime.value = Math.max(0, Math.min(0.2, (state.master.fxReverbParams?.[0]?.preDelayMs ?? 20) / 1000));
    this.reverbConvolver = this.ctx.createConvolver();
    this.reverbConvolver.buffer = this.createReverbImpulse(this.ctx, state.master.reverbDecay);
    this.lastReverbDecay = state.master.reverbDecay;
    this.reverbLoCut = this.ctx.createBiquadFilter();
    this.reverbLoCut.type = 'highpass';
    this.reverbLoCut.frequency.value = Math.max(20, Math.min(600, state.master.fxReverbParams?.[0]?.loCutHz ?? 120));
    this.reverbHiCut = this.ctx.createBiquadFilter();
    this.reverbHiCut.type = 'lowpass';
    this.reverbHiCut.frequency.value = Math.max(1500, Math.min(20000, (state.master.fxReverbParams?.[0]?.hiCutKhz ?? 12) * 1000));
    this.reverbWetGain = this.ctx.createGain();
    this.reverbDryGain = this.ctx.createGain();
    const initRevMix = Math.max(0, Math.min(1, state.master.reverbMix ?? 0.6));
    this.reverbWetGain.gain.value = initRevMix;
    this.reverbDryGain.gain.value = (1 - initRevMix) * 0.45;
    this.fxInputs[0].connect(this.reverbPreDelay);
    this.reverbPreDelay.connect(this.reverbLoCut);
    this.reverbLoCut.connect(this.reverbConvolver);
    this.reverbConvolver.connect(this.reverbHiCut);
    this.reverbHiCut.connect(this.reverbWetGain);
    this.reverbWetGain.connect(this.fxReturns[0]);
    this.fxInputs[0].connect(this.reverbDryGain);
    this.reverbDryGain.connect(this.fxReturns[0]);

    // FX 2: Stereo Warm Delay (wet/dry mix controlled by fxParams[1].mix)
    this.delayNode = this.ctx.createDelay(2.0);
    const delayFilter = this.ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 3200;
    this.delayFeedback = this.ctx.createGain();
    this.delayWetGain = this.ctx.createGain();
    this.delayDryGain = this.ctx.createGain();
    const initDlyMix = Math.max(0, Math.min(1, state.master.fxParams?.[1]?.mix ?? 0.58));
    this.delayWetGain.gain.value = initDlyMix;
    this.delayDryGain.gain.value = (1 - initDlyMix) * 0.4;
    this.fxInputs[1].connect(this.delayNode);
    this.delayNode.connect(delayFilter);
    delayFilter.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode);
    delayFilter.connect(this.delayWetGain);
    this.delayWetGain.connect(this.fxReturns[1]);
    this.fxInputs[1].connect(this.delayDryGain);
    this.delayDryGain.connect(this.fxReturns[1]);

    // FX 3: Stereo Chorus / Mod (wet/dry mix controlled by fxParams[2].mix)
    const chorusDelay = this.ctx.createDelay(0.1);
    chorusDelay.delayTime.value = 0.018;
    this.chorusLfo = this.ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = state.master.chorusRate;
    this.chorusDepthGain = this.ctx.createGain();
    this.chorusDepthGain.gain.value = state.master.chorusDepth * 0.008;
    this.chorusLfo.connect(this.chorusDepthGain);
    this.chorusDepthGain.connect(chorusDelay.delayTime);
    this.chorusLfo.start();
    this.chorusWetGain = this.ctx.createGain();
    this.chorusDryGain = this.ctx.createGain();
    const initChMix = Math.max(0, Math.min(1, state.master.fxParams?.[2]?.mix ?? 0.52));
    this.chorusWetGain.gain.value = initChMix;
    this.chorusDryGain.gain.value = (1 - initChMix) * 0.45;
    this.fxInputs[2].connect(chorusDelay);
    chorusDelay.connect(this.chorusWetGain);
    this.chorusWetGain.connect(this.fxReturns[2]);
    this.fxInputs[2].connect(this.chorusDryGain);
    this.chorusDryGain.connect(this.fxReturns[2]);

    // FX 4: Room / Plate / Chamber Reverb (pre-delay, lo-cut, hi-cut, wet/dry mix)
    this.roomPreDelay = this.ctx.createDelay(0.3);
    this.roomPreDelay.delayTime.value = Math.max(0, Math.min(0.2, (state.master.fxReverbParams?.[3]?.preDelayMs ?? 14) / 1000));
    this.roomLoCut = this.ctx.createBiquadFilter();
    this.roomLoCut.type = 'highpass';
    this.roomLoCut.frequency.value = Math.max(20, Math.min(600, state.master.fxReverbParams?.[3]?.loCutHz ?? 120));
    this.roomConvolver = this.ctx.createConvolver();
    this.roomConvolver.buffer = this.createReverbImpulse(this.ctx, state.master.roomSize);
    this.lastRoomSize = state.master.roomSize;
    this.roomFilter = this.ctx.createBiquadFilter();
    this.roomFilter.type = 'lowpass';
    this.roomFilter.frequency.value = 5000 - state.master.roomDamp * 2800;
    this.roomWetGain = this.ctx.createGain();
    this.roomDryGain = this.ctx.createGain();
    const initRmMix = Math.max(0, Math.min(1, state.master.fxParams?.[3]?.mix ?? 0.52));
    this.roomWetGain.gain.value = initRmMix;
    this.roomDryGain.gain.value = (1 - initRmMix) * 0.45;
    this.fxInputs[3].connect(this.roomPreDelay);
    this.roomPreDelay.connect(this.roomLoCut);
    this.roomLoCut.connect(this.roomConvolver);
    this.roomConvolver.connect(this.roomFilter);
    this.roomFilter.connect(this.roomWetGain);
    this.roomWetGain.connect(this.fxReturns[3]);
    this.fxInputs[3].connect(this.roomDryGain);
    this.roomDryGain.connect(this.fxReturns[3]);

    for (let i = 0; i < 4; i++) {
      this.fxReturns[i].connect(this.fxAnalysers[i]);
      this.fxReturns[i].connect(this.soloFxSends[i]);
      this.soloFxSends[i].connect(this.soloBus);
      this.fxReturns[i].connect(this.masterBus);
    }

    this.masterInsertGain = this.ctx.createGain();
    this.masterInsertGain.gain.value = 0.55;
    this.masterEqHigh.connect(this.masterInsertGain);

    for (const ch of state.channels) {
      if (ch.stripKind !== 'fx') {
        this.createChannelNodes(ch);
      }
    }

    this.syncState(state);
  }

  private createChannelNodes(ch: ChannelState): ChannelNodes {
    const ctx = this.ctx!;
    const input = ctx.createGain();
    const trimGain = ctx.createGain();
    const hpf = ctx.createBiquadFilter();
    hpf.type = 'highpass';
    hpf.Q.value = 0.707;

    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    const eqLowMid = ctx.createBiquadFilter();
    eqLowMid.type = 'peaking';
    const eqHighMid = ctx.createBiquadFilter();
    eqHighMid.type = 'peaking';
    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';

    const comp = ctx.createDynamicsCompressor();
    comp.knee.value = 8;
    const compKeyGain = ctx.createGain();
    compKeyGain.gain.value = 1;
    const compMakeup = ctx.createGain();
    compMakeup.gain.value = 1;
    const compDry = ctx.createGain();
    compDry.gain.value = 0;
    const compWet = ctx.createGain();
    compWet.gain.value = 1;

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const gateScFilter = ctx.createBiquadFilter();
    gateScFilter.type = 'allpass';
    const gateScAnalyser = ctx.createAnalyser();
    gateScAnalyser.fftSize = 256;
    const gateScBuffer = new Float32Array(new ArrayBuffer(256 * 4));

    const compScFilter = ctx.createBiquadFilter();
    compScFilter.type = 'allpass';
    const compScAnalyser = ctx.createAnalyser();
    compScAnalyser.fftSize = 256;
    const compScBuffer = new Float32Array(new ArrayBuffer(256 * 4));

    const panner = ctx.createStereoPanner();
    const autoMixGain = ctx.createGain();
    autoMixGain.gain.value = 1;
    const fader = ctx.createGain();
    const mainSend = ctx.createGain();
    const busSends: [GainNode, GainNode, GainNode, GainNode, GainNode, GainNode] = [
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
    ];
    const busTapNodes: (AudioNode | null)[] = [null, null, null, null, null, null];
    const soloSend = ctx.createGain();
    soloSend.gain.value = 0;
    const fxSends: [GainNode, GainNode, GainNode, GainNode] = [
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
    ];
    const fxTapNodes: (AudioNode | null)[] = [null, null, null, null];
    const insertSendGain = ctx.createGain();
    insertSendGain.gain.value = 0;

    const analyserPre = ctx.createAnalyser();
    analyserPre.fftSize = 2048;
    analyserPre.minDecibels = -90;
    analyserPre.maxDecibels = -10;
    analyserPre.smoothingTimeConstant = 0.25;
    const analyserPost = ctx.createAnalyser();
    analyserPost.fftSize = 2048;
    analyserPost.minDecibels = -90;
    analyserPost.maxDecibels = -10;
    analyserPost.smoothingTimeConstant = 0.25;
    const timeBuffer = new Float32Array(new ArrayBuffer(analyserPost.fftSize * 4));
    const preTimeBuffer = new Float32Array(new ArrayBuffer(analyserPre.fftSize * 4));

    input.connect(trimGain);
    trimGain.connect(analyserPre);
    trimGain.connect(gateScFilter);
    gateScFilter.connect(gateScAnalyser);
    if (this.silentMeterSink) {
      gateScAnalyser.connect(this.silentMeterSink);
    }

    trimGain.connect(hpf);
    hpf.connect(eqLow);
    eqLow.connect(eqLowMid);
    eqLowMid.connect(eqHighMid);
    eqHighMid.connect(eqHigh);
    eqHigh.connect(compScFilter);
    compScFilter.connect(compScAnalyser);
    if (this.silentMeterSink) {
      compScAnalyser.connect(this.silentMeterSink);
    }

    eqHigh.connect(compDry);
    compDry.connect(gateGain);
    eqHigh.connect(comp);
    comp.connect(compKeyGain);
    compKeyGain.connect(compMakeup);
    compMakeup.connect(compWet);
    compWet.connect(gateGain);
    gateGain.connect(panner);
    panner.connect(autoMixGain);
    autoMixGain.connect(fader);

    fader.connect(analyserPost);
    fader.connect(mainSend);
    mainSend.connect(this.masterBus!);
    if (this.soloBus) {
      fader.connect(soloSend);
      soloSend.connect(this.soloBus);
    }

    for (let i = 0; i < 6; i++) {
      fader.connect(busSends[i]);
      busTapNodes[i] = fader;
      if (this.busInputs[i]) {
        busSends[i].connect(this.busInputs[i]);
      }
    }

    for (let i = 0; i < 4; i++) {
      fader.connect(fxSends[i]);
      fxTapNodes[i] = fader;
      fxSends[i].connect(this.fxInputs[i]);
    }
    eqHigh.connect(insertSendGain);

    const nodes: ChannelNodes = {
      input,
      trimGain,
      hpf,
      eqLow,
      eqLowMid,
      eqHighMid,
      eqHigh,
      comp,
      compKeyGain,
      compMakeup,
      compDry,
      compWet,
      gateGain,
      gateScFilter,
      gateScAnalyser,
      gateScBuffer,
      gateScSourceNode: trimGain,
      compScFilter,
      compScAnalyser,
      compScBuffer,
      compScSourceNode: eqHigh,
      panner,
      autoMixGain,
      fader,
      mainSend,
      busSends,
      busTapNodes,
      soloSend,
      fxSends,
      fxTapNodes,
      insertSendGain,
      insertSlotIndex: -1,
      analyserPre,
      analyserPost,
      timeBuffer,
      preTimeBuffer,
      peakHoldDb: -96,
      prePeakHoldDb: -96,
      clipped: false,
      gateGrDb: 0,
      gateCurrentGrDb: 0,
      gateHoldUntilMs: 0,
      compKeyGrDb: 0,
      compCurrentGrDb: 0,
      compHoldUntilMs: 0,
      autoMixGrDb: 0,
      lastRms: 0,
      fileBuffer: null,
      fileSource: null,
      micStream: null,
      micSource: null,
    };
    this.channelNodes.set(ch.id, nodes);
    return nodes;
  }

  public syncState(state: MixerState): void {
    this.currentState = state;
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const anySolo = state.channels.some((c) => c.solo);

    for (const ch of state.channels) {
      if (ch.stripKind === 'fx') {
        const fxIdx = Number(ch.id.replace('fx-', '')) - 1;
        if (fxIdx >= 0 && fxIdx < 4 && this.fxReturns[fxIdx]) {
          const inMuteGrp = ch.muteGroups.some((g) => state.muteGroupsActive[g - 1]);
          const isBypassed = state.master.fxBypass?.[fxIdx] ?? false;
          const muted = ch.mute || inMuteGrp || isBypassed;
          const audible = anySolo ? ch.solo && !muted : !muted;
          const gain = audible ? dbToGain(ch.faderDb) * 0.75 : 0;
          this.fxReturns[fxIdx].gain.setTargetAtTime(gain, now, 0.02);
          if (this.soloFxSends[fxIdx]) {
            this.soloFxSends[fxIdx].gain.setTargetAtTime(ch.solo ? 1 : 0, now, 0.02);
          }
        }
        continue;
      }

      let nodes = this.channelNodes.get(ch.id);
      if (!nodes) {
        nodes = this.createChannelNodes(ch);
      }

      const polarity = ch.phaseInvert ? -1 : 1;
      const totalTrimDb = ch.gainDb + ch.usbTrimDb;
      nodes.trimGain.gain.setTargetAtTime(dbToGain(totalTrimDb) * polarity, now, 0.015);
      nodes.hpf.frequency.setTargetAtTime(ch.hpfEnabled ? ch.hpfFreq : 10, now, 0.02);

      nodes.eqLow.type = mapEqBandMode(ch.eqLowMode, 'lowshelf');
      nodes.eqLow.frequency.setTargetAtTime(ch.eqLowFreq, now, 0.018);
      nodes.eqLow.Q.setTargetAtTime(ch.eqLowMode === 'VEQ' ? ch.eqLowQ * 0.82 : ch.eqLowQ, now, 0.018);
      nodes.eqLow.gain.setTargetAtTime(ch.eqBypass ? 0 : ch.eqLowDb, now, 0.018);

      nodes.eqLowMid.type = mapEqBandMode(ch.eqLowMidMode, 'peaking');
      nodes.eqLowMid.frequency.setTargetAtTime(ch.eqLowMidFreq, now, 0.018);
      nodes.eqLowMid.Q.setTargetAtTime(ch.eqLowMidMode === 'VEQ' ? ch.eqLowMidQ * 0.82 : ch.eqLowMidQ, now, 0.018);
      nodes.eqLowMid.gain.setTargetAtTime(ch.eqBypass ? 0 : ch.eqLowMidDb, now, 0.018);

      nodes.eqHighMid.type = mapEqBandMode(ch.eqHighMidMode, 'peaking');
      nodes.eqHighMid.frequency.setTargetAtTime(ch.eqHighMidFreq, now, 0.018);
      nodes.eqHighMid.Q.setTargetAtTime(ch.eqHighMidMode === 'VEQ' ? ch.eqHighMidQ * 0.82 : ch.eqHighMidQ, now, 0.018);
      nodes.eqHighMid.gain.setTargetAtTime(ch.eqBypass ? 0 : ch.eqHighMidDb, now, 0.018);

      nodes.eqHigh.type = mapEqBandMode(ch.eqHighMode, 'highshelf');
      nodes.eqHigh.frequency.setTargetAtTime(ch.eqHighFreq, now, 0.018);
      nodes.eqHigh.Q.setTargetAtTime(ch.eqHighMode === 'VEQ' ? ch.eqHighQ * 0.82 : ch.eqHighQ, now, 0.018);
      nodes.eqHigh.gain.setTargetAtTime(ch.eqBypass ? 0 : ch.eqHighDb, now, 0.018);

      if (ch.compEnabled) {
        const useDetectorComp =
          ch.compMode === 'Exp' ||
          Boolean(ch.compScOn) ||
          (ch.compScSrc !== undefined && ch.compScSrc !== 'Self');
        const isRms = ch.compDetect === 'RMS';
        const effectiveAttackSec = Math.max(0.001, ((isRms ? ch.compAttackMs * 2.5 : ch.compAttackMs)) / 1000);
        const effectiveReleaseSec = Math.max(0.01, (ch.compReleaseMs + ch.compHoldMs * 0.55) / 1000);
        const wetMix = Math.max(0, Math.min(1, ch.compMix / 100));
        if (useDetectorComp) {
          nodes.comp.threshold.setTargetAtTime(0, now, 0.02);
          nodes.comp.ratio.setTargetAtTime(1, now, 0.02);
        } else {
          nodes.comp.threshold.setTargetAtTime(ch.compThresholdDb, now, 0.02);
          nodes.comp.ratio.setTargetAtTime(ch.compRatio, now, 0.02);
          nodes.compKeyGain.gain.setTargetAtTime(1, now, 0.02);
          nodes.compKeyGrDb = 0;
          nodes.compCurrentGrDb = 0;
        }
        nodes.comp.knee.setTargetAtTime(ch.compKnee * 4 + (isRms ? 4 : 0), now, 0.02);
        nodes.comp.attack.setTargetAtTime(effectiveAttackSec, now, 0.02);
        nodes.comp.release.setTargetAtTime(effectiveReleaseSec, now, 0.02);
        nodes.compMakeup.gain.setTargetAtTime(dbToGain(ch.compGainDb), now, 0.02);
        nodes.compWet.gain.setTargetAtTime(wetMix, now, 0.02);
        nodes.compDry.gain.setTargetAtTime(1 - wetMix, now, 0.02);
      } else {
        nodes.comp.threshold.setTargetAtTime(0, now, 0.02);
        nodes.comp.ratio.setTargetAtTime(1, now, 0.02);
        nodes.compKeyGain.gain.setTargetAtTime(1, now, 0.02);
        nodes.compKeyGrDb = 0;
        nodes.compCurrentGrDb = 0;
        nodes.compHoldUntilMs = 0;
        nodes.compMakeup.gain.setTargetAtTime(1, now, 0.02);
        nodes.compWet.gain.setTargetAtTime(0, now, 0.02);
        nodes.compDry.gain.setTargetAtTime(1, now, 0.02);
      }

      applySideChainFilterParams(nodes.gateScFilter, Boolean(ch.gateScOn), ch.gateScFreq ?? 990, 5, now);
      applySideChainFilterParams(nodes.compScFilter, Boolean(ch.compScOn), ch.compScFreq ?? 990, ch.compScType ?? 5, now);

      nodes.panner.pan.setTargetAtTime(ch.pan, now, 0.015);

      const inMuteGrp = ch.muteGroups.some((g) => state.muteGroupsActive[g - 1]);
      const dcaMuted = ch.dcaGroups.some((d) => state.dcaActive[d - 1]);
      const muted = ch.mute || inMuteGrp || dcaMuted;
      const audible = anySolo ? ch.solo && !muted : !muted;
      const targetGain = audible ? dbToGain(ch.faderDb) : 0;

      nodes.fader.gain.setTargetAtTime(targetGain, now, 0.015);
      nodes.mainSend.gain.setTargetAtTime(ch.mainAssign ? 1 : 0, now, 0.015);
      nodes.soloSend.gain.setTargetAtTime(ch.solo ? 1 : 0, now, 0.015);

      // Update real Bus 1..6 send gains & tap points
      for (let i = 0; i < 6; i++) {
        const tap: SendTapPoint = state.master.busTaps[i] ?? 'Post Fader';
        const desiredTapNode = this.resolveTapNode(nodes, tap);
        if (nodes.busTapNodes[i] !== desiredTapNode) {
          if (nodes.busTapNodes[i]) {
            try {
              nodes.busTapNodes[i]!.disconnect(nodes.busSends[i]);
            } catch {
              // ignore if already disconnected
            }
          }
          desiredTapNode.connect(nodes.busSends[i]);
          nodes.busTapNodes[i] = desiredTapNode;
        }
        const preFaderTap = tap !== 'Post Fader' && tap !== 'Sub Group';
        const sendGain = muted ? 0 : (preFaderTap || audible ? ch.busSends[i] : 0);
        nodes.busSends[i].gain.setTargetAtTime(sendGain, now, 0.02);
      }

      for (let i = 0; i < 4; i++) {
        const tap: SendTapPoint = state.master.fxTaps[i] ?? 'Post Fader';
        const desiredTapNode = this.resolveTapNode(nodes, tap);
        if (nodes.fxTapNodes[i] !== desiredTapNode) {
          if (nodes.fxTapNodes[i]) {
            try {
              nodes.fxTapNodes[i]!.disconnect(nodes.fxSends[i]);
            } catch {
              // ignore if already disconnected
            }
          }
          desiredTapNode.connect(nodes.fxSends[i]);
          nodes.fxTapNodes[i] = desiredTapNode;
        }
        const preFaderTap = tap !== 'Post Fader' && tap !== 'Sub Group';
        const sendGain = muted ? 0 : (preFaderTap || audible ? ch.fxSends[i] * 0.85 : 0);
        nodes.fxSends[i].gain.setTargetAtTime(sendGain, now, 0.02);
      }

      const insertMatch = /^FX\s+([1-4])$/i.exec(ch.insertSlot ?? '');
      const desiredInsertIdx = insertMatch ? Number(insertMatch[1]) - 1 : -1;
      if (nodes.insertSlotIndex !== desiredInsertIdx) {
        if (nodes.insertSlotIndex >= 0 && this.fxInputs[nodes.insertSlotIndex]) {
          try {
            nodes.insertSendGain.disconnect(this.fxInputs[nodes.insertSlotIndex]);
          } catch {
            // ignore
          }
        }
        if (desiredInsertIdx >= 0 && this.fxInputs[desiredInsertIdx]) {
          nodes.insertSendGain.connect(this.fxInputs[desiredInsertIdx]);
        }
        nodes.insertSlotIndex = desiredInsertIdx;
      }
      nodes.insertSendGain.gain.setTargetAtTime(desiredInsertIdx >= 0 && audible ? 0.65 : 0, now, 0.02);
    }

    // Second pass: route Gate & Comp KeySrc connections now that all channel nodes exist
    for (const ch of state.channels) {
      if (ch.stripKind === 'fx') continue;
      const nodes = this.channelNodes.get(ch.id);
      if (!nodes) continue;

      const gateKeyId = parseKeyChannelId(ch.gateScSrc);
      const desiredGateSrc = (gateKeyId ? this.channelNodes.get(gateKeyId)?.trimGain : null) ?? nodes.trimGain;
      if (nodes.gateScSourceNode !== desiredGateSrc) {
        if (nodes.gateScSourceNode) {
          try {
            nodes.gateScSourceNode.disconnect(nodes.gateScFilter);
          } catch {
            // ignore
          }
        }
        desiredGateSrc.connect(nodes.gateScFilter);
        nodes.gateScSourceNode = desiredGateSrc;
      }

      const compKeyId = parseKeyChannelId(ch.compScSrc);
      const desiredCompSrc = (compKeyId ? this.channelNodes.get(compKeyId)?.trimGain : null) ?? nodes.eqHigh;
      if (nodes.compScSourceNode !== desiredCompSrc) {
        if (nodes.compScSourceNode) {
          try {
            nodes.compScSourceNode.disconnect(nodes.compScFilter);
          } catch {
            // ignore
          }
        }
        desiredCompSrc.connect(nodes.compScFilter);
        nodes.compScSourceNode = desiredCompSrc;
      }
    }

    if (this.soloMasterTap) {
      this.soloMasterTap.gain.setTargetAtTime(state.master.solo || !anySolo ? 0 : 0, now, 0.02);
      // When master.solo is active (or no channel is soloed, X-AIR Mon/Solo can monitor solo bus / LR)
      this.soloMasterTap.gain.setTargetAtTime(state.master.solo ? 1 : 0, now, 0.02);
    }

    this.syncMaster(state.master, now);
  }

  private resolveTapNode(nodes: ChannelNodes, tap: SendTapPoint): AudioNode {
    switch (tap) {
      case 'Input':
      case 'Pre EQ':
        return nodes.trimGain;
      case 'Post EQ':
        return nodes.eqHigh;
      case 'Pre Fader':
        return nodes.autoMixGain;
      case 'Post Fader':
      case 'Sub Group':
      default:
        return nodes.fader;
    }
  }

  private syncMaster(master: MasterState, now: number): void {
    if (!this.masterFader || !this.masterLimiter) return;

    const eqBypass = master.eqBypass ?? false;
    if (this.masterEqLow && this.masterEqLowMid && this.masterEqHighMid && this.masterEqHigh) {
      const lowMode = master.eqLowMode ?? 'PEQ';
      this.masterEqLow.type = mapEqBandMode(lowMode, 'peaking');
      this.masterEqLow.frequency.setTargetAtTime(master.eqLowFreq ?? 124.7, now, 0.018);
      this.masterEqLow.Q.setTargetAtTime(lowMode === 'VEQ' ? (master.eqLowQ ?? 2.0) * 0.82 : (master.eqLowQ ?? 2.0), now, 0.018);
      this.masterEqLow.gain.setTargetAtTime(eqBypass ? 0 : (master.eqLowDb ?? 0), now, 0.018);

      const lmMode = master.eqLowMidMode ?? 'PEQ';
      this.masterEqLowMid.type = mapEqBandMode(lmMode, 'peaking');
      this.masterEqLowMid.frequency.setTargetAtTime(master.eqLowMidFreq ?? 496.6, now, 0.018);
      this.masterEqLowMid.Q.setTargetAtTime(lmMode === 'VEQ' ? (master.eqLowMidQ ?? 2.0) * 0.82 : (master.eqLowMidQ ?? 2.0), now, 0.018);
      this.masterEqLowMid.gain.setTargetAtTime(eqBypass ? 0 : (master.eqLowMidDb ?? 0), now, 0.018);

      const hmMode = master.eqHighMidMode ?? 'PEQ';
      this.masterEqHighMid.type = mapEqBandMode(hmMode, 'peaking');
      this.masterEqHighMid.frequency.setTargetAtTime(master.eqHighMidFreq ?? 1970, now, 0.018);
      this.masterEqHighMid.Q.setTargetAtTime(hmMode === 'VEQ' ? (master.eqHighMidQ ?? 2.0) * 0.82 : (master.eqHighMidQ ?? 2.0), now, 0.018);
      this.masterEqHighMid.gain.setTargetAtTime(eqBypass ? 0 : (master.eqHighMidDb ?? 0), now, 0.018);

      const highMode = master.eqHighMode ?? 'HShv';
      this.masterEqHigh.type = mapEqBandMode(highMode, 'highshelf');
      this.masterEqHigh.frequency.setTargetAtTime(master.eqHighFreq ?? 10020, now, 0.018);
      this.masterEqHigh.Q.setTargetAtTime(highMode === 'VEQ' ? (master.eqHighQ ?? 2.0) * 0.82 : (master.eqHighQ ?? 2.0), now, 0.018);
      this.masterEqHigh.gain.setTargetAtTime(eqBypass ? 0 : (master.eqHighDb ?? 0), now, 0.018);
    }

    if (this.masterComp && this.masterCompMakeup && this.masterCompKeyGain && this.masterCompDry && this.masterCompWet) {
      if (this.masterCompScFilter && this.masterEqHigh) {
        applySideChainFilterParams(
          this.masterCompScFilter,
          Boolean(master.compScOn),
          master.compScFreq ?? 990,
          master.compScType ?? 5,
          now,
        );
        const keyId = parseKeyChannelId(master.compScSrc);
        const desiredSrc = (keyId ? this.channelNodes.get(keyId)?.trimGain : null) ?? this.masterEqHigh;
        if (this.masterCompScSourceNode !== desiredSrc) {
          if (this.masterCompScSourceNode) {
            try {
              this.masterCompScSourceNode.disconnect(this.masterCompScFilter);
            } catch {
              // ignore
            }
          }
          desiredSrc.connect(this.masterCompScFilter);
          this.masterCompScSourceNode = desiredSrc;
        }
      }

      if (master.compEnabled) {
        const useDetectorComp =
          master.compMode === 'Exp' ||
          Boolean(master.compScOn) ||
          (master.compScSrc !== undefined && master.compScSrc !== 'Self');
        const isRms = master.compDetect === 'RMS';
        const effectiveAttackSec = Math.max(0.001, ((isRms ? (master.compAttackMs ?? 10) * 2.5 : (master.compAttackMs ?? 10))) / 1000);
        const effectiveReleaseSec = Math.max(0.01, ((master.compReleaseMs ?? 151) + (master.compHoldMs ?? 10) * 0.55) / 1000);
        const wetMix = Math.max(0, Math.min(1, (master.compMix ?? 100) / 100));

        if (useDetectorComp) {
          this.masterComp.threshold.setTargetAtTime(0, now, 0.02);
          this.masterComp.ratio.setTargetAtTime(1, now, 0.02);
        } else {
          this.masterComp.threshold.setTargetAtTime(master.compThresholdDb ?? -18, now, 0.02);
          this.masterComp.ratio.setTargetAtTime(master.compRatio ?? 3.0, now, 0.02);
          this.masterCompKeyGain.gain.setTargetAtTime(1, now, 0.02);
          this.masterCompCurrentGrDb = 0;
        }
        this.masterComp.knee.setTargetAtTime((master.compKnee ?? 1) * 4 + (isRms ? 4 : 0), now, 0.02);
        this.masterComp.attack.setTargetAtTime(effectiveAttackSec, now, 0.02);
        this.masterComp.release.setTargetAtTime(effectiveReleaseSec, now, 0.02);
        this.masterCompMakeup.gain.setTargetAtTime(dbToGain(master.compGainDb ?? 0), now, 0.02);
        this.masterCompWet.gain.setTargetAtTime(wetMix, now, 0.02);
        this.masterCompDry.gain.setTargetAtTime(1 - wetMix, now, 0.02);
      } else {
        this.masterComp.threshold.setTargetAtTime(0, now, 0.02);
        this.masterComp.ratio.setTargetAtTime(1, now, 0.02);
        this.masterCompKeyGain.gain.setTargetAtTime(1, now, 0.02);
        this.masterCompCurrentGrDb = 0;
        this.masterCompHoldUntilMs = 0;
        this.masterCompMakeup.gain.setTargetAtTime(1, now, 0.02);
        this.masterCompWet.gain.setTargetAtTime(0, now, 0.02);
        this.masterCompDry.gain.setTargetAtTime(1, now, 0.02);
      }
    }

    if (this.masterBalance) {
      this.masterBalance.pan.setTargetAtTime(Math.max(-1, Math.min(1, master.pan ?? 0)), now, 0.015);
    }

    const targetMaster = master.mute ? 0 : dbToGain(master.faderDb);
    this.masterFader.gain.setTargetAtTime(targetMaster, now, 0.015);
    if (this.masterInsertGain) {
      const mMatch = /^FX\s+([1-4])$/i.exec(master.insertSlot ?? '');
      const desiredMIdx = mMatch ? Number(mMatch[1]) - 1 : -1;
      if (this.masterInsertSlotIndex !== desiredMIdx) {
        if (this.masterInsertSlotIndex >= 0 && this.fxInputs[this.masterInsertSlotIndex]) {
          try {
            this.masterInsertGain.disconnect(this.fxInputs[this.masterInsertSlotIndex]);
          } catch {
            // ignore
          }
        }
        if (desiredMIdx >= 0 && this.fxInputs[desiredMIdx]) {
          this.masterInsertGain.connect(this.fxInputs[desiredMIdx]);
        }
        this.masterInsertSlotIndex = desiredMIdx;
      }
      this.masterInsertGain.gain.setTargetAtTime(desiredMIdx >= 0 && !master.mute ? 0.45 : 0, now, 0.02);
    }
    this.masterLimiter.ratio.setTargetAtTime(master.limiterEnabled ? 20 : 1, now, 0.02);
    this.masterLimiter.threshold.setTargetAtTime(master.limiterEnabled ? -1.0 : 0, now, 0.02);

    for (let i = 0; i < 6; i++) {
      if (this.busMasterGains[i]) {
        const busLv = Math.max(0, Math.min(1.5, master.busLevels?.[i] ?? 0.75));
        this.busMasterGains[i].gain.setTargetAtTime(busLv, now, 0.02);
      }
    }

    if (this.geqFilters.length > 0) {
      for (let i = 0; i < this.geqFilters.length; i++) {
        const gainDb = master.geqEnabled ? Math.max(-15, Math.min(15, master.geqBands?.[i] ?? 0)) : 0;
        this.geqFilters[i].gain.setTargetAtTime(gainDb, now, 0.02);
      }
    }

    const fxTypes = master.fxTypes ?? ['hall-reverb', 'stereo-delay', 'stereo-chorus', 'plate-reverb'];
    const fxParams = master.fxParams;
    const modeForId = (id: string): 'hall' | 'gated' | 'reverse' => {
      if (id === 'gated-reverb') return 'gated';
      if (id === 'reverse-reverb') return 'reverse';
      return 'hall';
    };

    const delayMs = fxParams?.[1]
      ? fxTypes[1].includes('delay')
        ? fxParams[1].p1
        : Math.max(80, Math.min(950, 120 + fxParams[1].p1 * 6))
      : master.delayTimeMs;
    const delayFb = fxParams?.[1]
      ? Math.max(0, Math.min(0.82, fxTypes[1].includes('delay') ? fxParams[1].p2 / 100 : fxParams[1].p2 / 140))
      : master.delayFeedback;

    if (this.delayNode && this.delayFeedback) {
      this.delayNode.delayTime.setTargetAtTime(Math.max(0.05, Math.min(1.5, delayMs / 1000)), now, 0.04);
      this.delayFeedback.gain.setTargetAtTime(Math.max(0, Math.min(0.82, delayFb)), now, 0.03);
    }

    const chRate = fxParams?.[2]
      ? fxTypes[2].includes('chorus') || fxTypes[2].includes('flanger') || fxTypes[2].includes('phaser') || fxTypes[2].includes('tremolo') || fxTypes[2].includes('rotary')
        ? Math.max(0.2, Math.min(10, fxParams[2].p1))
        : Math.max(0.4, Math.min(6, fxParams[2].p1 / 100 + 0.5))
      : master.chorusRate;
    const chDepth = fxParams?.[2] ? Math.max(0, Math.min(1, fxParams[2].p2 / 100)) : master.chorusDepth;

    if (this.chorusLfo && this.chorusDepthGain) {
      this.chorusLfo.frequency.setTargetAtTime(chRate, now, 0.04);
      this.chorusDepthGain.gain.setTargetAtTime(chDepth * 0.008, now, 0.04);
    }

    const rev0 = master.fxReverbParams?.[0];
    const rev3 = master.fxReverbParams?.[3];
    if (this.reverbPreDelay && rev0) {
      this.reverbPreDelay.delayTime.setTargetAtTime(Math.max(0, Math.min(0.2, rev0.preDelayMs / 1000)), now, 0.03);
    }
    if (this.reverbLoCut && rev0) {
      this.reverbLoCut.frequency.setTargetAtTime(Math.max(20, Math.min(600, rev0.loCutHz)), now, 0.03);
    }
    if (this.reverbHiCut && rev0) {
      this.reverbHiCut.frequency.setTargetAtTime(Math.max(1500, Math.min(20000, rev0.hiCutKhz * 1000)), now, 0.03);
    }
    if (this.roomPreDelay && rev3) {
      this.roomPreDelay.delayTime.setTargetAtTime(Math.max(0, Math.min(0.2, rev3.preDelayMs / 1000)), now, 0.03);
    }
    if (this.roomLoCut && rev3) {
      this.roomLoCut.frequency.setTargetAtTime(Math.max(20, Math.min(600, rev3.loCutHz)), now, 0.03);
    }

    const rmDamp = fxParams?.[3] ? Math.max(0, Math.min(1, fxParams[3].p2 / 100)) : master.roomDamp;
    if (this.roomFilter) {
      const isBrightFx = fxTypes[3].includes('exciter') || fxTypes[3].includes('enhancer') || fxTypes[3].includes('amp');
      const hiCutHz = rev3 ? Math.max(1500, Math.min(20000, rev3.hiCutKhz * 1000)) : (isBrightFx ? 9500 - rmDamp * 2500 : 5200 - rmDamp * 3000);
      this.roomFilter.frequency.setTargetAtTime(hiCutHz, now, 0.04);
    }

    if (this.reverbWetGain && this.reverbDryGain) {
      const baseMix = Math.max(0, Math.min(1, fxParams?.[0]?.mix ?? master.reverbMix ?? 0.6));
      const lvlTrim = rev0 ? Math.pow(10, Math.max(-12, Math.min(12, rev0.levelDb)) / 20) : 1;
      const tailTrim = rev0 && fxTypes[0] === 'ambience-reverb' ? 0.5 + (rev0.tailGainPct / 100) * 0.9 : 1;
      this.reverbWetGain.gain.setTargetAtTime(Math.min(1.8, baseMix * lvlTrim * tailTrim), now, 0.03);
      this.reverbDryGain.gain.setTargetAtTime((1 - baseMix) * 0.45, now, 0.03);
    }
    if (this.delayWetGain && this.delayDryGain) {
      const dMix = Math.max(0, Math.min(1, fxParams?.[1]?.mix ?? 0.58));
      this.delayWetGain.gain.setTargetAtTime(dMix, now, 0.03);
      this.delayDryGain.gain.setTargetAtTime((1 - dMix) * 0.4, now, 0.03);
    }
    if (this.chorusWetGain && this.chorusDryGain) {
      const cMix = Math.max(0, Math.min(1, fxParams?.[2]?.mix ?? 0.52));
      this.chorusWetGain.gain.setTargetAtTime(cMix, now, 0.03);
      this.chorusDryGain.gain.setTargetAtTime((1 - cMix) * 0.45, now, 0.03);
    }
    if (this.roomWetGain && this.roomDryGain) {
      const rmMix = Math.max(0, Math.min(1, fxParams?.[3]?.mix ?? 0.52));
      const rmLvl = rev3 ? Math.pow(10, Math.max(-12, Math.min(12, rev3.levelDb)) / 20) : 1;
      this.roomWetGain.gain.setTargetAtTime(Math.min(1.8, rmMix * rmLvl), now, 0.03);
      this.roomDryGain.gain.setTargetAtTime((1 - rmMix) * 0.45, now, 0.03);
    }

    const desiredRevDecay = rev0
      ? Math.max(0.25, Math.min(6.0, rev0.decaySec))
      : fxParams?.[0]
        ? Math.max(0.35, Math.min(5.0, fxParams[0].p1 > 8 ? fxParams[0].p1 / 30 : fxParams[0].p1))
        : master.reverbDecay;
    const desiredRevMode = modeForId(fxTypes[0]);
    if (
      this.reverbConvolver &&
      this.ctx &&
      (Math.abs(desiredRevDecay - this.lastReverbDecay) > 0.25 || desiredRevMode !== this.lastReverbMode)
    ) {
      this.lastReverbDecay = desiredRevDecay;
      this.lastReverbMode = desiredRevMode;
      this.reverbConvolver.buffer = this.createReverbImpulse(this.ctx, desiredRevDecay, desiredRevMode);
    }

    const desiredRoomSize = rev3
      ? Math.max(0.25, Math.min(6.0, rev3.decaySec))
      : fxParams?.[3]
        ? Math.max(0.35, Math.min(4.5, fxParams[3].p1 > 8 ? fxParams[3].p1 / 30 : fxParams[3].p1))
        : master.roomSize;
    const desiredRoomMode = modeForId(fxTypes[3]);
    if (
      this.roomConvolver &&
      this.ctx &&
      (Math.abs(desiredRoomSize - this.lastRoomSize) > 0.2 || desiredRoomMode !== this.lastRoomMode)
    ) {
      this.lastRoomSize = desiredRoomSize;
      this.lastRoomMode = desiredRoomMode;
      this.roomConvolver.buffer = this.createReverbImpulse(this.ctx, desiredRoomSize, desiredRoomMode);
    }
  }

  public start(state: MixerState): void {
    this.ensureInitialized(state);
    if (this.isPlaying || !this.ctx) return;

    this.isPlaying = true;
    this.currentStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.04;

    for (const ch of state.channels) {
      if (ch.sourceType === 'file') {
        this.startFileLoop(ch.id);
      }
    }

    this.schedulerTimer = window.setInterval(() => this.schedulerTick(), 25);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.channelNodes.forEach((nodes) => {
      if (nodes.fileSource) {
        try {
          nodes.fileSource.stop();
        } catch {
          // ignore
        }
        nodes.fileSource.disconnect();
        nodes.fileSource = null;
      }
    });
  }

  public async loadFileForChannel(channelId: string, file: File, state: MixerState): Promise<void> {
    this.ensureInitialized(state);
    const nodes = this.channelNodes.get(channelId);
    if (!nodes || !this.ctx) return;
    const arrayBuf = await file.arrayBuffer();
    const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
    nodes.fileBuffer = audioBuf;
    if (this.isPlaying) {
      this.startFileLoop(channelId);
    }
  }

  public async loadAudioBlobForChannel(channelId: string, blob: Blob, state: MixerState): Promise<void> {
    this.ensureInitialized(state);
    const nodes = this.channelNodes.get(channelId);
    if (!nodes || !this.ctx) return;
    const arrayBuf = await blob.arrayBuffer();
    const audioBuf = await this.ctx.decodeAudioData(arrayBuf);
    nodes.fileBuffer = audioBuf;
    if (this.isPlaying) {
      this.startFileLoop(channelId);
    }
  }

  public startRecording(state: MixerState): void {
    this.ensureInitialized(state);
    this.recChunksL = [];
    this.recChunksR = [];
    this.recStartMs = performance.now();
    this.recording = true;
  }

  public stopRecording(): { blob: Blob; url: string; durationSec: number } | null {
    if (!this.recording) return null;
    this.recording = false;
    const durationSec = Math.max(0.1, (performance.now() - this.recStartMs) / 1000);
    const sampleRate = this.ctx?.sampleRate ?? 48000;
    const blob = this.encodeWav(this.recChunksL, this.recChunksR, sampleRate);
    this.recChunksL = [];
    this.recChunksR = [];
    if (blob.size <= 44) return null;
    return { blob, url: URL.createObjectURL(blob), durationSec };
  }

  public isRecording(): boolean {
    return this.recording;
  }

  public getRecordingSeconds(): number {
    if (!this.recording) return 0;
    return Math.max(0, (performance.now() - this.recStartMs) / 1000);
  }

  private encodeWav(chunksL: Float32Array[], chunksR: Float32Array[], sampleRate: number): Blob {
    let totalSamples = 0;
    for (const c of chunksL) totalSamples += c.length;
    const buffer = new ArrayBuffer(44 + totalSamples * 4);
    const view = new DataView(buffer);

    const writeStr = (offset: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + totalSamples * 4, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 2, true); // Stereo
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, totalSamples * 4, true);

    let offset = 44;
    for (let i = 0; i < chunksL.length; i++) {
      const lArr = chunksL[i];
      const rArr = chunksR[i] ?? lArr;
      for (let j = 0; j < lArr.length; j++) {
        const sL = Math.max(-1, Math.min(1, lArr[j]));
        const sR = Math.max(-1, Math.min(1, rArr[j]));
        view.setInt16(offset, sL < 0 ? sL * 0x8000 : sL * 0x7fff, true);
        view.setInt16(offset + 2, sR < 0 ? sR * 0x8000 : sR * 0x7fff, true);
        offset += 4;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  private startFileLoop(channelId: string): void {
    const nodes = this.channelNodes.get(channelId);
    if (!nodes || !nodes.fileBuffer || !this.ctx) return;
    if (nodes.fileSource) {
      try {
        nodes.fileSource.stop();
      } catch {
        // ignore
      }
      nodes.fileSource.disconnect();
    }
    const src = this.ctx.createBufferSource();
    src.buffer = nodes.fileBuffer;
    src.loop = true;
    src.connect(nodes.input);
    src.start(0);
    nodes.fileSource = src;
  }

  public stopFileLoop(channelId: string): void {
    const nodes = this.channelNodes.get(channelId);
    if (!nodes?.fileSource) return;
    try {
      nodes.fileSource.stop();
    } catch {
      // ignore
    }
    nodes.fileSource.disconnect();
    nodes.fileSource = null;
  }

  public async enableMicForChannel(channelId: string, state: MixerState): Promise<void> {
    this.ensureInitialized(state);
    const nodes = this.channelNodes.get(channelId);
    if (!nodes || !this.ctx) return;
    this.disableMicForChannel(channelId);
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    const src = this.ctx.createMediaStreamSource(stream);
    src.connect(nodes.input);
    nodes.micStream = stream;
    nodes.micSource = src;
  }

  public disableMicForChannel(channelId: string): void {
    const nodes = this.channelNodes.get(channelId);
    if (!nodes) return;
    if (nodes.micSource) {
      nodes.micSource.disconnect();
      nodes.micSource = null;
    }
    if (nodes.micStream) {
      nodes.micStream.getTracks().forEach((t) => t.stop());
      nodes.micStream = null;
    }
  }

  public resetClips(): void {
    this.masterClipped = false;
    this.masterPeakHoldDbL = -96;
    this.masterPeakHoldDbR = -96;
    this.soloPeakHoldDbL = -96;
    this.soloPeakHoldDbR = -96;
    this.fxPeaks = [-96, -96, -96, -96];
    this.fxSendPeaks = [-96, -96, -96, -96];
    this.busPeaks = [-96, -96, -96, -96, -96, -96];
    this.channelNodes.forEach((n) => {
      n.clipped = false;
      n.peakHoldDb = -96;
      n.prePeakHoldDb = -96;
    });
  }

  public getChannelMeters(): Record<string, ChannelMeterData> {
    const out: Record<string, ChannelMeterData> = {};
    const nowMs = performance.now();
    const dt = Math.min(0.2, Math.max(0.01, (nowMs - this.lastMeterTime) / 1000 || 0.03));
    this.lastMeterTime = nowMs;
    const decayDb = 16 * dt;

    // First pass: measure post-fader + real pre-fader RMS and gate state
    const energyByAxis: Record<'X' | 'Y', number> = { X: 0, Y: 0 };
    const weightedEnergyByCh = new Map<string, { axis: 'X' | 'Y'; energy: number }>();

    this.channelNodes.forEach((nodes, id) => {
      nodes.analyserPost.getFloatTimeDomainData(nodes.timeBuffer);
      let peak = 0;
      let sumSq = 0;
      for (let i = 0; i < nodes.timeBuffer.length; i++) {
        const s = Math.abs(nodes.timeBuffer[i]);
        if (s > peak) peak = s;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / nodes.timeBuffer.length);
      nodes.lastRms = rms;
      const peakDb = peak > 0.00001 ? 20 * Math.log10(peak) : -96;

      // Measure real Pre-EQ / Pre-Fader input signal (Analog Inputs / USB Returns)
      nodes.analyserPre.getFloatTimeDomainData(nodes.preTimeBuffer);
      let prePeak = 0;
      let preSumSq = 0;
      for (let i = 0; i < nodes.preTimeBuffer.length; i++) {
        const a = Math.abs(nodes.preTimeBuffer[i]);
        if (a > prePeak) prePeak = a;
        preSumSq += a * a;
      }
      const preRms = Math.sqrt(preSumSq / nodes.preTimeBuffer.length);
      const prePeakDb = prePeak > 0.00001 ? 20 * Math.log10(prePeak) : -96;
      if (prePeakDb > nodes.prePeakHoldDb) {
        nodes.prePeakHoldDb = prePeakDb;
      } else if (nodes.prePeakHoldDb - prePeakDb > 1.0) {
        nodes.prePeakHoldDb = Math.max(-96, nodes.prePeakHoldDb - decayDb);
      }

      const ch = this.currentState?.channels.find((c) => c.id === id);
      if (ch?.gateEnabled && this.ctx) {
        const useGateSc = Boolean(ch.gateScOn) || (ch.gateScSrc !== undefined && ch.gateScSrc !== 'Self');
        let gateDetectDb = prePeakDb;
        if (useGateSc) {
          nodes.gateScAnalyser.getFloatTimeDomainData(nodes.gateScBuffer);
          let scPeak = 0;
          for (let i = 0; i < nodes.gateScBuffer.length; i++) {
            const a = Math.abs(nodes.gateScBuffer[i]);
            if (a > scPeak) scPeak = a;
          }
          gateDetectDb = scPeak > 0.00001 ? 20 * Math.log10(scPeak) : -96;
        }

        const isDucker = ch.gateMode === 'Ducker';
        const triggered = gateDetectDb >= ch.gateThresholdDb;
        if (triggered) {
          nodes.gateHoldUntilMs = nowMs + ch.gateHoldMs;
        }
        const inHold = nowMs <= nodes.gateHoldUntilMs;

        let targetGrDb = 0;
        if (isDucker) {
          targetGrDb = triggered || inHold ? -ch.gateRangeDb : 0;
        } else if (!triggered && !inHold) {
          const underDb = Math.max(0, ch.gateThresholdDb - gateDetectDb);
          if (ch.gateMode === 'Exp 2:1') {
            targetGrDb = -Math.min(ch.gateRangeDb, underDb * 1.0);
          } else if (ch.gateMode === 'Exp 3:1') {
            targetGrDb = -Math.min(ch.gateRangeDb, underDb * 2.0);
          } else if (ch.gateMode === 'Exp 4:1') {
            targetGrDb = -Math.min(ch.gateRangeDb, underDb * 3.0);
          } else {
            targetGrDb = -ch.gateRangeDb;
          }
        }

        const opening = isDucker ? targetGrDb < nodes.gateCurrentGrDb : targetGrDb > nodes.gateCurrentGrDb;
        const timeConstantSec = opening
          ? Math.max(0.002, ch.gateAttackMs / 1000)
          : Math.max(0.02, ch.gateReleaseMs / 1000);
        const alpha = 1 - Math.exp(-dt / timeConstantSec);
        nodes.gateCurrentGrDb += (targetGrDb - nodes.gateCurrentGrDb) * alpha;
        const targetGain = Math.pow(10, nodes.gateCurrentGrDb / 20);
        nodes.gateGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, timeConstantSec);
        nodes.gateGrDb = Math.abs(nodes.gateCurrentGrDb) < 0.05 ? 0 : nodes.gateCurrentGrDb;
      } else if (this.ctx) {
        nodes.gateHoldUntilMs = 0;
        nodes.gateCurrentGrDb = 0;
        nodes.gateGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
        nodes.gateGrDb = 0;
      }

      // Compressor / Expander Side-Chain & Exp Mode DSP
      const useCompKey =
        ch?.compEnabled &&
        (ch.compMode === 'Exp' ||
          Boolean(ch.compScOn) ||
          (ch.compScSrc !== undefined && ch.compScSrc !== 'Self'));
      if (ch && useCompKey && this.ctx) {
        nodes.compScAnalyser.getFloatTimeDomainData(nodes.compScBuffer);
        let scPeak = 0;
        let scSq = 0;
        for (let i = 0; i < nodes.compScBuffer.length; i++) {
          const a = Math.abs(nodes.compScBuffer[i]);
          if (a > scPeak) scPeak = a;
          scSq += a * a;
        }
        const scRms = Math.sqrt(scSq / nodes.compScBuffer.length);
        const level = ch.compDetect === 'RMS' ? scRms : scPeak;
        const scDb = level > 0.00001 ? 20 * Math.log10(level) : -96;
        let targetCompGr = evalCompEnvelopeGrDb(
          scDb,
          ch.compThresholdDb,
          ch.compRatio,
          ch.compKnee,
          ch.compMode,
        );
        if (targetCompGr < -0.1) {
          nodes.compHoldUntilMs = nowMs + ch.compHoldMs;
        } else if (nowMs <= nodes.compHoldUntilMs && nodes.compCurrentGrDb < -0.1) {
          targetCompGr = nodes.compCurrentGrDb;
        }
        const attacking = targetCompGr < nodes.compCurrentGrDb;
        const tcSec = attacking
          ? Math.max(0.001, (ch.compDetect === 'RMS' ? ch.compAttackMs * 2.5 : ch.compAttackMs) / 1000)
          : Math.max(0.02, ch.compReleaseMs / 1000);
        const alpha = 1 - Math.exp(-dt / tcSec);
        nodes.compCurrentGrDb += (targetCompGr - nodes.compCurrentGrDb) * alpha;
        nodes.compKeyGain.gain.setTargetAtTime(Math.pow(10, nodes.compCurrentGrDb / 20), this.ctx.currentTime, tcSec);
        nodes.compKeyGrDb = Math.abs(nodes.compCurrentGrDb) < 0.05 ? 0 : nodes.compCurrentGrDb;
      } else if (this.ctx) {
        nodes.compHoldUntilMs = 0;
        nodes.compCurrentGrDb = 0;
        nodes.compKeyGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
        nodes.compKeyGrDb = 0;
      }

      if (ch && ch.autoMix !== 'none' && !ch.mute) {
        const axisActive =
          (ch.autoMix === 'X' && this.currentState?.autoMixX) ||
          (ch.autoMix === 'Y' && this.currentState?.autoMixY);
        if (axisActive) {
          const weightLin = dbToGain(ch.autoMixWeightDb);
          const e = Math.max(0.00005, rms * weightLin);
          energyByAxis[ch.autoMix] += e;
          weightedEnergyByCh.set(id, { axis: ch.autoMix, energy: e });
        }
      }

      if (peak > 0.985) nodes.clipped = true;
      if (peakDb > nodes.peakHoldDb) {
        nodes.peakHoldDb = peakDb;
      } else if (nodes.peakHoldDb - peakDb > 1.0) {
        nodes.peakHoldDb = Math.max(-96, nodes.peakHoldDb - decayDb);
      }

      out[id] = {
        peak: Math.pow(10, nodes.peakHoldDb / 20),
        rms,
        prePeak: Math.pow(10, nodes.prePeakHoldDb / 20),
        preRms,
        clipped: nodes.clipped,
        gainReductionDb: useCompKey ? nodes.compKeyGrDb : (nodes.comp.reduction || 0),
        gateGrDb: nodes.gateGrDb,
        autoMixGrDb: nodes.autoMixGrDb,
      };
    });

    // Apply live Auto-Mix Gain-Sharing ducking per axis (X / Y)
    if (this.ctx) {
      const now = this.ctx.currentTime;
      this.channelNodes.forEach((nodes, id) => {
        const entry = weightedEnergyByCh.get(id);
        if (!entry) {
          nodes.autoMixGain.gain.setTargetAtTime(1, now, 0.05);
          nodes.autoMixGrDb = 0;
        } else {
          const total = Math.max(0.0001, energyByAxis[entry.axis]);
          const share = Math.max(0.18, Math.min(1, entry.energy / total));
          const grDb = Math.max(-15, Math.min(0, 20 * Math.log10(share)));
          const gainLin = dbToGain(grDb);
          nodes.autoMixGain.gain.setTargetAtTime(gainLin, now, 0.045);
          nodes.autoMixGrDb = grDb;
        }
        if (out[id]) {
          out[id].autoMixGrDb = nodes.autoMixGrDb;
        }
      });
    }

    // FX 1..4 return meters
    for (let i = 0; i < 4; i++) {
      const a = this.fxAnalysers[i];
      const buf = this.fxTimeBuffers[i];
      if (!a || !buf) continue;
      a.getFloatTimeDomainData(buf);
      let peak = 0;
      let sumSq = 0;
      for (let j = 0; j < buf.length; j++) {
        const s = Math.abs(buf[j]);
        if (s > peak) peak = s;
        sumSq += s * s;
      }
      const peakDb = peak > 0.00001 ? 20 * Math.log10(peak) : -96;
      this.fxPeaks[i] = peakDb > this.fxPeaks[i] ? peakDb : Math.max(-96, this.fxPeaks[i] - decayDb);
      const pk = Math.pow(10, this.fxPeaks[i] / 20);
      const rms = Math.sqrt(sumSq / buf.length);
      out[`fx-${i + 1}`] = {
        peak: pk,
        rms,
        prePeak: pk,
        preRms: rms,
        clipped: peak > 0.99,
        gainReductionDb: 0,
        gateGrDb: 0,
        autoMixGrDb: 0,
      };
    }

    return out;
  }

  private measureMonoAnalyser(
    analyser: AnalyserNode | undefined,
    buf: Float32Array<ArrayBuffer> | undefined,
    peakHoldArr: number[],
    idx: number,
  ): { peak: number; rms: number } {
    if (!analyser || !buf) return { peak: 0, rms: 0 };
    analyser.getFloatTimeDomainData(buf);
    let peak = 0;
    let sumSq = 0;
    for (let j = 0; j < buf.length; j++) {
      const s = Math.abs(buf[j]);
      if (s > peak) peak = s;
      sumSq += s * s;
    }
    const db = peak > 0.00001 ? 20 * Math.log10(peak) : -96;
    peakHoldArr[idx] = db > peakHoldArr[idx] ? db : Math.max(-96, peakHoldArr[idx] - 0.55);
    return {
      peak: Math.pow(10, peakHoldArr[idx] / 20),
      rms: Math.sqrt(sumSq / buf.length),
    };
  }

  public getMasterMeter(): MasterMeterData {
    const busPeaks: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    const busRms: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0];
    const fxSendPeaks: [number, number, number, number] = [0, 0, 0, 0];
    const fxSendRms: [number, number, number, number] = [0, 0, 0, 0];

    for (let i = 0; i < 6; i++) {
      const m = this.measureMonoAnalyser(this.busAnalysers[i], this.busTimeBuffers[i], this.busPeaks, i);
      busPeaks[i] = m.peak;
      busRms[i] = m.rms;
    }
    for (let i = 0; i < 4; i++) {
      const m = this.measureMonoAnalyser(this.fxSendAnalysers[i], this.fxSendTimeBuffers[i], this.fxSendPeaks, i);
      fxSendPeaks[i] = m.peak;
      fxSendRms[i] = m.rms;
    }

    let soloPeakL = 0;
    let soloPeakR = 0;
    let soloRmsL = 0;
    let soloRmsR = 0;
    if (this.soloAnalyserL && this.soloAnalyserR) {
      this.soloAnalyserL.getFloatTimeDomainData(this.soloBufL);
      this.soloAnalyserR.getFloatTimeDomainData(this.soloBufR);
      let sPkL = 0;
      let sPkR = 0;
      let sSqL = 0;
      let sSqR = 0;
      for (let i = 0; i < this.soloBufL.length; i++) {
        const l = Math.abs(this.soloBufL[i]);
        const r = Math.abs(this.soloBufR[i]);
        if (l > sPkL) sPkL = l;
        if (r > sPkR) sPkR = r;
        sSqL += l * l;
        sSqR += r * r;
      }
      const sDbL = sPkL > 0.00001 ? 20 * Math.log10(sPkL) : -96;
      const sDbR = sPkR > 0.00001 ? 20 * Math.log10(sPkR) : -96;
      this.soloPeakHoldDbL = sDbL > this.soloPeakHoldDbL ? sDbL : Math.max(-96, this.soloPeakHoldDbL - 0.55);
      this.soloPeakHoldDbR = sDbR > this.soloPeakHoldDbR ? sDbR : Math.max(-96, this.soloPeakHoldDbR - 0.55);
      soloPeakL = Math.pow(10, this.soloPeakHoldDbL / 20);
      soloPeakR = Math.pow(10, this.soloPeakHoldDbR / 20);
      soloRmsL = Math.sqrt(sSqL / this.soloBufL.length);
      soloRmsR = Math.sqrt(sSqR / this.soloBufR.length);
    }

    if (!this.analyserL || !this.analyserR) {
      return {
        peakL: 0,
        peakR: 0,
        rmsL: 0,
        rmsR: 0,
        clipped: false,
        gainReductionDb: 0,
        busPeaks,
        busRms,
        fxSendPeaks,
        fxSendRms,
        soloPeakL,
        soloPeakR,
        soloRmsL,
        soloRmsR,
      };
    }
    this.analyserL.getFloatTimeDomainData(this.timeBufL);
    this.analyserR.getFloatTimeDomainData(this.timeBufR);

    let peakL = 0;
    let peakR = 0;
    let sqL = 0;
    let sqR = 0;
    for (let i = 0; i < this.timeBufL.length; i++) {
      const l = Math.abs(this.timeBufL[i]);
      const r = Math.abs(this.timeBufR[i]);
      if (l > peakL) peakL = l;
      if (r > peakR) peakR = r;
      sqL += l * l;
      sqR += r * r;
    }

    if (peakL > 0.99 || peakR > 0.99) this.masterClipped = true;
    const dbL = peakL > 0.00001 ? 20 * Math.log10(peakL) : -96;
    const dbR = peakR > 0.00001 ? 20 * Math.log10(peakR) : -96;

    this.masterPeakHoldDbL = dbL > this.masterPeakHoldDbL ? dbL : Math.max(-96, this.masterPeakHoldDbL - 0.55);
    this.masterPeakHoldDbR = dbR > this.masterPeakHoldDbR ? dbR : Math.max(-96, this.masterPeakHoldDbR - 0.55);

    const mState = this.currentState?.master;
    const useMasterKeyComp =
      Boolean(mState?.compEnabled) &&
      (mState?.compMode === 'Exp' ||
        Boolean(mState?.compScOn) ||
        (mState?.compScSrc !== undefined && mState.compScSrc !== 'Self'));

    let masterGrDb = 0;
    if (mState?.compEnabled && useMasterKeyComp && this.ctx && this.masterCompScAnalyser && this.masterCompKeyGain) {
      const nowMs = performance.now();
      const dt = 0.03;
      this.masterCompScAnalyser.getFloatTimeDomainData(this.masterCompScBuf);
      let scPeak = 0;
      let scSq = 0;
      for (let i = 0; i < this.masterCompScBuf.length; i++) {
        const a = Math.abs(this.masterCompScBuf[i]);
        if (a > scPeak) scPeak = a;
        scSq += a * a;
      }
      const scRms = Math.sqrt(scSq / this.masterCompScBuf.length);
      const level = (mState.compDetect ?? 'Peak') === 'RMS' ? scRms : scPeak;
      const scDb = level > 0.00001 ? 20 * Math.log10(level) : -96;
      let targetGr = evalCompEnvelopeGrDb(
        scDb,
        mState.compThresholdDb ?? -18,
        mState.compRatio ?? 3.0,
        mState.compKnee ?? 1,
        mState.compMode ?? 'Comp',
      );
      const holdMs = mState.compHoldMs ?? 10;
      if (targetGr < -0.1) {
        this.masterCompHoldUntilMs = nowMs + holdMs;
      } else if (nowMs <= this.masterCompHoldUntilMs && this.masterCompCurrentGrDb < -0.1) {
        targetGr = this.masterCompCurrentGrDb;
      }
      const attacking = targetGr < this.masterCompCurrentGrDb;
      const atkMs = mState.compAttackMs ?? 10;
      const relMs = mState.compReleaseMs ?? 151;
      const tcSec = attacking
        ? Math.max(0.001, ((mState.compDetect ?? 'Peak') === 'RMS' ? atkMs * 2.5 : atkMs) / 1000)
        : Math.max(0.02, relMs / 1000);
      const alpha = 1 - Math.exp(-dt / tcSec);
      this.masterCompCurrentGrDb += (targetGr - this.masterCompCurrentGrDb) * alpha;
      this.masterCompKeyGain.gain.setTargetAtTime(Math.pow(10, this.masterCompCurrentGrDb / 20), this.ctx.currentTime, tcSec);
      masterGrDb = Math.abs(this.masterCompCurrentGrDb) < 0.05 ? 0 : this.masterCompCurrentGrDb;
    } else {
      this.masterCompHoldUntilMs = 0;
      this.masterCompCurrentGrDb = 0;
      if (this.ctx && this.masterCompKeyGain) {
        this.masterCompKeyGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
      }
      masterGrDb = mState?.compEnabled ? (this.masterComp?.reduction ?? 0) : 0;
    }

    return {
      peakL: Math.pow(10, this.masterPeakHoldDbL / 20),
      peakR: Math.pow(10, this.masterPeakHoldDbR / 20),
      rmsL: Math.sqrt(sqL / this.timeBufL.length),
      rmsR: Math.sqrt(sqR / this.timeBufR.length),
      clipped: this.masterClipped,
      gainReductionDb: masterGrDb,
      busPeaks,
      busRms,
      fxSendPeaks,
      fxSendRms,
      soloPeakL,
      soloPeakR,
      soloRmsL,
      soloRmsR,
    };
  }

  public getFftData(channelId?: string, postEq = true): Uint8Array | null {
    if (channelId) {
      const nodes = this.channelNodes.get(channelId);
      if (nodes) {
        const analyser = postEq ? nodes.analyserPost : nodes.analyserPre;
        if (this.channelFftBuffer.length !== analyser.frequencyBinCount) {
          this.channelFftBuffer = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
        }
        analyser.getByteFrequencyData(this.channelFftBuffer);
        return this.channelFftBuffer;
      }
    }
    if (!this.masterFftAnalyser) return null;
    if (this.fftBuffer.length !== this.masterFftAnalyser.frequencyBinCount) {
      this.fftBuffer = new Uint8Array(new ArrayBuffer(this.masterFftAnalyser.frequencyBinCount));
    }
    this.masterFftAnalyser.getByteFrequencyData(this.fftBuffer);
    return this.fftBuffer;
  }

  public dispose(): void {
    this.stop();
    this.recording = false;
    if (this.recorderNode) {
      this.recorderNode.disconnect();
      this.recorderNode.onaudioprocess = null;
      this.recorderNode = null;
    }
    if (this.recorderSink) {
      this.recorderSink.disconnect();
      this.recorderSink = null;
    }
    this.channelNodes.forEach((_, id) => this.disableMicForChannel(id));
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.channelNodes.clear();
  }

  private schedulerTick(): void {
    if (!this.ctx || !this.currentState) return;
    const lookahead = 0.12;
    const secondsPerBeat = 60 / Math.max(50, Math.min(200, this.currentState.bpm));
    const stepDuration = secondsPerBeat * 0.25;

    while (this.nextStepTime < this.ctx.currentTime + lookahead) {
      this.triggerStep(this.currentStep, this.nextStepTime, stepDuration);
      this.nextStepTime += stepDuration;
      this.currentStep = (this.currentStep + 1) % 64;
    }
  }

  private triggerStep(step: number, time: number, stepDur: number): void {
    if (!this.currentState) return;
    const stepInBar = step % 16;
    const barIndex = Math.floor(step / 16) % CHORD_VOICINGS.length;

    for (const ch of this.currentState.channels) {
      if (ch.stripKind !== 'input' || ch.sourceType !== 'synth' || !ch.instrument) continue;
      const nodes = this.channelNodes.get(ch.id);
      if (!nodes) continue;
      this.playInstrument(ch.instrument, nodes.input, step, stepInBar, barIndex, time, stepDur);
    }
  }

  private playInstrument(
    instrument: SynthInstrument,
    dest: AudioNode,
    step: number,
    stepInBar: number,
    barIndex: number,
    time: number,
    stepDur: number,
  ): void {
    const ctx = this.ctx!;
    switch (instrument) {
      case 'kick':
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12 || (barIndex === 3 && stepInBar === 14)) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(145, time);
          osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
          gain.gain.setValueAtTime(0.85, time);
          gain.gain.exponentialRampToValueAtTime(0.001, time + 0.34);
          osc.connect(gain);
          gain.connect(dest);
          osc.start(time);
          osc.stop(time + 0.36);
        }
        break;
      case 'snare':
        if (stepInBar === 4 || stepInBar === 12) {
          const noise = ctx.createBufferSource();
          noise.buffer = this.noiseBuffer;
          const filter = ctx.createBiquadFilter();
          filter.type = 'bandpass';
          filter.frequency.setValueAtTime(1900, time);
          filter.Q.value = 0.8;
          const nGain = ctx.createGain();
          nGain.gain.setValueAtTime(0.45, time);
          nGain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
          noise.connect(filter);
          filter.connect(nGain);
          nGain.connect(dest);
          noise.start(time);
          noise.stop(time + 0.19);
          const body = ctx.createOscillator();
          const bGain = ctx.createGain();
          body.type = 'triangle';
          body.frequency.setValueAtTime(210, time);
          body.frequency.exponentialRampToValueAtTime(115, time + 0.08);
          bGain.gain.setValueAtTime(0.4, time);
          bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
          body.connect(bGain);
          bGain.connect(dest);
          body.start(time);
          body.stop(time + 0.12);
        }
        break;
      case 'hihat':
        if (stepInBar % 2 === 0 || stepInBar === 15) {
          const noise = ctx.createBufferSource();
          noise.buffer = this.noiseBuffer;
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.setValueAtTime(7200, time);
          const gain = ctx.createGain();
          gain.gain.setValueAtTime(stepInBar % 4 === 2 ? 0.24 : 0.13, time);
          gain.gain.exponentialRampToValueAtTime(0.001, time + (stepInBar === 10 ? 0.18 : 0.048));
          noise.connect(hp);
          hp.connect(gain);
          gain.connect(dest);
          noise.start(time);
          noise.stop(time + (stepInBar === 10 ? 0.2 : 0.055));
        }
        break;
      case 'bass': {
        const midi = BASS_NOTES[step];
        if (midi !== null) {
          const osc = ctx.createOscillator();
          const sub = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          sub.type = 'sine';
          const freq = MIDI_TO_HZ(midi);
          osc.frequency.setValueAtTime(freq, time);
          sub.frequency.setValueAtTime(freq, time);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(880, time);
          filter.frequency.exponentialRampToValueAtTime(210, time + stepDur * 1.9);
          filter.Q.value = 3.2;
          gain.gain.setValueAtTime(0.001, time);
          gain.gain.linearRampToValueAtTime(0.38, time + 0.008);
          gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 2.1);
          osc.connect(filter);
          sub.connect(filter);
          filter.connect(gain);
          gain.connect(dest);
          osc.start(time);
          sub.start(time);
          osc.stop(time + stepDur * 2.2);
          sub.stop(time + stepDur * 2.2);
        }
        break;
      }
      case 'keys':
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 11) {
          const chord = CHORD_VOICINGS[barIndex];
          const dur = stepInBar === 11 ? stepDur * 4.5 : stepDur * 3.8;
          chord.slice(0, 4).forEach((midi, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
            osc.frequency.setValueAtTime(MIDI_TO_HZ(midi), time);
            gain.gain.setValueAtTime(0.001, time);
            gain.gain.linearRampToValueAtTime(0.095, time + 0.014);
            gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
            osc.connect(gain);
            gain.connect(dest);
            osc.start(time);
            osc.stop(time + dur + 0.02);
          });
        }
        break;
      case 'guitar':
        if (stepInBar % 2 === 0) {
          const chord = CHORD_VOICINGS[barIndex];
          const noteIdx = GUITAR_ARP[(stepInBar / 2) % GUITAR_ARP.length];
          const midi = chord[noteIdx % chord.length] + 12;
          const osc = ctx.createOscillator();
          const filter = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(MIDI_TO_HZ(midi), time);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(3400, time);
          filter.frequency.exponentialRampToValueAtTime(900, time + stepDur * 1.4);
          gain.gain.setValueAtTime(0.001, time);
          gain.gain.linearRampToValueAtTime(0.11, time + 0.006);
          gain.gain.exponentialRampToValueAtTime(0.001, time + stepDur * 1.7);
          osc.connect(filter);
          filter.connect(gain);
          gain.connect(dest);
          osc.start(time);
          osc.stop(time + stepDur * 1.8);
        }
        break;
      case 'vocal': {
        const midi = VOCAL_LINE[step];
        if (midi !== null) {
          const osc = ctx.createOscillator();
          const formant = ctx.createBiquadFilter();
          const gain = ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(MIDI_TO_HZ(midi), time);
          formant.type = 'bandpass';
          formant.frequency.setValueAtTime(1150, time);
          formant.frequency.linearRampToValueAtTime(1450, time + stepDur * 1.4);
          formant.Q.value = 3.5;
          const dur = stepDur * 2.2;
          gain.gain.setValueAtTime(0.001, time);
          gain.gain.linearRampToValueAtTime(0.24, time + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
          osc.connect(formant);
          formant.connect(gain);
          gain.connect(dest);
          osc.start(time);
          osc.stop(time + dur + 0.02);
        }
        break;
      }
      case 'pad':
        if (stepInBar === 0) {
          const chord = CHORD_VOICINGS[barIndex];
          const dur = stepDur * 15.8;
          chord.slice(1, 4).forEach((midi) => {
            const osc = ctx.createOscillator();
            const lp = ctx.createBiquadFilter();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(MIDI_TO_HZ(midi), time);
            osc.detune.setValueAtTime((Math.random() - 0.5) * 10, time);
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(1400, time);
            gain.gain.setValueAtTime(0.001, time);
            gain.gain.linearRampToValueAtTime(0.055, time + dur * 0.25);
            gain.gain.linearRampToValueAtTime(0.04, time + dur * 0.7);
            gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
            osc.connect(lp);
            lp.connect(gain);
            gain.connect(dest);
            osc.start(time);
            osc.stop(time + dur + 0.05);
          });
        }
        break;
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 1.0;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private createReverbImpulse(
    ctx: AudioContext,
    decaySeconds: number,
    mode: 'hall' | 'gated' | 'reverse' = 'hall',
  ): AudioBuffer {
    const duration = Math.max(0.35, Math.min(4.8, decaySeconds));
    const length = Math.floor(ctx.sampleRate * duration);
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / length;
        let env: number;
        if (mode === 'gated') {
          env = t < 0.82 ? 0.72 : Math.max(0, (1 - t) / 0.18) * 0.72;
        } else if (mode === 'reverse') {
          env = Math.pow(t, 2.4) * (t > 0.96 ? (1 - t) / 0.04 : 1) * 0.7;
        } else {
          env = Math.pow(1 - t, 2.8) * 0.6;
        }
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }
}
