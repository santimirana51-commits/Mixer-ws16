import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FolderOpen, Save } from 'lucide-react';
import { XAIR_ASSETS, XAIR_RACK_FACEPLATES } from '../data/assets';
import type { LexiconReverbParams } from '../types/mixer';

export type LexiconModeId =
  | 'hall-reverb'
  | 'ambience-reverb'
  | 'rich-plate-reverb'
  | 'room-reverb'
  | 'chamber-reverb'
  | 'concert-reverb';

export const LEXICON_MODE_IDS: readonly LexiconModeId[] = [
  'hall-reverb',
  'ambience-reverb',
  'rich-plate-reverb',
  'room-reverb',
  'chamber-reverb',
  'concert-reverb',
] as const;

export function isLexiconReverbId(id: string): id is LexiconModeId {
  return (LEXICON_MODE_IDS as readonly string[]).includes(id);
}

export function createDefaultLexiconParams(mode: LexiconModeId = 'hall-reverb'): LexiconReverbParams {
  switch (mode) {
    case 'ambience-reverb':
      return {
        preDelayMs: 12,
        decaySec: 0.7,
        sizeM: 12,
        dampKhz: 9.5,
        diffPct: 68,
        levelDb: 0,
        loCutHz: 180,
        hiCutKhz: 14.0,
        bassMult: 1.0,
        spreadPct: 45,
        shapePct: 30,
        attackPct: 20,
        spinPct: 35,
        modPct: 18,
        modSpeedHz: 1.1,
        tailGainPct: 42,
        echoLMs: 60,
        echoRMs: 90,
        fbLPct: 15,
        fbRPct: 15,
      };
    case 'rich-plate-reverb':
      return {
        preDelayMs: 24,
        decaySec: 2.6,
        sizeM: 28,
        dampKhz: 8.5,
        diffPct: 78,
        levelDb: 0,
        loCutHz: 160,
        hiCutKhz: 13.5,
        bassMult: 1.0,
        spreadPct: 42,
        shapePct: 32,
        attackPct: 28,
        spinPct: 50,
        modPct: 35,
        modSpeedHz: 1.4,
        tailGainPct: 55,
        echoLMs: 95,
        echoRMs: 140,
        fbLPct: 22,
        fbRPct: 20,
      };
    case 'room-reverb':
      return {
        preDelayMs: 14,
        decaySec: 0.9,
        sizeM: 16,
        dampKhz: 7.2,
        diffPct: 62,
        levelDb: 0,
        loCutHz: 140,
        hiCutKhz: 12.0,
        bassMult: 1.1,
        spreadPct: 38,
        shapePct: 18,
        attackPct: 22,
        spinPct: 28,
        modPct: 20,
        modSpeedHz: 1.0,
        tailGainPct: 48,
        echoLMs: 55,
        echoRMs: 80,
        fbLPct: 16,
        fbRPct: 14,
      };
    case 'chamber-reverb':
      return {
        preDelayMs: 18,
        decaySec: 1.5,
        sizeM: 22,
        dampKhz: 7.8,
        diffPct: 72,
        levelDb: 0,
        loCutHz: 130,
        hiCutKhz: 12.8,
        bassMult: 1.05,
        spreadPct: 68,
        shapePct: 24,
        attackPct: 26,
        spinPct: 46,
        modPct: 28,
        modSpeedHz: 1.2,
        tailGainPct: 52,
        echoLMs: 75,
        echoRMs: 112,
        fbLPct: 20,
        fbRPct: 18,
      };
    case 'concert-reverb':
      return {
        preDelayMs: 32,
        decaySec: 3.2,
        sizeM: 42,
        dampKhz: 6.8,
        diffPct: 84,
        levelDb: 0,
        loCutHz: 100,
        hiCutKhz: 11.5,
        bassMult: 1.25,
        spreadPct: 72,
        shapePct: 26,
        attackPct: 35,
        spinPct: 44,
        modPct: 30,
        modSpeedHz: 0.9,
        tailGainPct: 60,
        echoLMs: 120,
        echoRMs: 175,
        fbLPct: 25,
        fbRPct: 22,
      };
    case 'hall-reverb':
    default:
      return {
        preDelayMs: 26,
        decaySec: 2.2,
        sizeM: 34,
        dampKhz: 7.5,
        diffPct: 74,
        levelDb: 0,
        loCutHz: 140,
        hiCutKhz: 14.5,
        bassMult: 1.0,
        spreadPct: 52,
        shapePct: 16,
        attackPct: 24,
        spinPct: 38,
        modPct: 26,
        modSpeedHz: 1.1,
        tailGainPct: 54,
        echoLMs: 100,
        echoRMs: 150,
        fbLPct: 22,
        fbRPct: 20,
      };
  }
}

interface FaderDef {
  key: keyof LexiconReverbParams;
  label: string;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  format: (v: number) => string;
}

const FADER_SPECS: Record<keyof LexiconReverbParams, Omit<FaderDef, 'defaultVal'>> = {
  preDelayMs: { key: 'preDelayMs', label: 'PRE DELAY', min: 0, max: 200, step: 1, format: (v) => `${Math.round(v)} ms` },
  decaySec: { key: 'decaySec', label: 'DECAY', min: 0.2, max: 6.0, step: 0.1, format: (v) => `${v.toFixed(1)} s` },
  sizeM: { key: 'sizeM', label: 'SIZE', min: 4, max: 60, step: 1, format: (v) => `${Math.round(v)} m` },
  dampKhz: { key: 'dampKhz', label: 'DAMP', min: 1, max: 20, step: 0.1, format: (v) => `${v.toFixed(1)} kHz` },
  diffPct: { key: 'diffPct', label: 'DIFF', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  levelDb: { key: 'levelDb', label: 'LEVEL', min: -12, max: 12, step: 0.5, format: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB` },
  loCutHz: { key: 'loCutHz', label: 'LO CUT', min: 20, max: 600, step: 5, format: (v) => `${Math.round(v)} Hz` },
  hiCutKhz: { key: 'hiCutKhz', label: 'HI CUT', min: 1.5, max: 20, step: 0.1, format: (v) => `${v.toFixed(1)} kHz` },
  bassMult: { key: 'bassMult', label: 'BASSMULT', min: 0.25, max: 2.0, step: 0.05, format: (v) => `${v.toFixed(2)}x` },
  spreadPct: { key: 'spreadPct', label: 'SPREAD', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  shapePct: { key: 'shapePct', label: 'SHAPE', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  attackPct: { key: 'attackPct', label: 'ATTACK', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  spinPct: { key: 'spinPct', label: 'SPIN', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  modPct: { key: 'modPct', label: 'MOD', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  modSpeedHz: { key: 'modSpeedHz', label: 'MOD SPEED', min: 0.1, max: 5.0, step: 0.1, format: (v) => `${v.toFixed(1)} Hz` },
  tailGainPct: { key: 'tailGainPct', label: 'TAIL GAIN', min: 0, max: 100, step: 1, format: (v) => `${Math.round(v)}%` },
  echoLMs: { key: 'echoLMs', label: 'ECHO L', min: 10, max: 400, step: 5, format: (v) => `${Math.round(v)} ms` },
  echoRMs: { key: 'echoRMs', label: 'ECHO R', min: 10, max: 400, step: 5, format: (v) => `${Math.round(v)} ms` },
  fbLPct: { key: 'fbLPct', label: 'FB L', min: 0, max: 80, step: 1, format: (v) => `${Math.round(v)}%` },
  fbRPct: { key: 'fbRPct', label: 'FB R', min: 0, max: 80, step: 1, format: (v) => `${Math.round(v)}%` },
};

interface ModeConfig {
  id: LexiconModeId;
  buttonLabel: string;
  title: string;
  ledColor: string;
  defaultPage: number; // 0-indexed
  pages: (keyof LexiconReverbParams | null)[][];
}

const MODE_CONFIGS: ModeConfig[] = [
  {
    id: 'hall-reverb',
    buttonLabel: 'HALL',
    title: 'Hall Reverb',
    ledColor: '#FF2A2A',
    defaultPage: 1, // Opens directly on 2/2 matching reference
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'bassMult', 'spreadPct', 'shapePct', 'modSpeedHz'],
    ],
  },
  {
    id: 'ambience-reverb',
    buttonLabel: 'AMBIENCE',
    title: 'Ambience',
    ledColor: '#1FE4F2',
    defaultPage: 1, // Opens directly on 2/2 (4 faders) matching reference
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'modPct', 'tailGainPct', null, null],
    ],
  },
  {
    id: 'rich-plate-reverb',
    buttonLabel: 'PLATE',
    title: 'Rich Plate Reverb',
    ledColor: '#2EE82E',
    defaultPage: 1, // Opens directly on 2/3 matching reference
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'bassMult', 'spreadPct', 'attackPct', 'spinPct'],
      ['echoLMs', 'echoRMs', 'fbLPct', 'fbRPct', 'modPct', 'modSpeedHz'],
    ],
  },
  {
    id: 'room-reverb',
    buttonLabel: 'ROOM',
    title: 'Room Reverb',
    ledColor: '#FFA51F',
    defaultPage: 1, // Opens directly on 2/3 matching reference
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'bassMult', 'spreadPct', 'shapePct', 'spinPct'],
      ['echoLMs', 'echoRMs', 'fbLPct', 'fbRPct', 'modPct', 'modSpeedHz'],
    ],
  },
  {
    id: 'chamber-reverb',
    buttonLabel: 'CHAMBER',
    title: 'Chamber Reverb',
    ledColor: '#FFE121',
    defaultPage: 1, // Opens directly on 2/3 matching reference
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'bassMult', 'spreadPct', 'shapePct', 'spinPct'],
      ['echoLMs', 'echoRMs', 'fbLPct', 'fbRPct', 'modPct', 'modSpeedHz'],
    ],
  },
  {
    id: 'concert-reverb',
    buttonLabel: 'CONCERT',
    title: 'Concert Reverb',
    ledColor: '#60A5FA',
    defaultPage: 1,
    pages: [
      ['preDelayMs', 'decaySec', 'sizeM', 'dampKhz', 'diffPct', 'levelDb'],
      ['loCutHz', 'hiCutKhz', 'bassMult', 'spreadPct', 'shapePct', 'modSpeedHz'],
    ],
  },
];

const MODE_BY_ID = new Map<LexiconModeId, ModeConfig>(MODE_CONFIGS.map((m) => [m.id, m]));

const DB_MARKS: { db: number; label?: string }[] = [
  { db: 0 },
  { db: -5, label: '-5' },
  { db: -10, label: '-10' },
  { db: -15 },
  { db: -20, label: '-20' },
  { db: -25 },
  { db: -30, label: '-30' },
  { db: -35 },
  { db: -40, label: '-40' },
  { db: -45 },
  { db: -50, label: '-50' },
  { db: -55 },
];

const SAVED_PRESET_KEY_PREFIX = 'konsol_xair_lexicon_preset_';

function ampToPct(amp: number): number {
  if (amp <= 0.0005) return 0;
  const db = 20 * Math.log10(amp);
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
}

// Exact X-centers (%) measured directly from Fx_ContentArea_StereoGeq_7683b79e.png (753x209)
const SLOT_CENTERS_PCT = [6.0, 23.8, 41.2, 58.4, 75.7, 94.0];

interface FaceplateFaderProps {
  centerPct: number;
  value: number;
  min: number;
  max: number;
  step: number;
  defaultVal: number;
  label: string;
  onActiveChange: (active: boolean) => void;
  onChange: (next: number) => void;
}

const FaceplateFader: React.FC<FaceplateFaderProps> = ({
  centerPct,
  value,
  min,
  max,
  step,
  defaultVal,
  label,
  onActiveChange,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = max > min ? (clamped - min) / (max - min) : 0;

  const commitFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / Math.max(1, rect.height)));
    const raw = min + ratio * (max - min);
    const snapped = Math.round(raw / step) * step;
    const finalVal = Math.max(min, Math.min(max, Number(snapped.toFixed(2))));
    onChange(finalVal);
  };

  return (
    <div
      style={{ left: `${centerPct}%` }}
      className="absolute top-[32.5%] bottom-[19.5%] -translate-x-1/2 w-[8.5%] flex items-center justify-center touch-none select-none cursor-ns-resize z-10"
      title={`${label} (seret naik/turun, klik ganda reset)`}
      onMouseEnter={() => onActiveChange(true)}
      onMouseLeave={() => {
        if (!draggingRef.current) onActiveChange(false);
      }}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        draggingRef.current = true;
        onActiveChange(true);
        commitFromClientY(e.clientY);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        commitFromClientY(e.clientY);
      }}
      onPointerUp={(e) => {
        if (draggingRef.current) {
          draggingRef.current = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
          onActiveChange(false);
        }
      }}
      onPointerCancel={() => {
        draggingRef.current = false;
        onActiveChange(false);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onChange(defaultVal);
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.deltaY < 0 ? 1 : -1;
        const delta = step * (e.shiftKey ? 5 : 1) * dir;
        const next = Math.max(min, Math.min(max, Number((clamped + delta).toFixed(2))));
        onChange(next);
      }}
    >
      {/* Recessed black fader track directly inside the measured cream slot */}
      <div
        ref={trackRef}
        className="relative h-full w-[5px] bg-[#0B0C0E] rounded-full shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
      >
        {/* Authentic cream beveled 3D fader cap sprite */}
        <img
          src={XAIR_ASSETS.hallFaderCap}
          alt=""
          draggable={false}
          style={{
            bottom: `${norm * 100}%`,
          }}
          className="absolute left-1/2 -translate-x-1/2 translate-y-1/2 w-[47px] h-[19px] max-w-none object-fill pointer-events-none drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]"
        />
      </div>
    </div>
  );
};

interface LexiconReverbEditorProps {
  slotIdx: number;
  modeId: LexiconModeId;
  params: LexiconReverbParams;
  bypassed: boolean;
  sendPeak: number;
  sendRms: number;
  onChangeMode: (nextMode: LexiconModeId) => void;
  onChangeParam: (key: keyof LexiconReverbParams, value: number) => void;
  onReplaceParams: (next: LexiconReverbParams) => void;
  onToggleBypass: () => void;
  onClose: () => void;
}

export const LexiconReverbEditor: React.FC<LexiconReverbEditorProps> = ({
  slotIdx,
  modeId,
  params,
  bypassed,
  sendPeak,
  sendRms,
  onChangeMode,
  onChangeParam,
  onReplaceParams,
  onToggleBypass,
  onClose,
}) => {
  const modeCfg = MODE_BY_ID.get(modeId) ?? MODE_CONFIGS[0];
  const [pageIdx, setPageIdx] = useState<number>(modeCfg.defaultPage);
  const [activeFaderIdx, setActiveFaderIdx] = useState<number | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const defaults = createDefaultLexiconParams(modeId);

  const safePageIdx = Math.min(pageIdx, modeCfg.pages.length - 1);
  const pageSlots = modeCfg.pages[safePageIdx] ?? modeCfg.pages[0];

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 1300);
  };

  const handleSwitchMode = (nextId: LexiconModeId) => {
    const nextCfg = MODE_BY_ID.get(nextId) ?? MODE_CONFIGS[0];
    setPageIdx(nextCfg.defaultPage);
    setActiveFaderIdx(null);
    onChangeMode(nextId);
  };

  const handleSave = () => {
    try {
      localStorage.setItem(`${SAVED_PRESET_KEY_PREFIX}${modeId}`, JSON.stringify(params));
      showToast('Preset disimpan');
    } catch {
      showToast('Gagal simpan');
    }
  };

  const handleLoad = () => {
    try {
      const raw = localStorage.getItem(`${SAVED_PRESET_KEY_PREFIX}${modeId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LexiconReverbParams>;
        onReplaceParams({ ...createDefaultLexiconParams(modeId), ...parsed });
        showToast('Preset dimuat');
        return;
      }
    } catch {
      // fall through to defaults
    }
    onReplaceParams(createDefaultLexiconParams(modeId));
    showToast('Default dimuat');
  };

  const handleCyclePage = () => {
    setActiveFaderIdx(null);
    setPageIdx((safePageIdx + 1) % modeCfg.pages.length);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rmsPct = bypassed ? 0 : ampToPct(sendRms);
  const peakPct = bypassed ? 0 : ampToPct(sendPeak);

  const modalContent = (
    <div
      className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/75 p-3 sm:p-5 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[920px] bg-[#1D1F22] border border-[#3B3F46] rounded-[3px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Authentic X AIR Edit FX floating window title bar */}
        <div className="h-[34px] px-3 bg-gradient-to-b from-[#2A2D32] to-[#1E2024] border-b border-[#0C0D0F] flex items-center justify-between">
          <div className="w-[74px] flex items-center">
            {toast && (
              <span className="text-[10px] font-mono text-[#24E0E8] whitespace-nowrap">
                {toast}
              </span>
            )}
          </div>
          <h3 className="text-[14px] font-bold tracking-wide text-[#D1D5DB]">
            FX {slotIdx + 1} - {modeCfg.title}
            {bypassed && <span className="ml-2 text-[10px] font-mono text-[#EF4444]">(BYPASS)</span>}
          </h3>
          <div className="w-[74px] flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onToggleBypass}
              title={bypassed ? 'Aktifkan efek' : 'Bypass efek'}
              className={`w-[20px] h-[20px] rounded-full border-2 flex items-center justify-center text-[13px] font-bold leading-none transition-colors ${
                bypassed
                  ? 'border-[#CA8A04] bg-[#422006] text-[#FACC15]'
                  : 'border-[#EAB308] text-[#FACC15] hover:bg-[#EAB308]/20'
              }`}
            >
              −
            </button>
            <button
              type="button"
              onClick={onToggleBypass}
              title="Status aktif efek"
              className={`w-[20px] h-[20px] rounded-full border-2 flex items-center justify-center text-[11px] font-bold leading-none transition-colors ${
                bypassed
                  ? 'border-[#3F6212] text-[#65A30D]'
                  : 'border-[#22C55E] bg-[#14532D] text-[#4ADE80]'
              }`}
            >
              →
            </button>
            <button
              type="button"
              onClick={onClose}
              title="Tutup editor"
              className="w-[20px] h-[20px] rounded-full border-2 border-[#EF4444] text-[#F87171] hover:bg-[#EF4444]/20 flex items-center justify-center text-[12px] font-bold leading-none"
            >
              ×
            </button>
          </div>
        </div>

        {/* Main body: Left dB meter | Center clean Lexicon faceplate | Right Save/Load/Page */}
        <div className="flex items-stretch gap-2 p-2.5 bg-[#2A2C30]">
          {/* Left vertical dB input meter */}
          <div className="flex items-stretch gap-1 w-[46px] shrink-0 py-1">
            <div className="relative w-[5px] bg-[#0B0C0E] border border-[#1E2024] overflow-hidden rounded-[1px]">
              <div
                className="absolute inset-x-0 bottom-0 transition-[height] duration-75"
                style={{
                  height: `${rmsPct}%`,
                  background:
                    'linear-gradient(0deg, #16A34A 0%, #22C55E 65%, #EAB308 86%, #EF4444 100%)',
                }}
              />
              {peakPct > 1.5 && (
                <div
                  className="absolute inset-x-0 h-[2px]"
                  style={{
                    bottom: `min(calc(100% - 2px), ${peakPct}%)`,
                    backgroundColor: peakPct > 90 ? '#EF4444' : '#86EFAC',
                  }}
                />
              )}
            </div>
            <div className="relative flex-1 flex flex-col justify-between pointer-events-none">
              {DB_MARKS.map((mark) => (
                <div key={mark.db} className="flex items-center justify-end w-full h-0">
                  {mark.label && (
                    <span className="mr-1 font-mono text-[8.5px] text-[#C8CCD4] leading-none tabular-nums">
                      {mark.label}
                    </span>
                  )}
                  <span
                    className={`h-px ${mark.label ? 'w-[12px] bg-[#9CA3AF]' : 'w-[16px] bg-[#6B7280]'}`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Center interactive Lexicon faceplate (single source of truth — zero duplicate knobs!) */}
          <div className="relative flex-1 aspect-[753/209] min-w-0 bg-[#E6DAC0] rounded-[3px] overflow-hidden shadow-[inset_0_0_8px_rgba(0,0,0,0.45)]">
            <img
              src={XAIR_RACK_FACEPLATES.hallRoomReverb}
              alt={modeCfg.title}
              draggable={false}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            />

            {/* Top glowing segmented LCD parameter names (shows live value on hover/drag) */}
            <div className="absolute inset-x-0 top-[4.5%] h-[23%] flex items-center pointer-events-none">
              {SLOT_CENTERS_PCT.map((pct, i) => {
                const key = pageSlots[i];
                if (!key) return null;
                const spec = FADER_SPECS[key];
                const isActive = activeFaderIdx === i;
                const text = isActive ? spec.format(params[key]) : spec.label;
                return (
                  <span
                    key={key}
                    style={{
                      left: `${pct}%`,
                      color: modeCfg.ledColor,
                      textShadow: `0 0 8px ${modeCfg.ledColor}99`,
                    }}
                    className="absolute -translate-x-1/2 font-mono font-bold tracking-[0.05em] text-[clamp(8px,1.25vw,13px)] whitespace-nowrap"
                  >
                    {text}
                  </span>
                );
              })}
            </div>

            {/* Interactive cream beveled fader caps inside the blank vertical tracks */}
            {pageSlots.map((key, i) => {
              if (!key) return null;
              const spec = FADER_SPECS[key];
              return (
                <FaceplateFader
                  key={`${safePageIdx}-${key}`}
                  centerPct={SLOT_CENTERS_PCT[i]}
                  value={params[key]}
                  min={spec.min}
                  max={spec.max}
                  step={spec.step}
                  defaultVal={defaults[key]}
                  label={spec.label}
                  onActiveChange={(active) => {
                    setActiveFaderIdx((cur) => (active ? i : cur === i ? null : cur));
                  }}
                  onChange={(val) => onChangeParam(key, val)}
                />
              );
            })}

            {/* Bottom 6 mode buttons aligned directly over the faceplate's 6 printed buttons */}
            <div className="absolute inset-x-0 bottom-[0.6%] h-[16%] pointer-events-none">
              {MODE_CONFIGS.map((m, idx) => {
                const active = m.id === modeCfg.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSwitchMode(m.id)}
                    style={{ left: `${SLOT_CENTERS_PCT[idx]}%` }}
                    className={`pointer-events-auto absolute top-0 bottom-0 -translate-x-1/2 w-[11.2%] rounded-[2px] text-[clamp(7.5px,1.05vw,11px)] font-bold tracking-wide transition-all flex items-center justify-center ${
                      active
                        ? 'bg-gradient-to-b from-[#DFD3BA] via-[#C3B599] to-[#9E9176] border-2 border-[#3F3A2F] text-[#221F19] shadow-[inset_0_2px_4px_rgba(0,0,0,0.28)]'
                        : 'bg-transparent border border-transparent text-transparent hover:bg-white/15 hover:border-[#6E6758]/60'
                    }`}
                    title={`Ganti ke ${m.title}`}
                  >
                    {m.buttonLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right sidebar: Save / Load / Page switcher */}
          <div className="w-[54px] shrink-0 flex flex-col items-center justify-between py-0.5">
            <div className="flex flex-col gap-2 w-full">
              <button
                type="button"
                onClick={handleSave}
                title="Simpan preset reverb ini"
                className="flex flex-col items-center justify-center gap-0.5 w-full py-1.5 bg-[#202327] hover:bg-[#2B2F35] border border-[#3B4048] hover:border-[#24E0E8]/70 rounded-[2px] text-[#B8BCC4] hover:text-white transition-colors"
              >
                <Save className="w-5 h-5 text-[#9CA3AF]" />
                <span className="text-[9.5px] leading-none">Save</span>
              </button>
              <button
                type="button"
                onClick={handleLoad}
                title="Muat preset reverb tersimpan"
                className="flex flex-col items-center justify-center gap-0.5 w-full py-1.5 bg-[#202327] hover:bg-[#2B2F35] border border-[#3B4048] hover:border-[#24E0E8]/70 rounded-[2px] text-[#B8BCC4] hover:text-white transition-colors"
              >
                <FolderOpen className="w-5 h-5 text-[#9CA3AF]" />
                <span className="text-[9.5px] leading-none">Load</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleCyclePage}
              title={`Ganti halaman parameter (${safePageIdx + 1}/${modeCfg.pages.length})`}
              className="w-full h-[30px] bg-gradient-to-b from-[#6C6F76] to-[#4E5157] hover:from-[#7A7E86] border border-[#141517] text-white font-mono text-[12px] font-bold rounded-[2px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
            >
              {safePageIdx + 1}/{modeCfg.pages.length}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};
