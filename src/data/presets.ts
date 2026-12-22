import type { ChannelState, GuiPreferences, MixerScene, MixerState } from '../types/mixer';
import { DEFAULT_FX_PARAMS, DEFAULT_FX_TYPES } from './effects';

export const FADER_MIN_DB = -60;
export const FADER_MAX_DB = 10;

export function dbToGain(db: number): number {
  if (db <= FADER_MIN_DB) return 0;
  return Math.pow(10, db / 20);
}

export function formatDb(db: number): string {
  if (db <= FADER_MIN_DB) return '-oo';
  if (Math.abs(db) < 0.05) return '0.0';
  return `${db > 0 ? '+' : ''}${db.toFixed(1)}`;
}

export function formatPan(pan: number): string {
  const val = Math.round(pan * 100);
  if (val === 0) return '+0';
  return val > 0 ? `R${val}` : `L${Math.abs(val)}`;
}

export function formatFreq(hz: number): string {
  if (hz >= 10000) {
    return `${(hz / 1000).toFixed(2).replace('.', 'k')}`;
  }
  if (hz >= 1000) {
    return `${(hz / 1000).toFixed(2).replace('.', 'k')}`;
  }
  return `${hz.toFixed(1)}`;
}

export function formatFreqShort(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(hz >= 10000 ? 0 : 1)}k`;
  return `${Math.round(hz)}`;
}

/**
 * Logarithmic hardware fader taper mapping (0..1 <-> -60..+10 dB).
 * Places 0 dB at 0.75 of fader travel, matching X-AIR Edit screenshots.
 */
export function positionToDb(pos: number): number {
  const p = Math.max(0, Math.min(1, pos));
  if (p <= 0.001) return FADER_MIN_DB;
  if (p >= 0.75) return ((p - 0.75) / 0.25) * 10;
  if (p >= 0.5) return -10 + ((p - 0.5) / 0.25) * 10;
  if (p >= 0.25) return -25 + ((p - 0.25) / 0.25) * 15;
  return -60 + (p / 0.25) * 35;
}

export function dbToPosition(db: number): number {
  const d = Math.max(FADER_MIN_DB, Math.min(FADER_MAX_DB, db));
  if (d <= FADER_MIN_DB) return 0;
  if (d >= 0) return 0.75 + (d / 10) * 0.25;
  if (d >= -10) return 0.5 + ((d + 10) / 10) * 0.25;
  if (d >= -25) return 0.25 + ((d + 25) / 15) * 0.25;
  return ((d + 60) / 35) * 0.25;
}

export const DEFAULT_GUI_PREFS: GuiPreferences = {
  disableMouseWheel: false,
  confirmPopups: true,
  showBusNames: true,
  soloExclusive: false,
  invertMuteButtons: false,
  rtaOverlayOnEq: true,
  rtaPostEq: true,
  rtaSpecMode: false,
  rtaMode: 'bar',
  rtaResolution: '100',
  rtaDecay: 'med',
  rtaPeakHold: true,
  rtaGainDb: 0,
  rtaColorMode: 'thermal',
  rtaEqFill: true,
  rtaSource: 'selected',
  scaleFactor: 1.0,
};

function baseChannel(partial: Partial<ChannelState> & Pick<ChannelState, 'id' | 'index' | 'name'>): ChannelState {
  return {
    color: '#222427',
    stripKind: 'input',
    sourceType: 'synth',
    analogInput: `INP ${String(partial.index).padStart(2, '0')}`,
    usbReturn: `USB ${String(partial.index).padStart(2, '0')}`,
    gainDb: 0,
    usbTrimDb: 0,
    phantom48v: false,
    phaseInvert: false,
    linkedToNext: false,
    insertSlot: 'Off',
    hpfEnabled: false,
    hpfFreq: 20,
    gateEnabled: false,
    gateMode: 'Gate',
    gateThresholdDb: -60,
    gateRangeDb: 60,
    gateAttackMs: 1,
    gateHoldMs: 502,
    gateReleaseMs: 983,
    gateScOn: false,
    gateScFreq: 990,
    gateScSrc: 'Self',
    eqBypass: false,
    eqLowMode: 'PEQ',
    eqLowDb: 0,
    eqLowFreq: 124.7,
    eqLowQ: 2.0,
    eqLowMidMode: 'PEQ',
    eqLowMidDb: 0,
    eqLowMidFreq: 496.6,
    eqLowMidQ: 2.0,
    eqHighMidMode: 'PEQ',
    eqHighMidDb: 0,
    eqHighMidFreq: 1970,
    eqHighMidQ: 2.0,
    eqHighMode: 'HShv',
    eqHighDb: 0,
    eqHighFreq: 10020,
    eqHighQ: 2.0,
    compEnabled: false,
    compMode: 'Comp',
    compKnee: 1,
    compThresholdDb: -18,
    compRatio: 3.0,
    compMix: 100,
    compGainDb: 0,
    compAttackMs: 10,
    compHoldMs: 10,
    compReleaseMs: 151,
    compEnvScale: 'Log',
    compDetect: 'Peak',
    compAutoTime: false,
    compScOn: false,
    compScFreq: 990,
    compScType: 5,
    compScSrc: 'Self',
    busSends: [0, 0, 0, 0, 0, 0],
    fxSends: [0, 0, 0, 0],
    mainAssign: true,
    pan: 0,
    dcaGroups: [],
    muteGroups: [],
    autoMix: 'none',
    autoMixWeightDb: 0,
    faderDb: -4.0,
    mute: false,
    solo: false,
    ...partial,
  };
}

export function createDefaultChannels(): ChannelState[] {
  return [
    baseChannel({
      id: 'ch-1',
      index: 1,
      name: 'Kick',
      instrument: 'kick',
      gainDb: 0,
      eqLowDb: 2.5,
      eqLowFreq: 82,
      eqLowMidDb: -2.0,
      eqLowMidFreq: 380,
      eqHighMidDb: 1.5,
      eqHighMidFreq: 2400,
      eqHighDb: 1.0,
      compEnabled: true,
      compThresholdDb: -16,
      compRatio: 4,
      fxSends: [0.05, 0, 0, 0.08],
      busSends: [0.4, 0.1, 0, 0, 0, 0],
      muteGroups: [1],
      dcaGroups: [1],
      faderDb: -1.5,
    }),
    baseChannel({
      id: 'ch-2',
      index: 2,
      name: 'Snare',
      instrument: 'snare',
      hpfEnabled: true,
      hpfFreq: 90,
      eqLowDb: -1.0,
      eqLowMidDb: 2.0,
      eqLowMidFreq: 240,
      eqHighMidDb: 1.5,
      eqHighMidFreq: 2200,
      eqHighDb: 2.5,
      compEnabled: true,
      compThresholdDb: -18,
      compRatio: 4,
      fxSends: [0.28, 0.08, 0, 0.2],
      busSends: [0.45, 0.25, 0, 0, 0, 0],
      pan: 0.05,
      muteGroups: [1],
      dcaGroups: [1],
      faderDb: -3.5,
    }),
    baseChannel({
      id: 'ch-3',
      index: 3,
      name: 'Hi-Hat',
      instrument: 'hihat',
      phantom48v: true,
      hpfEnabled: true,
      hpfFreq: 220,
      eqLowDb: -4.0,
      eqHighDb: 3.0,
      fxSends: [0.14, 0.12, 0.08, 0.1],
      busSends: [0.2, 0.1, 0, 0, 0, 0],
      pan: 0.28,
      muteGroups: [1],
      dcaGroups: [1],
      faderDb: -8.5,
    }),
    baseChannel({
      id: 'ch-4',
      index: 4,
      name: 'Bass',
      instrument: 'bass',
      eqLowDb: 2.0,
      eqLowFreq: 95,
      eqLowMidDb: 1.5,
      eqLowMidFreq: 520,
      eqHighDb: -2.0,
      compEnabled: true,
      compThresholdDb: -15,
      compRatio: 5,
      busSends: [0.55, 0.2, 0, 0, 0, 0],
      pan: -0.04,
      muteGroups: [2],
      dcaGroups: [2],
      faderDb: -2.5,
    }),
    baseChannel({
      id: 'ch-5',
      index: 5,
      name: 'Keys',
      instrument: 'keys',
      hpfEnabled: true,
      hpfFreq: 110,
      eqLowDb: -1.5,
      eqHighMidDb: 1.0,
      eqHighDb: 1.5,
      fxSends: [0.34, 0.18, 0.25, 0.2],
      busSends: [0.45, 0.4, 0.15, 0, 0, 0],
      pan: -0.32,
      muteGroups: [2],
      dcaGroups: [2],
      faderDb: -5.5,
    }),
    baseChannel({
      id: 'ch-6',
      index: 6,
      name: 'Gitar',
      instrument: 'guitar',
      hpfEnabled: true,
      hpfFreq: 120,
      eqLowDb: -2.0,
      eqHighMidDb: 2.0,
      eqHighDb: 1.0,
      compEnabled: true,
      compThresholdDb: -18,
      compRatio: 3,
      fxSends: [0.25, 0.32, 0.18, 0.12],
      busSends: [0.35, 0.6, 0.2, 0, 0, 0],
      pan: 0.38,
      muteGroups: [2],
      dcaGroups: [2],
      faderDb: -6.5,
    }),
    baseChannel({
      id: 'ch-7',
      index: 7,
      name: 'Vokal',
      instrument: 'vocal',
      phantom48v: true,
      hpfEnabled: true,
      hpfFreq: 100,
      eqLowDb: -2.5,
      eqHighMidDb: 2.5,
      eqHighMidFreq: 2800,
      eqHighDb: 2.0,
      compEnabled: true,
      compThresholdDb: -19,
      compRatio: 4,
      fxSends: [0.38, 0.24, 0.12, 0.22],
      busSends: [0.7, 0.75, 0.3, 0, 0, 0],
      muteGroups: [3],
      dcaGroups: [3],
      autoMix: 'X',
      faderDb: -4.0,
    }),
    baseChannel({
      id: 'ch-8',
      index: 8,
      name: 'Pad / Syn',
      instrument: 'pad',
      hpfEnabled: true,
      hpfFreq: 140,
      eqLowDb: -3.0,
      eqHighDb: 2.0,
      fxSends: [0.52, 0.35, 0.3, 0.38],
      busSends: [0.2, 0.3, 0.25, 0, 0, 0],
      pan: -0.15,
      muteGroups: [4],
      dcaGroups: [4],
      faderDb: -9.5,
    }),
    // Channels 09..16 (ready for live Mic, WAV/MP3 stems, or external routing)
    ...Array.from({ length: 8 }).map((_, i) => {
      const idx = 9 + i;
      const defaultNames = ['Tom 1', 'Tom 2', 'OH L', 'OH R', 'Gtr 2', 'Perc', 'Backing', 'DJ/USB'];
      return baseChannel({
        id: `ch-${idx}`,
        index: idx,
        name: defaultNames[i],
        sourceType: 'file',
        faderDb: -60,
        pan: idx === 11 ? -0.6 : idx === 12 ? 0.6 : 0,
      });
    }),
    // Iconic X-AIR Red Aux Return Strip
    baseChannel({
      id: 'ch-aux',
      index: 17,
      name: 'Aux',
      stripKind: 'aux',
      color: '#D92626',
      sourceType: 'file',
      faderDb: -60,
    }),
    // Iconic X-AIR Lime-Green FX 1..4 Return Strips
    baseChannel({
      id: 'fx-1',
      index: 18,
      name: 'FX 1',
      stripKind: 'fx',
      color: '#52D638',
      faderDb: 0.0,
    }),
    baseChannel({
      id: 'fx-2',
      index: 19,
      name: 'FX 2',
      stripKind: 'fx',
      color: '#52D638',
      faderDb: 0.0,
    }),
    baseChannel({
      id: 'fx-3',
      index: 20,
      name: 'FX 3',
      stripKind: 'fx',
      color: '#52D638',
      faderDb: -6.0,
    }),
    baseChannel({
      id: 'fx-4',
      index: 21,
      name: 'FX 4',
      stripKind: 'fx',
      color: '#52D638',
      faderDb: -6.0,
    }),
  ];
}

export function createDefaultMixerState(): MixerState {
  return {
    bpm: 118,
    channels: createDefaultChannels(),
    master: {
      faderDb: -1.0,
      mute: false,
      solo: false,
      limiterEnabled: true,
      busLevels: [0.8, 0.75, 0.65, 0.6, 0.5, 0.5],
      busTaps: ['Post EQ', 'Post EQ', 'Post EQ', 'Post EQ', 'Post EQ', 'Post EQ'],
      fxTaps: ['Post Fader', 'Post Fader', 'Post Fader', 'Post Fader'],
      fxBypass: [false, false, false, false],
      geqEnabled: false,
      geqBands: Array.from({ length: 31 }, () => 0),
      reverbDecay: 2.2,
      reverbMix: 0.6,
      delayTimeMs: 360,
      delayFeedback: 0.36,
      chorusRate: 1.4,
      chorusDepth: 0.4,
      roomSize: 1.1,
      roomDamp: 0.45,
      fxTypes: [...DEFAULT_FX_TYPES] as [string, string, string, string],
      fxParams: DEFAULT_FX_PARAMS.map((p) => ({ ...p })) as [
        { p1: number; p2: number; mix: number },
        { p1: number; p2: number; mix: number },
        { p1: number; p2: number; mix: number },
        { p1: number; p2: number; mix: number },
      ],
      pan: 0,
      insertSlot: 'Off',
      eqBypass: false,
      eqLowMode: 'PEQ',
      eqLowDb: 0,
      eqLowFreq: 124.7,
      eqLowQ: 2.0,
      eqLowMidMode: 'PEQ',
      eqLowMidDb: 0,
      eqLowMidFreq: 496.6,
      eqLowMidQ: 2.0,
      eqHighMidMode: 'PEQ',
      eqHighMidDb: 0,
      eqHighMidFreq: 1970,
      eqHighMidQ: 2.0,
      eqHighMode: 'HShv',
      eqHighDb: 0,
      eqHighFreq: 10020,
      eqHighQ: 2.0,
      compEnabled: false,
      compMode: 'Comp',
      compKnee: 1,
      compThresholdDb: -18,
      compRatio: 3.0,
      compMix: 100,
      compGainDb: 0,
      compAttackMs: 10,
      compHoldMs: 10,
      compReleaseMs: 151,
      compEnvScale: 'Log',
      compDetect: 'Peak',
      compAutoTime: false,
      compScOn: false,
      compScFreq: 990,
      compScType: 5,
      compScSrc: 'Self',
    },
    muteGroupsActive: [false, false, false, false],
    dcaActive: [false, false, false, false],
    autoMixX: false,
    autoMixY: false,
  };
}

export function cloneState(s: MixerState): MixerState {
  return JSON.parse(JSON.stringify(s)) as MixerState;
}

function makeFlatScene(): MixerState {
  const base = createDefaultMixerState();
  base.channels = base.channels.map((ch) =>
    ch.stripKind === 'input'
      ? {
          ...ch,
          gainDb: 0,
          hpfEnabled: false,
          gateEnabled: false,
          eqLowDb: 0,
          eqLowMidDb: 0,
          eqHighMidDb: 0,
          eqHighDb: 0,
          compEnabled: false,
          fxSends: [0.1, 0.05, 0, 0],
          pan: 0,
          faderDb: -4.0,
          mute: false,
          solo: false,
        }
      : ch,
  );
  return base;
}

function makeRockScene(): MixerState {
  const base = createDefaultMixerState();
  base.bpm = 126;
  const tweaks: Record<string, Partial<ChannelState>> = {
    kick: { eqLowDb: 4, eqLowMidDb: -3, eqHighMidDb: 2.5, eqHighDb: 3, faderDb: -0.5 },
    snare: { eqLowDb: 1, eqHighMidDb: 3, eqHighDb: 3.5, faderDb: -1.5, fxSends: [0.42, 0.1, 0, 0.3] },
    bass: { eqLowDb: 3.5, eqHighMidDb: 2.5, faderDb: -1.5 },
    guitar: { eqHighMidDb: 4, eqHighDb: 2.5, faderDb: -2.0, pan: 0.48 },
    vocal: { eqHighMidDb: 3.5, eqHighDb: 3, faderDb: -2.0 },
    pad: { mute: true },
  };
  base.channels = base.channels.map((ch) => (ch.instrument && tweaks[ch.instrument] ? { ...ch, ...tweaks[ch.instrument] } : ch));
  return base;
}

function makeClubScene(): MixerState {
  const base = createDefaultMixerState();
  base.bpm = 128;
  const tweaks: Record<string, Partial<ChannelState>> = {
    kick: { eqLowDb: 5.5, eqHighDb: 2.0, faderDb: 0.5 },
    hihat: { eqHighDb: 4.5, faderDb: -5.5 },
    bass: { eqLowDb: 4.5, faderDb: -1.0 },
    guitar: { mute: true },
    pad: { eqHighDb: 3, faderDb: -5.5, fxSends: [0.7, 0.48, 0.4, 0.5] },
  };
  base.channels = base.channels.map((ch) => (ch.instrument && tweaks[ch.instrument] ? { ...ch, ...tweaks[ch.instrument] } : ch));
  return base;
}

export const BUILT_IN_SCENES: MixerScene[] = [
  { id: 'scene-studio', name: 'Studio Balance', builtIn: true, state: createDefaultMixerState() },
  { id: 'scene-flat', name: 'Flat (Default)', builtIn: true, state: makeFlatScene() },
  { id: 'scene-rock', name: 'Rock Panggung', builtIn: true, state: makeRockScene() },
  { id: 'scene-club', name: 'Elektronik Klub', builtIn: true, state: makeClubScene() },
];
