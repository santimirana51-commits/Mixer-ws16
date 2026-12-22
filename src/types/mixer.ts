export type ChannelSourceType = 'synth' | 'file' | 'mic';

export type SynthInstrument =
  | 'kick'
  | 'snare'
  | 'hihat'
  | 'bass'
  | 'keys'
  | 'guitar'
  | 'vocal'
  | 'pad';

export type XAirTab =
  | 'mixer'
  | 'channel'
  | 'input'
  | 'gate'
  | 'eq'
  | 'comp'
  | 'sends'
  | 'main'
  | 'fx'
  | 'meter';

export type SofTarget =
  | 'main'
  | 'bus1'
  | 'bus2'
  | 'bus3'
  | 'bus4'
  | 'bus5'
  | 'bus6'
  | 'fx1'
  | 'fx2'
  | 'fx3'
  | 'fx4';

export type EqBandMode = 'LCut' | 'LShv' | 'PEQ' | 'VEQ' | 'HShv' | 'HCut';
export type GateMode = 'Exp 2:1' | 'Exp 3:1' | 'Exp 4:1' | 'Gate' | 'Ducker';

export interface ChannelState {
  id: string;
  index: number;
  name: string;
  color: string;
  stripKind: 'input' | 'aux' | 'fx';
  instrument?: SynthInstrument;
  sourceType: ChannelSourceType;
  fileName?: string;
  analogInput?: string;
  usbReturn?: string;
  /** Input trim gain in dB (-12 to +60) */
  gainDb: number;
  /** USB Trim in dB (-18 to +18) */
  usbTrimDb: number;
  phantom48v: boolean;
  phaseInvert: boolean;
  linkedToNext: boolean;
  insertSlot?: string;
  /** Low-cut / HPF */
  hpfEnabled: boolean;
  hpfFreq: number;
  /** Noise Gate */
  gateEnabled: boolean;
  gateMode: GateMode;
  gateThresholdDb: number;
  gateRangeDb: number;
  gateAttackMs: number;
  gateHoldMs: number;
  gateReleaseMs: number;
  gateScOn?: boolean;
  gateScFreq?: number;
  gateScSrc?: string;
  /** 4-band Parametric EQ */
  eqBypass: boolean;
  eqLowMode: EqBandMode;
  eqLowDb: number;
  eqLowFreq: number;
  eqLowQ: number;
  eqLowMidMode: EqBandMode;
  eqLowMidDb: number;
  eqLowMidFreq: number;
  eqLowMidQ: number;
  eqHighMidMode: EqBandMode;
  eqHighMidDb: number;
  eqHighMidFreq: number;
  eqHighMidQ: number;
  eqHighMode: EqBandMode;
  eqHighDb: number;
  eqHighFreq: number;
  eqHighQ: number;
  /** Dynamics Compressor */
  compEnabled: boolean;
  compMode: 'Comp' | 'Exp';
  compKnee: number;
  compThresholdDb: number;
  compRatio: number;
  compMix: number; // 0..100
  compGainDb: number;
  compAttackMs: number;
  compHoldMs: number;
  compReleaseMs: number;
  compEnvScale?: 'Lin' | 'Log';
  compDetect?: 'Peak' | 'RMS';
  compAutoTime?: boolean;
  compScOn?: boolean;
  compScFreq?: number;
  compScType?: number;
  compScSrc?: string;
  /** Aux Bus Sends (0..1) */
  busSends: [number, number, number, number, number, number];
  /** FX Sends (0..1) */
  fxSends: [number, number, number, number];
  /** Main LR assignment & Panorama */
  mainAssign: boolean;
  pan: number; // -1..+1
  /** Groups */
  dcaGroups: number[]; // 1..4
  muteGroups: number[]; // 1..4
  autoMix: 'none' | 'X' | 'Y';
  autoMixWeightDb: number;
  /** Fader level in dB (-60 = -oo, max +10) */
  faderDb: number;
  mute: boolean;
  solo: boolean;
}

export type SendTapPoint = 'Input' | 'Pre EQ' | 'Post EQ' | 'Pre Fader' | 'Post Fader' | 'Sub Group';

export interface LexiconReverbParams {
  preDelayMs: number;
  decaySec: number;
  sizeM: number;
  dampKhz: number;
  diffPct: number;
  levelDb: number;
  loCutHz: number;
  hiCutKhz: number;
  bassMult: number;
  spreadPct: number;
  shapePct: number;
  attackPct: number;
  spinPct: number;
  modPct: number;
  modSpeedHz: number;
  tailGainPct: number;
  echoLMs: number;
  echoRMs: number;
  fbLPct: number;
  fbRPct: number;
}

export interface MasterState {
  faderDb: number;
  mute: boolean;
  solo: boolean;
  limiterEnabled: boolean;
  busLevels: [number, number, number, number, number, number];
  busTaps: [SendTapPoint, SendTapPoint, SendTapPoint, SendTapPoint, SendTapPoint, SendTapPoint];
  fxTaps: [SendTapPoint, SendTapPoint, SendTapPoint, SendTapPoint];
  fxBypass: [boolean, boolean, boolean, boolean];
  geqEnabled: boolean;
  geqBands: number[]; // 31 ISO bands (-15 to +15 dB)
  reverbDecay: number; // FX1 Hall Reverb
  reverbMix: number;
  delayTimeMs: number; // FX2 Stereo Delay
  delayFeedback: number;
  chorusRate: number; // FX3 Stereo Chorus
  chorusDepth: number;
  roomSize: number; // FX4 Plate / Room
  roomDamp: number;
  /** Selected FX engine IDs catalog per slot */
  fxTypes?: [string, string, string, string];
  /** Per-slot FX parameters (p1, p2, mix) */
  fxParams?: [
    { p1: number; p2: number; mix: number },
    { p1: number; p2: number; mix: number },
    { p1: number; p2: number; mix: number },
    { p1: number; p2: number; mix: number },
  ];
  /** Per-slot detailed Lexicon reverb parameters (Hall/Ambience/Plate/Room/Chamber/Concert) */
  fxReverbParams?: [
    LexiconReverbParams,
    LexiconReverbParams,
    LexiconReverbParams,
    LexiconReverbParams,
  ];
  /** Master LR Stereo Balance (-1..+1) & Insert */
  pan?: number;
  insertSlot?: string;
  /** Master LR 4-Band Parametric EQ */
  eqBypass?: boolean;
  eqLowMode?: EqBandMode;
  eqLowDb?: number;
  eqLowFreq?: number;
  eqLowQ?: number;
  eqLowMidMode?: EqBandMode;
  eqLowMidDb?: number;
  eqLowMidFreq?: number;
  eqLowMidQ?: number;
  eqHighMidMode?: EqBandMode;
  eqHighMidDb?: number;
  eqHighMidFreq?: number;
  eqHighMidQ?: number;
  eqHighMode?: EqBandMode;
  eqHighDb?: number;
  eqHighFreq?: number;
  eqHighQ?: number;
  /** Master LR Dynamics Compressor */
  compEnabled?: boolean;
  compMode?: 'Comp' | 'Exp';
  compKnee?: number;
  compThresholdDb?: number;
  compRatio?: number;
  compMix?: number;
  compGainDb?: number;
  compAttackMs?: number;
  compHoldMs?: number;
  compReleaseMs?: number;
  compEnvScale?: 'Lin' | 'Log';
  compDetect?: 'Peak' | 'RMS';
  compAutoTime?: boolean;
  compScOn?: boolean;
  compScFreq?: number;
  compScType?: number;
  compScSrc?: string;
}

export interface GuiPreferences {
  disableMouseWheel: boolean;
  confirmPopups: boolean;
  showBusNames: boolean;
  soloExclusive: boolean;
  invertMuteButtons: boolean;
  rtaOverlayOnEq: boolean;
  rtaPostEq: boolean;
  rtaSpecMode: boolean;
  rtaMode: 'bar' | 'spec' | 'fall';
  rtaResolution: '31' | '61' | '100';
  rtaDecay: 'fast' | 'med' | 'slow';
  rtaPeakHold: boolean;
  rtaGainDb: number;
  rtaColorMode: 'thermal' | 'classic';
  rtaEqFill: boolean;
  rtaSource: 'selected' | 'master';
  scaleFactor: number;
}

export interface MixerState {
  bpm: number;
  channels: ChannelState[];
  master: MasterState;
  muteGroupsActive: [boolean, boolean, boolean, boolean];
  dcaActive: [boolean, boolean, boolean, boolean];
  autoMixX: boolean;
  autoMixY: boolean;
}

export interface MixerScene {
  id: string;
  name: string;
  builtIn?: boolean;
  state: MixerState;
}

export interface ChannelMeterData {
  peak: number;
  rms: number;
  prePeak: number;
  preRms: number;
  clipped: boolean;
  gainReductionDb: number;
  gateGrDb: number;
  autoMixGrDb: number;
}

export interface MasterMeterData {
  peakL: number;
  peakR: number;
  rmsL: number;
  rmsR: number;
  clipped: boolean;
  gainReductionDb?: number;
  busPeaks: [number, number, number, number, number, number];
  busRms: [number, number, number, number, number, number];
  fxSendPeaks: [number, number, number, number];
  fxSendRms: [number, number, number, number];
  soloPeakL: number;
  soloPeakR: number;
  soloRmsL: number;
  soloRmsR: number;
}

export const GEQ_FREQS: number[] = [
  20, 25, 31.5, 40, 50, 63, 80, 100, 125, 160,
  200, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600,
  2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000, 12500, 16000, 20000,
];

export const SCRIBBLE_COLORS = [
  '#222427',
  '#D92626',
  '#52D638',
  '#E5D229',
  '#2B8CE8',
  '#E034A0',
  '#24E0E8',
  '#F5A623',
];
