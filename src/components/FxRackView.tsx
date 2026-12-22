import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronsUpDown, Search, Sliders, X } from 'lucide-react';
import { XAIR_ASSETS } from '../data/assets';
import {
  DEFAULT_FX_PARAMS,
  DEFAULT_FX_TYPES,
  FX_CATALOG,
  FX_CATEGORIES,
  getFxDef,
  type FxCategory,
  type FxDefinition,
} from '../data/effects';
import { GEQ_FREQS } from '../types/mixer';
import type {
  ChannelMeterData,
  ChannelState,
  LexiconReverbParams,
  MasterMeterData,
  MasterState,
} from '../types/mixer';
import {
  createDefaultLexiconParams,
  isLexiconReverbId,
  LexiconReverbEditor,
  type LexiconModeId,
} from './LexiconReverbEditor';
import { XAirBarSlider } from './XAirBarSlider';

const GEQ_PRESET_SMILE = [
  4, 3.5, 3, 2.5, 2, 1.5, 1, 0, -0.5, -1, -1.5, -2, -2, -1.5, -1, -0.5, 0, 0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4, 3.5, 3, 2.5, 2,
];
const GEQ_PRESET_VOCAL_CUT = [
  2, 2, 1.5, 1, 1, 0.5, 0, 0, -0.5, -1, -1.5, -2, -3, -3.5, -4, -3.5, -3, -2, -1, 0, 0, 0.5, 1, 1.5, 2, 2, 1.5, 1, 0.5, 0, 0,
];

const DB_SCALE_MARKS: { db: number; label?: string }[] = [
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

function fmtGeqFreq(hz: number): string {
  if (hz >= 1000) {
    const k = hz / 1000;
    return Number.isInteger(k) ? `${k}k` : `${k.toFixed(1)}k`;
  }
  return String(hz);
}

function linearToMeterPct(amp: number): number {
  if (amp <= 0.0005) return 0;
  const db = 20 * Math.log10(amp);
  // Map -60 dB .. 0 dB -> 0% .. 100%
  return Math.max(0, Math.min(100, ((db + 60) / 60) * 100));
}

function supportsTapTempo(fx: FxDefinition): boolean {
  return (
    fx.engineType === 'delay' ||
    fx.engineType === 'multi-delay' ||
    fx.engineType === 'mod' ||
    fx.engineType === 'phaser' ||
    fx.engineType === 'tremolo' ||
    fx.engineType === 'rotary' ||
    fx.id.includes('delay') ||
    fx.id.includes('tremolo') ||
    fx.id.includes('rotary')
  );
}

interface FxRackViewProps {
  channels?: ChannelState[];
  master: MasterState;
  channelMeters: Record<string, ChannelMeterData>;
  masterMeter: MasterMeterData;
  fxSubTab: 'rack' | 'geq';
  onChangeSubTab: (next: 'rack' | 'geq') => void;
  onUpdateChannel?: (id: string, patch: Partial<ChannelState>) => void;
  onUpdateMaster: (patch: Partial<MasterState>) => void;
}

type FxParamsTuple = [
  { p1: number; p2: number; mix: number },
  { p1: number; p2: number; mix: number },
  { p1: number; p2: number; mix: number },
  { p1: number; p2: number; mix: number },
];

interface VerticalScaleMeterProps {
  side: 'left' | 'right';
  peak: number;
  rms: number;
  bypassed: boolean;
  title: string;
}

const VerticalScaleMeter: React.FC<VerticalScaleMeterProps> = ({
  side,
  peak,
  rms,
  bypassed,
  title,
}) => {
  const peakPct = bypassed ? 0 : linearToMeterPct(peak);
  const rmsPct = bypassed ? 0 : linearToMeterPct(rms);
  const isLeft = side === 'left';

  return (
    <div
      title={title}
      className={`flex items-stretch gap-1 shrink-0 h-full py-0.5 ${
        isLeft ? 'flex-row' : 'flex-row-reverse'
      }`}
    >
      {/* Live vertical LED strip */}
      <div className="relative w-[7px] h-full bg-[#090A0C] border border-[#24262B] overflow-hidden rounded-[1px]">
        <div
          className="absolute inset-x-0 bottom-0 transition-[height] duration-75"
          style={{
            height: `${rmsPct}%`,
            background:
              'linear-gradient(0deg, #16A34A 0%, #22C55E 60%, #EAB308 84%, #EF4444 100%)',
          }}
        />
        {peakPct > 1.5 && (
          <div
            className="absolute inset-x-0 h-[2px] transition-[bottom] duration-75"
            style={{
              bottom: `min(calc(100% - 2px), ${peakPct}%)`,
              backgroundColor:
                peakPct > 92 ? '#EF4444' : peakPct > 78 ? '#FACC15' : '#86EFAC',
            }}
          />
        )}
      </div>

      {/* Horizontal dB ticks + numeric labels matching X-AIR Edit */}
      <div className="relative flex flex-col justify-between h-full w-[34px] select-none pointer-events-none">
        {DB_SCALE_MARKS.map((mark) => (
          <div
            key={mark.db}
            className={`flex items-center w-full h-0 ${
              isLeft ? 'justify-start' : 'justify-end'
            }`}
          >
            {isLeft ? (
              <>
                <span
                  className={`block h-px ${
                    mark.label ? 'w-[14px] bg-[#9CA3AF]' : 'w-[18px] bg-[#6B7280]'
                  }`}
                />
                {mark.label && (
                  <span className="ml-1 font-mono text-[8.5px] leading-none text-[#D1D5DB] tabular-nums">
                    {mark.label}
                  </span>
                )}
              </>
            ) : (
              <>
                {mark.label && (
                  <span className="mr-1 font-mono text-[8.5px] leading-none text-[#D1D5DB] tabular-nums">
                    {mark.label}
                  </span>
                )}
                <span
                  className={`block h-px ${
                    mark.label ? 'w-[14px] bg-[#9CA3AF]' : 'w-[18px] bg-[#6B7280]'
                  }`}
                />
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export const FxRackView: React.FC<FxRackViewProps> = ({
  channels = [],
  master,
  channelMeters,
  masterMeter,
  fxSubTab,
  onChangeSubTab,
  onUpdateChannel,
  onUpdateMaster,
}) => {
  const [selectedSlot, setSelectedSlot] = useState<number>(0);
  const [browserSlot, setBrowserSlot] = useState<number | null>(null);
  const [editorSlot, setEditorSlot] = useState<number | null>(null);
  const [category, setCategory] = useState<'Semua' | FxCategory>('Semua');
  const [query, setQuery] = useState('');
  const [tapFlashSlot, setTapFlashSlot] = useState<number | null>(null);
  const tapTimestampsRef = useRef<Record<number, number[]>>({});

  useEffect(() => {
    if (editorSlot === null && browserSlot === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (browserSlot !== null) setBrowserSlot(null);
        else if (editorSlot !== null) setEditorSlot(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editorSlot, browserSlot]);

  const bypass = master.fxBypass ?? [false, false, false, false];
  const fxTypes: [string, string, string, string] =
    master.fxTypes && master.fxTypes.length === 4 ? master.fxTypes : [...DEFAULT_FX_TYPES];
  const fxParams: FxParamsTuple =
    master.fxParams && master.fxParams.length === 4
      ? master.fxParams
      : (DEFAULT_FX_PARAMS.map((p) => ({ ...p })) as FxParamsTuple);

  const geqBands = master.geqBands && master.geqBands.length === 31 ? master.geqBands : GEQ_FREQS.map(() => 0);

  const assignableChannels = useMemo(
    () => channels.filter((c) => c.stripKind !== 'fx'),
    [channels],
  );

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return FX_CATALOG.filter((fx) => {
      if (category !== 'Semua' && fx.category !== category) return false;
      if (!q) return true;
      return (
        fx.name.toLowerCase().includes(q) ||
        fx.category.toLowerCase().includes(q) ||
        String(fx.num) === q
      );
    });
  }, [category, query]);

  const catalogByCategory = useMemo(() => {
    const map = new Map<FxCategory, FxDefinition[]>();
    for (const fx of FX_CATALOG) {
      const list = map.get(fx.category) ?? [];
      list.push(fx);
      map.set(fx.category, list);
    }
    return map;
  }, []);

  const toggleFxBypass = (slotIdx: number) => {
    const next = [...bypass] as [boolean, boolean, boolean, boolean];
    next[slotIdx] = !next[slotIdx];
    onUpdateMaster({ fxBypass: next });
  };

  const setGeqBand = (bandIdx: number, val: number) => {
    const next = [...geqBands];
    next[bandIdx] = val;
    onUpdateMaster({ geqBands: next });
  };

  const updateSlotParams = (slotIdx: number, patch: Partial<{ p1: number; p2: number; mix: number }>) => {
    const next = fxParams.map((item, i) => (i === slotIdx ? { ...item, ...patch } : item)) as FxParamsTuple;
    const legacyPatch: Partial<MasterState> = { fxParams: next };
    const slotId = fxTypes[slotIdx];
    if (slotIdx === 0) {
      if (patch.p1 !== undefined) legacyPatch.reverbDecay = Math.max(0.5, Math.min(4.5, patch.p1 > 8 ? patch.p1 / 30 : patch.p1));
      if (patch.mix !== undefined) legacyPatch.reverbMix = patch.mix;
    } else if (slotIdx === 1) {
      if (patch.p1 !== undefined && slotId.includes('delay')) legacyPatch.delayTimeMs = patch.p1;
      if (patch.p2 !== undefined && slotId.includes('delay')) legacyPatch.delayFeedback = Math.max(0, Math.min(0.82, patch.p2 / 100));
    } else if (slotIdx === 2) {
      if (patch.p1 !== undefined) legacyPatch.chorusRate = Math.max(0.2, Math.min(5, patch.p1));
      if (patch.p2 !== undefined) legacyPatch.chorusDepth = Math.max(0, Math.min(1, patch.p2 / 100));
    } else if (slotIdx === 3) {
      if (patch.p1 !== undefined) legacyPatch.roomSize = Math.max(0.4, Math.min(3, patch.p1 > 8 ? patch.p1 / 30 : patch.p1));
      if (patch.p2 !== undefined) legacyPatch.roomDamp = Math.max(0, Math.min(1, patch.p2 / 100));
    }
    onUpdateMaster(legacyPatch);
  };

  const loadEffectIntoSlot = (slotIdx: number, fx: FxDefinition) => {
    const nextTypes = [...fxTypes] as [string, string, string, string];
    nextTypes[slotIdx] = fx.id;
    const nextParams = fxParams.map((item, i) =>
      i === slotIdx
        ? { p1: fx.param1.defaultValue, p2: fx.param2.defaultValue, mix: fx.defaultMix }
        : item,
    ) as FxParamsTuple;
    const nextBypass = [...bypass] as [boolean, boolean, boolean, boolean];
    nextBypass[slotIdx] = false;
    const patch: Partial<MasterState> = {
      fxTypes: nextTypes,
      fxParams: nextParams,
      fxBypass: nextBypass,
    };
    if (isLexiconReverbId(fx.id)) {
      const baseRevs = ensureFxReverbParams();
      baseRevs[slotIdx] = createDefaultLexiconParams(fx.id);
      patch.fxReverbParams = baseRevs;
      if (slotIdx === 0) {
        patch.reverbDecay = baseRevs[slotIdx].decaySec;
        patch.reverbMix = fx.defaultMix;
      } else if (slotIdx === 3) {
        patch.roomSize = baseRevs[slotIdx].decaySec;
      }
    }
    onUpdateMaster(patch);
    setSelectedSlot(slotIdx);
    setBrowserSlot(null);
  };

  const ensureFxReverbParams = (): [
    LexiconReverbParams,
    LexiconReverbParams,
    LexiconReverbParams,
    LexiconReverbParams,
  ] => {
    const existing = master.fxReverbParams;
    return [0, 1, 2, 3].map((i) => {
      if (existing?.[i]) return { ...existing[i] };
      const id = fxTypes[i];
      return createDefaultLexiconParams(isLexiconReverbId(id) ? id : 'hall-reverb');
    }) as [
      LexiconReverbParams,
      LexiconReverbParams,
      LexiconReverbParams,
      LexiconReverbParams,
    ];
  };

  const updateReverbParam = (
    slotIdx: number,
    key: keyof LexiconReverbParams,
    value: number,
  ) => {
    const nextRevs = ensureFxReverbParams();
    nextRevs[slotIdx] = { ...nextRevs[slotIdx], [key]: value };
    const patch: Partial<MasterState> = { fxReverbParams: nextRevs };
    if (key === 'decaySec') {
      const nextParams = fxParams.map((item, i) =>
        i === slotIdx ? { ...item, p1: value } : item,
      ) as FxParamsTuple;
      patch.fxParams = nextParams;
      if (slotIdx === 0) patch.reverbDecay = value;
      if (slotIdx === 3) patch.roomSize = value;
    } else if (key === 'tailGainPct' || key === 'dampKhz') {
      const p2Val = key === 'tailGainPct' ? value : Math.round((1 - (value - 1) / 19) * 100);
      const nextParams = fxParams.map((item, i) =>
        i === slotIdx ? { ...item, p2: Math.max(0, Math.min(100, p2Val)) } : item,
      ) as FxParamsTuple;
      patch.fxParams = nextParams;
      if (slotIdx === 3) patch.roomDamp = Math.max(0, Math.min(1, p2Val / 100));
    }
    onUpdateMaster(patch);
  };

  const replaceReverbParams = (slotIdx: number, next: LexiconReverbParams) => {
    const nextRevs = ensureFxReverbParams();
    nextRevs[slotIdx] = { ...next };
    const patch: Partial<MasterState> = { fxReverbParams: nextRevs };
    if (slotIdx === 0) patch.reverbDecay = next.decaySec;
    if (slotIdx === 3) patch.roomSize = next.decaySec;
    onUpdateMaster(patch);
  };

  const handleTapTempo = (slotIdx: number) => {
    const fx = getFxDef(fxTypes[slotIdx], slotIdx);
    const now = performance.now();
    const prev = (tapTimestampsRef.current[slotIdx] ?? []).filter((t) => now - t < 2500);
    prev.push(now);
    const recent = prev.slice(-4);
    tapTimestampsRef.current[slotIdx] = recent;

    setTapFlashSlot(slotIdx);
    window.setTimeout(() => {
      setTapFlashSlot((cur) => (cur === slotIdx ? null : cur));
    }, 120);

    if (recent.length >= 2) {
      let sum = 0;
      for (let i = 1; i < recent.length; i++) sum += recent[i] - recent[i - 1];
      const avgMs = sum / (recent.length - 1);
      if (fx.param1.unit === 'ms') {
        const clampedMs = Math.round(Math.max(fx.param1.min, Math.min(fx.param1.max, avgMs)));
        updateSlotParams(slotIdx, { p1: clampedMs });
      } else if (fx.param1.unit === 'Hz') {
        const hz = 1000 / Math.max(100, avgMs);
        const clampedHz = Number(Math.max(fx.param1.min, Math.min(fx.param1.max, hz)).toFixed(1));
        updateSlotParams(slotIdx, { p1: clampedHz });
      }
    }
  };

  // Real insert assignments mapped to each FX slot ('FX 1' .. 'FX 4')
  const getAssignedTargets = (slotIdx: number): string[] => {
    const tag = `FX ${slotIdx + 1}`;
    const list: string[] = [];
    if (master.insertSlot === tag) list.push('master');
    for (const ch of assignableChannels) {
      if (ch.insertSlot === tag) list.push(ch.id);
    }
    return list;
  };

  const setInsertAssignment = (slotIdx: number, prevTarget: string, nextTarget: string) => {
    const tag = `FX ${slotIdx + 1}`;
    if (prevTarget && prevTarget !== nextTarget) {
      if (prevTarget === 'master') {
        if (master.insertSlot === tag) onUpdateMaster({ insertSlot: 'Off' });
      } else {
        const ch = channels.find((c) => c.id === prevTarget);
        if (ch?.insertSlot === tag) onUpdateChannel?.(prevTarget, { insertSlot: 'Off' });
      }
    }
    if (nextTarget && nextTarget !== 'Off') {
      if (nextTarget === 'master') {
        onUpdateMaster({ insertSlot: tag });
      } else {
        onUpdateChannel?.(nextTarget, { insertSlot: tag });
      }
    }
  };

  const handleToggleInsertButton = (slotIdx: number) => {
    const assigned = getAssignedTargets(slotIdx);
    const tag = `FX ${slotIdx + 1}`;
    if (assigned.length > 0) {
      // Clear all assignments for this FX slot
      for (const target of assigned) {
        if (target === 'master') {
          onUpdateMaster({ insertSlot: 'Off' });
        } else {
          onUpdateChannel?.(target, { insertSlot: 'Off' });
        }
      }
    } else if (!master.insertSlot || master.insertSlot === 'Off') {
      onUpdateMaster({ insertSlot: tag });
    } else if (assignableChannels[0]) {
      onUpdateChannel?.(assignableChannels[0].id, { insertSlot: tag });
    }
  };

  const activeEditorFx = editorSlot !== null ? getFxDef(fxTypes[editorSlot], editorSlot) : null;
  const activeEditorParams =
    editorSlot !== null && activeEditorFx
      ? fxParams[editorSlot] ?? {
          p1: activeEditorFx.param1.defaultValue,
          p2: activeEditorFx.param2.defaultValue,
          mix: activeEditorFx.defaultMix,
        }
      : null;

  return (
    <div className="relative flex flex-col w-full h-full min-h-0 bg-[#121316] select-none">
      {/* Compact top mode strip (keeps 4-column rack faithful to reference) */}
      <div className="flex items-center justify-between gap-2 px-2 py-1 bg-[#1B1D20] border-b border-[#0A0B0D] shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onChangeSubTab('rack')}
            className={`px-2.5 py-0.5 text-[10px] font-semibold border rounded-[2px] ${
              fxSubTab === 'rack'
                ? 'bg-[#14304C] border-[#24E0E8] text-[#24E0E8]'
                : 'bg-[#25272B] border-[#3A3D44] text-[#9CA3AF] hover:text-white'
            }`}
          >
            FX 1–4
          </button>
          <button
            type="button"
            onClick={() => onChangeSubTab('geq')}
            className={`px-2.5 py-0.5 text-[10px] font-semibold border rounded-[2px] ${
              fxSubTab === 'geq'
                ? 'bg-[#14304C] border-[#24E0E8] text-[#24E0E8]'
                : 'bg-[#25272B] border-[#3A3D44] text-[#9CA3AF] hover:text-white'
            }`}
          >
            GEQ 31-Band
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {fxSubTab === 'geq' && (
            <>
              <img
                src={XAIR_ASSETS.geqStereoLabel}
                alt="Stereo GEQ"
                draggable={false}
                className="h-[13px] w-auto object-contain opacity-90 hidden md:block"
              />
              <button
                type="button"
                onClick={() => onUpdateMaster({ geqEnabled: !master.geqEnabled })}
                className={`px-2 py-0.5 text-[10px] font-semibold border rounded-[2px] ${
                  master.geqEnabled
                    ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                    : 'bg-[#2C2E32] border-[#555] text-[#9CA3AF]'
                }`}
              >
                {master.geqEnabled ? 'GEQ ON' : 'BYPASS'}
              </button>
              <button
                type="button"
                onClick={() => onUpdateMaster({ geqBands: GEQ_FREQS.map(() => 0) })}
                className="px-2 py-0.5 text-[10px] bg-[#2C2E32] hover:bg-[#3A3D42] border border-[#444] text-[#E5E7EB] rounded-[2px]"
              >
                Flat
              </button>
              <button
                type="button"
                onClick={() => onUpdateMaster({ geqBands: [...GEQ_PRESET_SMILE], geqEnabled: true })}
                className="px-2 py-0.5 text-[10px] bg-[#2C2E32] hover:bg-[#3A3D42] border border-[#444] text-[#E5E7EB] rounded-[2px]"
              >
                Smile
              </button>
              <button
                type="button"
                onClick={() => onUpdateMaster({ geqBands: [...GEQ_PRESET_VOCAL_CUT], geqEnabled: true })}
                className="px-2 py-0.5 text-[10px] bg-[#2C2E32] hover:bg-[#3A3D42] border border-[#444] text-[#E5E7EB] rounded-[2px]"
              >
                Vocal Cut
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => onUpdateMaster({ limiterEnabled: !master.limiterEnabled })}
            title="Aktif/nonaktifkan Master Limiter di output LR"
            className={`px-2 py-0.5 text-[10px] font-semibold border rounded-[2px] ${
              master.limiterEnabled
                ? 'bg-[#2B4728] border-[#52D638] text-[#B8F7AC]'
                : 'bg-[#2C2E32] border-[#555] text-[#9CA3AF]'
            }`}
          >
            Limiter {master.limiterEnabled ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>

      {/* MAIN CONTENT */}
      {fxSubTab === 'rack' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 flex-1 min-h-0 divide-x divide-[#3C3F46] bg-[#121316]">
          {[0, 1, 2, 3].map((slotIdx) => {
            const fx = getFxDef(fxTypes[slotIdx], slotIdx);
            const isSelected = selectedSlot === slotIdx;
            const isBypassed = Boolean(bypass[slotIdx]);
            const sendPk = masterMeter.fxSendPeaks[slotIdx] ?? 0;
            const sendRms = masterMeter.fxSendRms[slotIdx] ?? 0;
            const retPk = channelMeters[`fx-${slotIdx + 1}`]?.peak ?? 0;
            const retRms = channelMeters[`fx-${slotIdx + 1}`]?.rms ?? 0;
            const showTap = supportsTapTempo(fx);
            const assigned = getAssignedTargets(slotIdx);
            const slotA = assigned[0] ?? 'Off';
            const slotB = assigned[1] ?? 'Off';
            const hasInsert = assigned.length > 0;
            const params = fxParams[slotIdx] ?? {
              p1: fx.param1.defaultValue,
              p2: fx.param2.defaultValue,
              mix: fx.defaultMix,
            };

            return (
              <div
                key={slotIdx}
                onMouseDown={() => setSelectedSlot(slotIdx)}
                className="flex flex-col min-w-0 min-h-0 bg-[#141518]"
              >
                {/* Header bar: FX 1 .. FX 4 */}
                <button
                  type="button"
                  onClick={() => toggleFxBypass(slotIdx)}
                  title={isBypassed ? `FX ${slotIdx + 1} sedang BYPASS · Klik untuk aktifkan` : `FX ${slotIdx + 1} AKTIF · Klik untuk bypass`}
                  className="relative h-[26px] shrink-0 flex items-center justify-center bg-gradient-to-b from-[#232529] to-[#1A1C20] border-b border-[#0B0C0E] hover:from-[#2C2F35]"
                >
                  <span
                    className={`w-2 h-2 rounded-full mr-1.5 ${
                      isBypassed
                        ? 'bg-[#3F434A] border border-[#5B606B]'
                        : sendPk > 0.015
                          ? 'bg-[#22C55E] shadow-[0_0_5px_rgba(34,197,94,0.85)]'
                          : 'bg-[#24E0E8]/75'
                    }`}
                  />
                  <span
                    className={`text-[12px] font-semibold tracking-wide ${
                      isBypassed ? 'text-[#7B8089] line-through' : 'text-[#E5E7EB]'
                    }`}
                  >
                    FX {slotIdx + 1}
                  </span>
                  {isBypassed && (
                    <span className="ml-1.5 text-[8.5px] font-mono text-[#EF4444]">
                      BYP
                    </span>
                  )}
                </button>

                {/* Effect Dropdown Selector + Raised "Type" Button */}
                <div className="flex items-stretch gap-1 px-1.5 py-1.5 shrink-0 bg-[#141518]">
                  <div className="relative flex-1 min-w-0">
                    <select
                      aria-label={`Pilih efek untuk FX ${slotIdx + 1}`}
                      value={fx.id}
                      onChange={(e) => {
                        const found = FX_CATALOG.find((item) => item.id === e.target.value);
                        if (found) loadEffectIntoSlot(slotIdx, found);
                      }}
                      className={`w-full h-[28px] pl-2.5 pr-6 bg-[#07080A] text-[12px] font-medium text-white appearance-none outline-none rounded-[2px] cursor-pointer truncate border ${
                        isSelected
                          ? 'border-[#F3F4F6] shadow-[0_0_0_1px_rgba(255,255,255,0.25)]'
                          : 'border-[#52565E] hover:border-[#9CA3AF]'
                      }`}
                    >
                      {Array.from(catalogByCategory.entries()).map(([cat, list]) => (
                        <optgroup key={cat} label={cat} className="bg-[#181A1E] text-[#24E0E8]">
                          {list.map((item) => (
                            <option
                              key={item.id}
                              value={item.id}
                              className="bg-[#0E1013] text-white"
                            >
                              {item.name}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                    <ChevronsUpDown className="w-3.5 h-3.5 text-[#E5E7EB] absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                  <button
                    type="button"
                    onClick={() => setBrowserSlot(slotIdx)}
                    title={`Buka Katalog ${FX_CATALOG.length} Efek untuk FX ${slotIdx + 1}`}
                    className="h-[28px] px-3 shrink-0 bg-gradient-to-b from-[#6B6E75] to-[#4F5258] hover:from-[#7A7E86] hover:to-[#5C6067] active:from-[#43464C] active:to-[#3A3C41] border border-[#0D0E10] text-white text-[12px] font-semibold rounded-[2px] shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]"
                  >
                    Type
                  </button>
                </div>

                {/* Hardware Rack Faceplate */}
                <button
                  type="button"
                  onClick={() => setEditorSlot(slotIdx)}
                  title={`Klik untuk atur parameter ${fx.name} (${fx.param1.label}: ${
                    fx.param1.step < 1 ? params.p1.toFixed(1) : Math.round(params.p1)
                  }${fx.param1.unit}, ${fx.param2.label}: ${Math.round(params.p2)}${
                    fx.param2.unit
                  }, Mix: ${Math.round(params.mix * 100)}%)`}
                  className="group relative mx-1.5 h-[72px] shrink-0 bg-[#07080A] border border-[#52565E] hover:border-[#24E0E8] rounded-[2px] overflow-hidden transition-colors"
                >
                  <img
                    src={fx.image}
                    alt={fx.name}
                    draggable={false}
                    className={`w-full h-full object-contain transition-opacity ${
                      isBypassed ? 'opacity-35 grayscale' : 'opacity-100'
                    }`}
                  />
                  <span className="absolute top-1 right-1 flex items-center gap-0.5 px-1.5 py-0.5 bg-black/80 border border-[#24E0E8]/60 text-[8.5px] font-semibold text-[#67E8F9] rounded-[2px] opacity-0 group-hover:opacity-100 transition-opacity">
                    <Sliders className="w-2.5 h-2.5" />
                    Edit
                  </span>
                </button>

                {/* Lower Area: Dual Vertical dB Scale Meters + Center Tap / Insert / Dual OFF Dropdowns */}
                <div className="flex-1 min-h-[146px] flex items-stretch justify-between px-2 py-2.5 gap-1.5">
                  <VerticalScaleMeter
                    side="left"
                    peak={sendPk}
                    rms={sendRms}
                    bypassed={isBypassed}
                    title={`FX ${slotIdx + 1} Send Input`}
                  />

                  {/* Center controls */}
                  <div className="flex-1 flex flex-col items-center justify-center gap-2 min-w-0 max-w-[138px] mx-auto">
                    {showTap && (
                      <button
                        type="button"
                        onClick={() => handleTapTempo(slotIdx)}
                        title={`Tap Tempo untuk ${fx.name} (${
                          fx.param1.step < 1 ? params.p1.toFixed(1) : Math.round(params.p1)
                        }${fx.param1.unit})`}
                        className={`w-[66px] h-[26px] text-[11px] font-semibold border rounded-[2px] transition-colors ${
                          tapFlashSlot === slotIdx
                            ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                            : 'bg-[#090A0C] border-[#787D87] text-white hover:border-[#24E0E8]'
                        }`}
                      >
                        Tap
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleInsertButton(slotIdx)}
                      title={
                        hasInsert
                          ? `Insert aktif pada ${assigned.length} kanal · Klik untuk lepas semua`
                          : `Aktifkan Insert FX ${slotIdx + 1}`
                      }
                      className={`w-full h-[26px] text-[11px] font-semibold border rounded-[2px] transition-colors shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] ${
                        hasInsert
                          ? 'bg-gradient-to-b from-[#D946EF] to-[#A21CAF] border-[#F0ABFC] text-white'
                          : 'bg-gradient-to-b from-[#6B6E75] to-[#4E5157] hover:from-[#7A7E86] border-[#0E0F12] text-white'
                      }`}
                    >
                      Insert
                    </button>

                    {/* Assignment Dropdown A */}
                    <div className="relative w-[84%] max-w-[104px]">
                      <select
                        aria-label={`FX ${slotIdx + 1} Insert Slot A`}
                        value={slotA}
                        onChange={(e) => setInsertAssignment(slotIdx, slotA, e.target.value)}
                        className={`w-full h-[24px] pl-2 pr-5 bg-[#07080A] text-[10.5px] font-medium appearance-none outline-none rounded-[2px] border cursor-pointer truncate ${
                          slotA !== 'Off'
                            ? 'border-[#E879F9] text-[#F5D0FE]'
                            : 'border-[#5B606B] text-[#E5E7EB] hover:border-[#9CA3AF]'
                        }`}
                      >
                        <option value="Off" className="bg-[#0E1013] text-white">
                          OFF
                        </option>
                        <option value="master" className="bg-[#0E1013] text-[#24E0E8]">
                          Main LR
                        </option>
                        {assignableChannels.map((ch) => (
                          <option key={ch.id} value={ch.id} className="bg-[#0E1013] text-white">
                            {`Ch ${String(ch.index).padStart(2, '0')} ${ch.name}`}
                          </option>
                        ))}
                      </select>
                      <ChevronsUpDown className="w-3 h-3 text-[#D1D5DB] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>

                    {/* Assignment Dropdown B */}
                    <div className="relative w-[84%] max-w-[104px]">
                      <select
                        aria-label={`FX ${slotIdx + 1} Insert Slot B`}
                        value={slotB}
                        onChange={(e) => setInsertAssignment(slotIdx, slotB, e.target.value)}
                        className={`w-full h-[24px] pl-2 pr-5 bg-[#07080A] text-[10.5px] font-medium appearance-none outline-none rounded-[2px] border cursor-pointer truncate ${
                          slotB !== 'Off'
                            ? 'border-[#E879F9] text-[#F5D0FE]'
                            : 'border-[#5B606B] text-[#E5E7EB] hover:border-[#9CA3AF]'
                        }`}
                      >
                        <option value="Off" className="bg-[#0E1013] text-white">
                          OFF
                        </option>
                        <option value="master" className="bg-[#0E1013] text-[#24E0E8]">
                          Main LR
                        </option>
                        {assignableChannels.map((ch) => (
                          <option key={ch.id} value={ch.id} className="bg-[#0E1013] text-white">
                            {`Ch ${String(ch.index).padStart(2, '0')} ${ch.name}`}
                          </option>
                        ))}
                      </select>
                      <ChevronsUpDown className="w-3 h-3 text-[#D1D5DB] absolute right-1 top-1/2 -translate-y-1/2 pointer-events-none" />
                    </div>
                  </div>

                  <VerticalScaleMeter
                    side="right"
                    peak={retPk}
                    rms={retRms}
                    bypassed={isBypassed}
                    title={`FX ${slotIdx + 1} Return Output`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="relative flex-1 min-h-0 bg-[#181A1D] border-t border-[#2C2F36] px-2.5 py-1.5 overflow-x-auto flex items-center gap-1">
          <div className="flex items-end gap-1 flex-1 min-w-0 my-auto">
            <div className="flex flex-col justify-between h-[156px] mb-[12px] pr-1.5 border-r border-[#2D3036] font-mono text-[8px] text-[#9CA3AF] tabular-nums shrink-0 text-right">
              <span>+15</span>
              <span>+7</span>
              <span className="text-[#24E0E8]">0</span>
              <span>-7</span>
              <span>-15</span>
            </div>
            <div className="relative flex-1 flex items-end justify-between gap-1 min-w-0">
              <svg
                viewBox="0 0 300 156"
                preserveAspectRatio="none"
                className="absolute inset-x-0 bottom-[12px] h-[156px] w-full pointer-events-none opacity-45"
              >
                <line x1="0" y1="78" x2="300" y2="78" stroke="rgba(36,224,232,0.35)" strokeWidth="0.8" />
                <polyline
                  fill="none"
                  stroke={master.geqEnabled ? '#24E0E8' : '#6B7280'}
                  strokeWidth="1.6"
                  points={GEQ_FREQS.map((_, idx) => {
                    const x = (idx / (GEQ_FREQS.length - 1)) * 300;
                    const db = geqBands[idx] ?? 0;
                    const y = 78 - (db / 15) * 69;
                    return `${x.toFixed(1)},${y.toFixed(1)}`;
                  }).join(' ')}
                />
              </svg>
              {GEQ_FREQS.map((freq, idx) => (
                <div key={freq} className="relative z-10 flex flex-col items-center gap-1 shrink-0 min-w-[26px]">
                  <XAirBarSlider
                    value={geqBands[idx] ?? 0}
                    valueText={geqBands[idx] === 0 ? '0' : `${geqBands[idx] > 0 ? '+' : ''}${geqBands[idx].toFixed(0)}`}
                    tooltipText={`${geqBands[idx] > 0 ? '+' : ''}${geqBands[idx].toFixed(1)} dB`}
                    min={-15}
                    max={15}
                    defaultValue={0}
                    step={0.5}
                    height={156}
                    width={12}
                    bipolar
                    color={master.geqEnabled ? '#24E0E8' : '#6B7280'}
                    onChange={(v) => setGeqBand(idx, v)}
                  />
                  <span className="font-mono text-[8px] text-[#9CA3AF] leading-none tabular-nums">
                    {fmtGeqFreq(freq)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* FX PARAMETER EDITOR MODAL (Lexicon interactive faceplate for reverb family, clean editor for others) */}
      {editorSlot !== null && activeEditorFx && activeEditorParams && isLexiconReverbId(activeEditorFx.id) && (
        <LexiconReverbEditor
          slotIdx={editorSlot}
          modeId={activeEditorFx.id as LexiconModeId}
          params={
            master.fxReverbParams?.[editorSlot] ??
            createDefaultLexiconParams(activeEditorFx.id as LexiconModeId)
          }
          bypassed={Boolean(bypass[editorSlot])}
          sendPeak={masterMeter.fxSendPeaks[editorSlot] ?? 0}
          sendRms={masterMeter.fxSendRms[editorSlot] ?? 0}
          onChangeMode={(nextMode) => {
            const nextFx = FX_CATALOG.find((item) => item.id === nextMode);
            if (nextFx) loadEffectIntoSlot(editorSlot, nextFx);
          }}
          onChangeParam={(key, val) => updateReverbParam(editorSlot, key, val)}
          onReplaceParams={(next) => replaceReverbParams(editorSlot, next)}
          onToggleBypass={() => toggleFxBypass(editorSlot)}
          onClose={() => setEditorSlot(null)}
        />
      )}

      {editorSlot !== null && activeEditorFx && activeEditorParams && !isLexiconReverbId(activeEditorFx.id) &&
        createPortal(
          <div
            className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/75 p-4"
            onClick={() => setEditorSlot(null)}
          >
          <div
            className="w-full max-w-[600px] bg-[#181A1E] border border-[#24E0E8]/60 rounded-[3px] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#24272C] border-b border-[#0E1012]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="px-1.5 py-0.5 font-mono text-[10px] font-bold bg-[#24E0E8] text-black rounded-[1px]">
                  FX {editorSlot + 1}
                </span>
                <span className="text-[13px] font-bold text-white truncate">
                  {activeEditorFx.name}
                </span>
                <span className="text-[10px] text-[#9CA3AF] font-mono">
                  #{String(activeEditorFx.num).padStart(2, '0')} · {activeEditorFx.category}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => toggleFxBypass(editorSlot)}
                  className={`px-2.5 py-1 text-[10px] font-semibold border rounded-[2px] ${
                    bypass[editorSlot]
                      ? 'bg-[#3A3C3F] border-[#555] text-[#9CA3AF]'
                      : 'bg-[#24E0E8] border-[#67E8F9] text-black'
                  }`}
                >
                  {bypass[editorSlot] ? 'BYPASS' : 'ACTIVE'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = editorSlot;
                    setEditorSlot(null);
                    setBrowserSlot(target);
                  }}
                  className="px-2.5 py-1 text-[10px] font-semibold bg-gradient-to-b from-[#6B6E75] to-[#4F5258] border border-[#111] text-white rounded-[2px]"
                >
                  Type
                </button>
                <button
                  type="button"
                  onClick={() => setEditorSlot(null)}
                  className="p-1 text-[#9CA3AF] hover:text-white bg-[#1A1C1F] border border-[#3B3E44] rounded-[2px]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 flex flex-col gap-4">
              {/* Large authentic hardware faceplate */}
              <div className="w-full h-[108px] bg-[#07080A] border border-[#3B3E45] rounded-[2px] overflow-hidden flex items-center justify-center">
                <img
                  src={activeEditorFx.image}
                  alt={activeEditorFx.name}
                  draggable={false}
                  className={`w-full h-full object-contain ${
                    bypass[editorSlot] ? 'opacity-40 grayscale' : 'opacity-100'
                  }`}
                />
              </div>

              {/* 3 Interactive Bar Sliders + optional Tap button */}
              <div className="flex items-center justify-around bg-[#111316] border border-[#272A30] rounded-[2px] py-4 px-3">
                <XAirBarSlider
                  label={activeEditorFx.param1.label}
                  valueText={`${
                    activeEditorFx.param1.step < 1
                      ? activeEditorParams.p1.toFixed(1)
                      : Math.round(activeEditorParams.p1)
                  }${activeEditorFx.param1.unit}`}
                  value={Math.max(
                    activeEditorFx.param1.min,
                    Math.min(activeEditorFx.param1.max, activeEditorParams.p1),
                  )}
                  min={activeEditorFx.param1.min}
                  max={activeEditorFx.param1.max}
                  defaultValue={activeEditorFx.param1.defaultValue}
                  step={activeEditorFx.param1.step}
                  height={110}
                  onChange={(v) => updateSlotParams(editorSlot, { p1: v })}
                />
                <XAirBarSlider
                  label={activeEditorFx.param2.label}
                  valueText={`${Math.round(activeEditorParams.p2)}${activeEditorFx.param2.unit}`}
                  value={Math.max(
                    activeEditorFx.param2.min,
                    Math.min(activeEditorFx.param2.max, activeEditorParams.p2),
                  )}
                  min={activeEditorFx.param2.min}
                  max={activeEditorFx.param2.max}
                  defaultValue={activeEditorFx.param2.defaultValue}
                  step={activeEditorFx.param2.step}
                  height={110}
                  onChange={(v) => updateSlotParams(editorSlot, { p2: v })}
                />
                <XAirBarSlider
                  label="Mix"
                  valueText={`${Math.round(activeEditorParams.mix * 100)}%`}
                  value={Math.max(0, Math.min(1, activeEditorParams.mix))}
                  min={0}
                  max={1}
                  defaultValue={activeEditorFx.defaultMix}
                  step={0.02}
                  height={110}
                  color={activeEditorFx.accent}
                  onChange={(v) => updateSlotParams(editorSlot, { mix: v })}
                />
                {supportsTapTempo(activeEditorFx) && (
                  <button
                    type="button"
                    onClick={() => handleTapTempo(editorSlot)}
                    className={`px-4 py-2 text-xs font-bold border rounded-[2px] ${
                      tapFlashSlot === editorSlot
                        ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                        : 'bg-[#090A0C] border-[#787D87] text-white hover:border-[#24E0E8]'
                    }`}
                  >
                    Tap
                  </button>
                )}
              </div>

              {/* Factory Presets */}
              <div className="grid grid-cols-3 gap-2">
                {activeEditorFx.presets.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() =>
                      updateSlotParams(editorSlot, { p1: p.p1, p2: p.p2, mix: p.mix })
                    }
                    className="py-1.5 px-2 text-[11px] font-medium bg-[#2A2D33] hover:bg-[#3A3D44] border border-[#444] text-[#E5E7EB] rounded-[2px]"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}

      {/* 35-EFFECT RACK BROWSER MODAL (Opened by clicking "Type") */}
      {browserSlot !== null &&
        createPortal(
          <div
            className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/75 p-4"
            onClick={() => setBrowserSlot(null)}
          >
          <div
            className="w-full max-w-[980px] max-h-[84vh] bg-[#1E2024] border border-[#24E0E8]/60 rounded-[3px] shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 bg-[#26292E] border-b border-[#111316]">
              <div className="flex items-center gap-3">
                <h3 className="text-[13px] font-bold text-white tracking-wide">
                  Pilih Efek untuk Slot <span className="text-[#24E0E8]">FX {browserSlot + 1}</span>
                </h3>
                <div className="flex items-center gap-1">
                  {[0, 1, 2, 3].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setBrowserSlot(s)}
                      className={`px-2 py-0.5 text-[10px] font-mono rounded-[2px] border ${
                        browserSlot === s
                          ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-bold'
                          : 'bg-[#1A1C1F] border-[#3A3D42] text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      FX{s + 1}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#8C9098] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Cari dari ${FX_CATALOG.length} efek...`}
                    className="pl-7 pr-2 py-1 w-[190px] bg-[#141619] border border-[#3B3E44] focus:border-[#24E0E8] rounded-[2px] text-[11px] text-white outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setBrowserSlot(null)}
                  className="p-1 text-[#9CA3AF] hover:text-white bg-[#1A1C1F] border border-[#3B3E44] rounded-[2px]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Category Tabs */}
            <div className="flex items-center gap-1 px-4 py-2 bg-[#1A1C20] border-b border-[#111316] overflow-x-auto">
              {FX_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-2.5 py-1 text-[10px] font-semibold rounded-[2px] border whitespace-nowrap transition-colors ${
                    category === cat
                      ? 'bg-[#14304C] border-[#24E0E8] text-[#24E0E8]'
                      : 'bg-[#25282D] border-[#383B42] text-[#A0A4AB] hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <span className="ml-auto font-mono text-[10px] text-[#8C9098] whitespace-nowrap">
                {filteredCatalog.length} / {FX_CATALOG.length} efek
              </span>
            </div>

            {/* Faceplate Grid */}
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 mixer-scroll">
              {filteredCatalog.map((fx) => {
                const isLoadedHere = fxTypes[browserSlot] === fx.id;
                const loadedSlots = [0, 1, 2, 3].filter((s) => fxTypes[s] === fx.id);
                return (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => loadEffectIntoSlot(browserSlot, fx)}
                    className={`flex flex-col gap-1.5 p-2 rounded-[2px] border text-left transition-colors ${
                      isLoadedHere
                        ? 'bg-[#132A36] border-[#24E0E8]'
                        : 'bg-[#16181B] border-[#2F3238] hover:border-[#24E0E8]/70 hover:bg-[#1E2126]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[10px] text-[#24E0E8] shrink-0">
                          {String(fx.num).padStart(2, '0')}
                        </span>
                        <span className="text-[11px] font-semibold text-white truncate">
                          {fx.name}
                        </span>
                      </span>
                      <span className="flex items-center gap-1 shrink-0">
                        {loadedSlots.map((s) => (
                          <span
                            key={s}
                            className="px-1 py-[1px] font-mono text-[8px] font-bold bg-[#24E0E8] text-black rounded-[1px]"
                          >
                            FX{s + 1}
                          </span>
                        ))}
                        {isLoadedHere && <Check className="w-3.5 h-3.5 text-[#24E0E8]" />}
                      </span>
                    </div>
                    <div className="w-full h-[64px] bg-[#0A0C0F] border border-[#262930] rounded-[1px] overflow-hidden flex items-center justify-center">
                      <img
                        src={fx.image}
                        alt={fx.name}
                        draggable={false}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="flex items-center justify-between text-[9px] text-[#8C9098]">
                      <span>{fx.category}</span>
                      <span className="font-mono">
                        {fx.param1.label} · {fx.param2.label} · Mix
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>,
          document.body,
        )}
    </div>
  );
};
