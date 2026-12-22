import React, { useEffect, useRef, useState } from 'react';
import { Globe, Upload } from 'lucide-react';
import { formatDb, formatFreq, formatPan, positionToDb } from '../data/presets';
import { XAIR_STRIP_ICONS } from '../data/assets';
import { getFxDef } from '../data/effects';
import { GEQ_FREQS } from '../types/mixer';
import type {
  ChannelMeterData,
  ChannelSourceType,
  ChannelState,
  EqBandMode,
  GateMode,
  GuiPreferences,
  MasterMeterData,
  MasterState,
  SendTapPoint,
  SofTarget,
  XAirTab,
} from '../types/mixer';
import { EnvelopeCurve, PanBowtie, SideChainCurve, TransferCurve } from './DynamicsCurve';
import { EQ_BAND_COLORS, EqGraphCanvas } from './EqGraphCanvas';
import { FxRackView } from './FxRackView';
import { MeterBridgeView } from './MeterBridgeView';
import { SliderCalloutBubble, XAirBarSlider } from './XAirBarSlider';

const ScrubReadout: React.FC<{
  label: string;
  display: string;
  value: number;
  min: number;
  max: number;
  defaultValue: number;
  sensitivity: number;
  logScale?: boolean;
  textColor?: string;
  onChange: (next: number) => void;
}> = ({
  label,
  display,
  value,
  min,
  max,
  defaultValue,
  sensitivity,
  logScale = false,
  textColor = '#24E0E8',
  onChange,
}) => {
  const dragRef = useRef<{ lastY: number; cur: number } | null>(null);

  return (
    <div
      title="Seret atas/bawah · Shift+Seret presisi halus · Klik ganda reset"
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { lastY: e.clientY, cur: value };
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId) || !dragRef.current) return;
        const dy = dragRef.current.lastY - e.clientY;
        const mult = e.shiftKey ? 0.2 : 1;
        let next: number;
        if (logScale) {
          const factor = Math.pow(2, (dy * sensitivity * mult) / 100);
          next = Math.max(min, Math.min(max, dragRef.current.cur * factor));
        } else {
          next = Math.max(min, Math.min(max, dragRef.current.cur + dy * sensitivity * mult));
        }
        dragRef.current = { lastY: e.clientY, cur: next };
        onChange(Number(next.toFixed(logScale ? 0 : 2)));
      }}
      onPointerUp={(e) => {
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onDoubleClick={() => onChange(defaultValue)}
      className="flex items-center justify-between font-mono text-[10px] bg-[#16181A] hover:bg-[#1E2226] px-1 border border-[#2C2F34] hover:border-[#24E0E8]/60 tabular-nums cursor-ns-resize select-none"
      style={{ color: textColor, touchAction: 'none' }}
    >
      <span className="text-[#9CA3AF]">{label}</span>
      <span>{display}</span>
    </div>
  );
};

const MiniSendFader: React.FC<{
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  topText?: string;
  bottomLabel?: string;
  ticks?: { label: string; pct: number }[];
  onChange: (next: number) => void;
  height?: number;
}> = ({
  value,
  min = 0,
  max = 1,
  defaultValue = 0,
  topText,
  bottomLabel,
  ticks = [
    { label: '10', pct: 100 },
    { label: '0', pct: 75 },
    { label: '-10', pct: 50 },
    { label: '-30', pct: 25 },
    { label: '-oo', pct: 0 },
  ],
  onChange,
  height = 76,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ lastY: number; val: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const pct = Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100));

  useEffect(() => {
    if (!isDragging || !trackRef.current) return;
    setAnchorRect(trackRef.current.getBoundingClientRect());
  }, [isDragging, value]);

  const setFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const next = min + ratio * (max - min);
    onChange(Number(Math.max(min, Math.min(max, next)).toFixed(3)));
  };

  return (
    <div className="flex flex-col items-center gap-0.5 select-none">
      {topText !== undefined && (
        <span className="font-mono text-[9px] text-[#E5E7EB] tabular-nums leading-tight">{topText}</span>
      )}
      <div className="relative flex items-center" style={{ height }}>
        {/* Tick ladder */}
        <div className="relative w-5 mr-0.5" style={{ height }}>
          {ticks.map((t) => (
            <div
              key={t.label}
              className="absolute right-0 flex items-center gap-0.5 -translate-y-1/2 pointer-events-none"
              style={{ bottom: `${t.pct}%` }}
            >
              <span className="font-mono text-[7px] text-[#9CA3AF] leading-none">{t.label}</span>
              <span className="w-1.5 h-px bg-[#6B7280]" />
            </div>
          ))}
        </div>

        {/* Slot + Metallic silver cap */}
        <div
          ref={trackRef}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            setAnchorRect(e.currentTarget.getBoundingClientRect());
            if (e.shiftKey) {
              draggingRef.current = { lastY: e.clientY, val: value };
            } else {
              setFromClientY(e.clientY);
              draggingRef.current = { lastY: e.clientY, val: value };
            }
          }}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId) || !draggingRef.current) return;
            if (e.shiftKey) {
              const dy = draggingRef.current.lastY - e.clientY;
              const next = Math.max(min, Math.min(max, draggingRef.current.val + (dy / height) * (max - min) * 0.25));
              draggingRef.current = { lastY: e.clientY, val: next };
              onChange(Number(next.toFixed(3)));
            } else {
              setFromClientY(e.clientY);
            }
          }}
          onPointerUp={(e) => {
            draggingRef.current = null;
            setIsDragging(false);
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = null;
            setIsDragging(false);
          }}
          onDoubleClick={() => onChange(defaultValue)}
          onClick={(e) => {
            if (e.altKey) {
              e.stopPropagation();
              onChange(defaultValue);
            }
          }}
          onWheel={(e) => {
            e.preventDefault();
            e.stopPropagation();
            const dir = e.deltaY < 0 ? 1 : -1;
            const step = (max - min) * (e.shiftKey ? 0.01 : 0.04);
            const next = Math.max(min, Math.min(max, value + dir * step));
            onChange(Number(next.toFixed(3)));
          }}
          title="Seret/scroll · Shift halus · Alt+Klik/Klik ganda: reset"
          className="relative w-5 cursor-ns-resize flex items-center justify-center"
          style={{ height, touchAction: 'none' }}
        >
          <div className="w-[3px] h-full bg-[#090A0C] border-x border-[#26282C]" />
          {/* Brushed silver mini fader cap */}
          <div
            className="absolute left-0 right-0 h-[11px] rounded-[1px] border border-[#0B0C0E] shadow-[0_2px_3px_rgba(0,0,0,0.75)] flex items-center"
            style={{
              bottom: `calc(${pct.toFixed(2)}% - ${((pct / 100) * 11).toFixed(2)}px)`,
              background: 'linear-gradient(180deg, #F3F4F6 0%, #B4BAC2 22%, #686D74 42%, #1E2024 46%, #1E2024 54%, #F8FAFC 58%, #CBD0D6 80%, #7C8188 100%)',
            }}
          />
        </div>
      </div>
      {bottomLabel && <span className="text-[9px] text-[#B8BCC4] leading-tight">{bottomLabel}</span>}
      <SliderCalloutBubble
        visible={isDragging}
        anchorRect={anchorRect}
        knobNorm={pct / 100}
        capHeight={11}
        text={topText ?? `${value.toFixed(1)}`}
      />
    </div>
  );
};


interface XAirUpperPanelProps {
  tab: XAirTab;
  channels: ChannelState[];
  selectedChannel: ChannelState;
  nextChannel?: ChannelState;
  isMasterSelected?: boolean;
  master: MasterState;
  channelMeters: Record<string, ChannelMeterData>;
  masterMeter: MasterMeterData;
  prefs: GuiPreferences;
  sofTarget?: SofTarget;
  sampleRate: number;
  micError: string | null;
  mixerScrollRef?: React.RefObject<HTMLDivElement | null>;
  onMixerScroll?: (scrollLeft: number) => void;
  getFftData: (channelId?: string, postEq?: boolean) => Uint8Array | null;
  onSelectChannel: (id: string) => void;
  onSwitchTab?: (tab: XAirTab) => void;
  onToggleStereoLink?: (channelId: string) => void;
  onUpdateChannel: (id: string, patch: Partial<ChannelState>) => void;
  onUpdateMaster: (patch: Partial<MasterState>) => void;
  onUpdatePrefs: (patch: Partial<GuiPreferences>) => void;
  onSelectSource: (source: ChannelSourceType) => void;
  onUploadFile: (file: File) => void;
  onResetClips: () => void;
}

const MixerGainCell: React.FC<{
  channel: ChannelState;
  selected: boolean;
  clipped: boolean;
  peakLevel?: number;
  onChangeGain: (gainDb: number) => void;
  onChangeTrim: (trimDb: number) => void;
  onOpenInput: () => void;
}> = ({ channel, selected, clipped, peakLevel = 0, onChangeGain, onChangeTrim, onOpenInput }) => {
  const dragRef = useRef<{ lastY: number; cur: number } | null>(null);
  const isUsb = channel.sourceType === 'file';
  const curVal = isUsb ? channel.usbTrimDb : channel.gainDb;
  const minVal = isUsb ? -18 : -12;
  const maxVal = isUsb ? 18 : 60;
  const range = maxVal - minVal;
  const gainPct = Math.max(4, Math.min(100, ((curVal - minVal) / range) * 100));
  const zeroPct = ((0 - minVal) / range) * 100;
  const meterPct = Math.max(0, Math.min(100, peakLevel > 0.001 ? ((20 * Math.log10(peakLevel) + 55) / 55) * 100 : 0));
  const meterColor = clipped || peakLevel > 0.92 ? '#EF4444' : peakLevel > 0.6 ? '#F59E0B' : '#22C55E';

  const applyVal = (next: number) => {
    const clamped = Math.max(minVal, Math.min(maxVal, next));
    const snapped = Number((Math.round(clamped * 2) / 2).toFixed(1));
    if (isUsb) onChangeTrim(snapped);
    else onChangeGain(snapped);
  };

  return (
    <div
      title={`${isUsb ? 'USB Trim (-18..+18 dB)' : 'Mic Gain (-12..+60 dB)'} · Seret/scroll · Alt+Klik: 0 dB · Klik ganda: tab Input`}
      onPointerDown={(e) => {
        if (e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          applyVal(0);
          return;
        }
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { lastY: e.clientY, cur: curVal };
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId) || !dragRef.current) return;
        const dy = dragRef.current.lastY - e.clientY;
        const sens = e.shiftKey ? 0.08 : 0.35;
        const next = Math.max(minVal, Math.min(maxVal, dragRef.current.cur + dy * sens));
        dragRef.current = { lastY: e.clientY, cur: next };
        applyVal(next);
      }}
      onPointerUp={(e) => {
        dragRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.deltaY < 0 ? 1 : -1;
        applyVal(curVal + dir * (e.shiftKey ? 0.5 : 1.5));
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpenInput();
      }}
      className="px-[3px] pt-[2px] pb-[2px] border-b border-[#111214] cursor-ns-resize select-none"
      style={{ touchAction: 'none' }}
    >
      <div
        className={`h-[15px] flex items-center justify-center font-mono text-[10px] leading-none rounded-[1px] tabular-nums ${
          clipped
            ? 'bg-[#B91C1C] text-white font-bold'
            : selected
              ? 'bg-[#24E0E8] text-black font-bold'
              : 'bg-[#191B1E] text-[#E5E7EB]'
        }`}
      >
        {curVal >= 0 ? `+${curVal.toFixed(1)}` : curVal.toFixed(1)}
      </div>

      {/* Iconic orange Gain bar OR cyan bipolar USB Trim bar + 0 dB notch + live pre-fader signal strip */}
      <div className="relative h-[14px] mt-[2px] bg-[#0B0C0E] border border-[#2C2E32] overflow-hidden">
        {isUsb ? (
          <div
            className="absolute top-0 bottom-0 transition-[left,width] duration-75"
            style={{
              left: `${Math.min(zeroPct, gainPct)}%`,
              width: `${Math.abs(gainPct - zeroPct)}%`,
              background: 'linear-gradient(180deg, #67E8F9 0%, #24E0E8 55%, #0E7490 100%)',
            }}
          />
        ) : (
          <div
            className="h-full transition-[width] duration-75"
            style={{
              width: `${gainPct}%`,
              background: 'linear-gradient(180deg, #F59E0B 0%, #E68A30 50%, #B45309 100%)',
            }}
          />
        )}
        {/* 0 dB unity notch */}
        <span
          className="absolute top-0 bottom-0 w-px bg-white/35 pointer-events-none"
          style={{ left: `${zeroPct}%` }}
        />
        {/* Live input signal meter line along bottom edge */}
        <div
          className="absolute left-0 bottom-0 h-[2px] transition-[width] duration-75 pointer-events-none"
          style={{ width: `${meterPct}%`, backgroundColor: meterColor }}
        />
        {isUsb && (
          <span className="absolute left-0.5 top-0.5 text-[6px] font-mono font-bold text-[#24E0E8] leading-none pointer-events-none">
            USB
          </span>
        )}
        {channel.autoMix !== 'none' && (
          <span
            className="absolute right-0.5 top-0.5 px-[2px] text-[7px] font-mono font-bold bg-[#143038]/95 text-[#24E0E8] leading-tight"
            title={`Auto Mix ${channel.autoMix}`}
          >
            {channel.autoMix}
          </span>
        )}
      </div>
    </div>
  );
};

const MiniSendBar: React.FC<{
  value: number;
  color: string;
  label: string;
  tapPoint?: SendTapPoint;
  highlighted: boolean;
  onChange: (next: number) => void;
}> = ({ value, color, label, tapPoint, highlighted, onChange }) => {
  const barRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<{ lastX: number; cur: number } | null>(null);

  const setFromClientX = (clientX: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onChange(Number(norm.toFixed(3)));
  };

  return (
    <div
      ref={barRef}
      title={`${label}${tapPoint ? ` (${tapPoint})` : ''}: ${value <= 0.001 ? '-oo' : `${formatDb(positionToDb(value))} dB`} · Seret/scroll · Alt+Klik: reset`}
      onPointerDown={(e) => {
        if (e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          onChange(0);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        if (e.shiftKey) {
          draggingRef.current = { lastX: e.clientX, cur: value };
        } else {
          setFromClientX(e.clientX);
          draggingRef.current = { lastX: e.clientX, cur: value };
        }
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId) || !draggingRef.current) return;
        e.stopPropagation();
        if (e.shiftKey) {
          const dx = e.clientX - draggingRef.current.lastX;
          const next = Math.max(0, Math.min(1, draggingRef.current.cur + dx * 0.004));
          draggingRef.current = { lastX: e.clientX, cur: next };
          onChange(Number(next.toFixed(3)));
        } else {
          setFromClientX(e.clientX);
        }
      }}
      onPointerUp={(e) => {
        draggingRef.current = null;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.deltaY < 0 ? 1 : -1;
        const step = e.shiftKey ? 0.01 : 0.04;
        const next = Math.max(0, Math.min(1, value + dir * step));
        onChange(Number(next.toFixed(3)));
      }}
      className="flex-1 min-h-[5px] bg-[#0D0E10] border overflow-hidden relative cursor-ew-resize"
      style={{ borderColor: highlighted ? color : '#2B2E33', touchAction: 'none' }}
    >
      <div
        className="h-full transition-[width] duration-75 pointer-events-none"
        style={{ width: `${Math.max(0, Math.min(100, value * 100))}%`, backgroundColor: color }}
      />
      {/* Faint 0 dB marker notch at 75% */}
      <span className="absolute top-0 bottom-0 left-[75%] w-px bg-white/15 pointer-events-none" />
    </div>
  );
};

const SideChannelMeter: React.FC<{
  channel: ChannelState;
  meter?: ChannelMeterData;
  isMaster?: boolean;
  master?: MasterState;
  masterMeter?: MasterMeterData;
  mode?: 'in' | 'out';
  onResetClip?: () => void;
}> = ({ channel, meter, isMaster = false, master, masterMeter, mode = 'in', onResetClip }) => {
  const isOut = mode === 'out';
  const faderGain = isMaster
    ? 1
    : isOut
      ? channel.mute || channel.faderDb <= -59.5
        ? 0
        : Math.pow(10, channel.faderDb / 20)
      : 1;
  const effRms = isMaster
    ? Math.max(masterMeter?.rmsL ?? 0, masterMeter?.rmsR ?? 0)
    : (meter?.rms ?? 0) * faderGain;
  const effPeak = isMaster
    ? Math.max(masterMeter?.peakL ?? 0, masterMeter?.peakR ?? 0)
    : (meter?.peak ?? 0) * faderGain;
  const rmsDb = effRms > 0.0001 ? 20 * Math.log10(effRms) : -60;
  const peakDb = effPeak > 0.0001 ? 20 * Math.log10(effPeak) : -60;
  const rmsPct = Math.max(0, Math.min(100, ((rmsDb + 55) / 58) * 100));
  const peakPct = Math.max(0, Math.min(100, ((peakDb + 55) / 58) * 100));
  const isMuted = isMaster ? Boolean(master?.mute) : isOut && channel.mute;
  const clipped = isMaster
    ? Boolean(masterMeter?.clipped)
    : Boolean(meter?.clipped) && (!isOut || (!channel.mute && peakDb > -0.5));

  return (
    <div className="w-[58px] shrink-0 flex flex-col items-center bg-[#181A1C] border border-[#101113] p-1 select-none">
      {isMaster ? (
        isOut ? (
          <div className="w-full h-[28px] mb-1" />
        ) : (
          <div className="w-full h-[28px] bg-[#24E0E8] flex items-center justify-center mb-1 px-0.5 border border-[#24E0E8]">
            <span className="text-xs font-sans font-bold text-black leading-tight">LR</span>
          </div>
        )
      ) : (
        <div className="w-full h-[28px] bg-black flex flex-col items-center justify-center mb-1 px-0.5 border border-[#24272C]">
          {channel.color !== '#222427' && (
            <span className="w-full h-[2px] mb-[1px]" style={{ backgroundColor: channel.color }} />
          )}
          <span className="text-xs font-mono text-[#E5E7EB] truncate max-w-full leading-tight">
            {channel.stripKind === 'input' ? String(channel.index).padStart(2, '0') : channel.name}
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={onResetClip}
        title={clipped ? 'CLIP terdeteksi · Klik untuk reset' : `Indikator Clip (${isMaster ? 'LR' : isOut ? 'OUT' : 'IN'})`}
        className={`w-full h-[4px] mb-1 rounded-[1px] transition-colors ${
          clipped ? 'bg-[#EF4444] shadow-[0_0_6px_rgba(239,68,68,0.85)]' : 'bg-[#261B1D] hover:bg-[#3A2326]'
        }`}
      />
      <div className="relative flex-1 w-full bg-[#121315] border border-[#07080A] flex flex-col justify-between py-1.5 px-1 overflow-hidden">
        {['-5', '-10', '-20', '-30', '-40', '-50'].map((t) => (
          <div key={t} className="flex items-center gap-0.5 z-10 pointer-events-none">
            <span className="font-mono text-[9px] text-[#9CA3AF] w-5 text-right">{t}</span>
            <span className="flex-1 h-px bg-[#4B4E54]/80" />
          </div>
        ))}
        {/* Multi-zone RMS bar */}
        <div
          className="absolute right-1 bottom-1 w-[6px] transition-[height] duration-75 pointer-events-none"
          style={{
            height: `calc(${rmsPct}% - 4px)`,
            background: isOut
              ? 'linear-gradient(0deg, #24E0E8 0%, #22C55E 60%, #E5A924 85%, #EF4444 100%)'
              : 'linear-gradient(0deg, #22C55E 0%, #22C55E 65%, #E5A924 85%, #EF4444 100%)',
          }}
        />
        {/* Peak hold tick */}
        {peakPct > 2 && (
          <div
            className="absolute right-1 w-[6px] h-[2px] pointer-events-none transition-[bottom] duration-75"
            style={{
              bottom: `calc(${peakPct}% + 2px)`,
              backgroundColor: clipped || peakDb > -2 ? '#EF4444' : peakDb > -12 ? '#F59E0B' : '#86EFAC',
            }}
          />
        )}
      </div>
      <div
        className={`text-[10px] font-mono tabular-nums pt-0.5 ${
          isMuted
            ? 'text-[#EF4444] font-bold'
            : clipped
              ? 'text-[#EF4444] font-bold'
              : 'text-[#C5C8CE]'
        }`}
      >
        {isMuted
          ? 'MUTE'
          : peakDb <= -58
            ? '-oo'
            : `${peakDb >= 0 ? '+' : ''}${peakDb.toFixed(0)}`}
      </div>
      <div className={`text-[10px] font-mono leading-tight ${isMaster ? 'text-[#C5C8CE]' : 'text-[#24E0E8]'}`}>
        {isMaster ? 'LR' : isOut ? 'OUT' : 'IN'}
      </div>
    </div>
  );
};

const STORAGE_PANEL_KEY = 'konsol_xair_panel_v4';

interface PersistedPanelState {
  fxSubTab?: 'rack' | 'geq';
  selectedEqBand?: 0 | 1 | 2 | 3;
}

const SC_TYPE_LABELS: Record<number, string> = {
  1: 'LC6',
  2: 'LC12',
  3: 'HC6',
  4: 'HC12',
  5: 'BP W',
  6: 'BP N',
};

function computeAutoCompTimes(ratio: number, mode: 'Comp' | 'Exp' = 'Comp') {
  const safeRatio = Math.max(1, ratio);
  const compAttackMs = mode === 'Exp'
    ? Math.round(Math.max(4, Math.min(35, 18 / (safeRatio * 0.45))))
    : Math.round(Math.max(2, Math.min(40, 24 / (safeRatio * 0.6))));
  const compHoldMs = mode === 'Exp' ? 15 : 10;
  const compReleaseMs = mode === 'Exp'
    ? Math.round(Math.max(100, Math.min(700, 160 + safeRatio * 38)))
    : Math.round(Math.max(80, Math.min(600, 120 + safeRatio * 42)));
  return { compAttackMs, compHoldMs, compReleaseMs };
}

function loadPanelState(): PersistedPanelState {
  try {
    const raw = localStorage.getItem(STORAGE_PANEL_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedPanelState;
  } catch {
    return {};
  }
}

export const XAirUpperPanel: React.FC<XAirUpperPanelProps> = ({
  tab,
  channels,
  selectedChannel,
  nextChannel,
  isMasterSelected = false,
  master,
  channelMeters,
  masterMeter,
  prefs,
  sofTarget = 'main',
  sampleRate,
  micError,
  mixerScrollRef,
  onMixerScroll,
  getFftData,
  onSelectChannel,
  onSwitchTab,
  onToggleStereoLink,
  onUpdateChannel,
  onUpdateMaster,
  onUpdatePrefs,
  onSelectSource,
  onUploadFile,
  onResetClips,
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const initialPanelRef = useRef<PersistedPanelState | null>(null);
  if (initialPanelRef.current === null) {
    initialPanelRef.current = loadPanelState();
  }
  const initPanel = initialPanelRef.current;

  const [fxSubTab, setFxSubTab] = useState<'rack' | 'geq'>(initPanel.fxSubTab === 'geq' ? 'geq' : 'rack');
  const [selectedEqBand, setSelectedEqBand] = useState<0 | 1 | 2 | 3>(
    initPanel.selectedEqBand === 0 || initPanel.selectedEqBand === 1 || initPanel.selectedEqBand === 2 || initPanel.selectedEqBand === 3
      ? initPanel.selectedEqBand
      : 0
  );
  const [clearPeakSeq, setClearPeakSeq] = useState(0);

  useEffect(() => {
    try {
      const payload: PersistedPanelState = {
        fxSubTab,
        selectedEqBand,
      };
      localStorage.setItem(STORAGE_PANEL_KEY, JSON.stringify(payload));
    } catch {
      // ignore storage quota errors
    }
  }, [
    fxSubTab,
    selectedEqBand,
  ]);

  const masterChannelView: ChannelState = {
    ...selectedChannel,
    id: 'master',
    index: 0,
    name: 'LR',
    color: '#24E0E8',
    stripKind: 'aux',
    hpfEnabled: false,
    hpfFreq: 20,
    gateEnabled: false,
    eqBypass: master.eqBypass ?? false,
    eqLowMode: master.eqLowMode ?? 'PEQ',
    eqLowDb: master.eqLowDb ?? 0,
    eqLowFreq: master.eqLowFreq ?? 124.7,
    eqLowQ: master.eqLowQ ?? 2.0,
    eqLowMidMode: master.eqLowMidMode ?? 'PEQ',
    eqLowMidDb: master.eqLowMidDb ?? 0,
    eqLowMidFreq: master.eqLowMidFreq ?? 496.6,
    eqLowMidQ: master.eqLowMidQ ?? 2.0,
    eqHighMidMode: master.eqHighMidMode ?? 'PEQ',
    eqHighMidDb: master.eqHighMidDb ?? 0,
    eqHighMidFreq: master.eqHighMidFreq ?? 1970,
    eqHighMidQ: master.eqHighMidQ ?? 2.0,
    eqHighMode: master.eqHighMode ?? 'HShv',
    eqHighDb: master.eqHighDb ?? 0,
    eqHighFreq: master.eqHighFreq ?? 10020,
    eqHighQ: master.eqHighQ ?? 2.0,
    compEnabled: master.compEnabled ?? false,
    compMode: master.compMode ?? 'Comp',
    compKnee: master.compKnee ?? 1,
    compThresholdDb: master.compThresholdDb ?? -18,
    compRatio: master.compRatio ?? 3.0,
    compMix: master.compMix ?? 100,
    compGainDb: master.compGainDb ?? 0,
    compAttackMs: master.compAttackMs ?? 10,
    compHoldMs: master.compHoldMs ?? 10,
    compReleaseMs: master.compReleaseMs ?? 151,
    compEnvScale: master.compEnvScale ?? 'Log',
    compDetect: master.compDetect ?? 'Peak',
    compAutoTime: master.compAutoTime ?? false,
    compScOn: master.compScOn ?? false,
    compScFreq: master.compScFreq ?? 990,
    compScType: master.compScType ?? 5,
    compScSrc: master.compScSrc ?? 'Self',
    pan: master.pan ?? 0,
    faderDb: master.faderDb,
    mute: master.mute,
    solo: master.solo,
  };

  const targetChannel = isMasterSelected ? masterChannelView : selectedChannel;
  const meter: ChannelMeterData | undefined = isMasterSelected
    ? {
        peak: Math.max(masterMeter.peakL, masterMeter.peakR),
        rms: Math.max(masterMeter.rmsL, masterMeter.rmsR),
        prePeak: Math.max(masterMeter.peakL, masterMeter.peakR),
        preRms: Math.max(masterMeter.rmsL, masterMeter.rmsR),
        clipped: masterMeter.clipped,
        gainReductionDb: masterMeter.gainReductionDb ?? 0,
        gateGrDb: 0,
        autoMixGrDb: 0,
      }
    : channelMeters[selectedChannel.id];
  const livePreDb = meter && meter.prePeak > 0.00005 ? 20 * Math.log10(meter.prePeak) : -96;

  const upd = (patch: Partial<ChannelState>) => {
    if (!isMasterSelected) {
      onUpdateChannel(selectedChannel.id, patch);
      return;
    }
    const mPatch: Partial<MasterState> = {};
    if (patch.eqBypass !== undefined) mPatch.eqBypass = patch.eqBypass;
    if (patch.eqLowMode !== undefined) mPatch.eqLowMode = patch.eqLowMode;
    if (patch.eqLowDb !== undefined) mPatch.eqLowDb = patch.eqLowDb;
    if (patch.eqLowFreq !== undefined) mPatch.eqLowFreq = patch.eqLowFreq;
    if (patch.eqLowQ !== undefined) mPatch.eqLowQ = patch.eqLowQ;
    if (patch.eqLowMidMode !== undefined) mPatch.eqLowMidMode = patch.eqLowMidMode;
    if (patch.eqLowMidDb !== undefined) mPatch.eqLowMidDb = patch.eqLowMidDb;
    if (patch.eqLowMidFreq !== undefined) mPatch.eqLowMidFreq = patch.eqLowMidFreq;
    if (patch.eqLowMidQ !== undefined) mPatch.eqLowMidQ = patch.eqLowMidQ;
    if (patch.eqHighMidMode !== undefined) mPatch.eqHighMidMode = patch.eqHighMidMode;
    if (patch.eqHighMidDb !== undefined) mPatch.eqHighMidDb = patch.eqHighMidDb;
    if (patch.eqHighMidFreq !== undefined) mPatch.eqHighMidFreq = patch.eqHighMidFreq;
    if (patch.eqHighMidQ !== undefined) mPatch.eqHighMidQ = patch.eqHighMidQ;
    if (patch.eqHighMode !== undefined) mPatch.eqHighMode = patch.eqHighMode;
    if (patch.eqHighDb !== undefined) mPatch.eqHighDb = patch.eqHighDb;
    if (patch.eqHighFreq !== undefined) mPatch.eqHighFreq = patch.eqHighFreq;
    if (patch.eqHighQ !== undefined) mPatch.eqHighQ = patch.eqHighQ;
    if (patch.compEnabled !== undefined) mPatch.compEnabled = patch.compEnabled;
    if (patch.compMode !== undefined) mPatch.compMode = patch.compMode;
    if (patch.compKnee !== undefined) mPatch.compKnee = patch.compKnee;
    if (patch.compThresholdDb !== undefined) mPatch.compThresholdDb = patch.compThresholdDb;
    if (patch.compRatio !== undefined) mPatch.compRatio = patch.compRatio;
    if (patch.compMix !== undefined) mPatch.compMix = patch.compMix;
    if (patch.compGainDb !== undefined) mPatch.compGainDb = patch.compGainDb;
    if (patch.compAttackMs !== undefined) mPatch.compAttackMs = patch.compAttackMs;
    if (patch.compHoldMs !== undefined) mPatch.compHoldMs = patch.compHoldMs;
    if (patch.compReleaseMs !== undefined) mPatch.compReleaseMs = patch.compReleaseMs;
    if (patch.compEnvScale !== undefined) mPatch.compEnvScale = patch.compEnvScale;
    if (patch.compDetect !== undefined) mPatch.compDetect = patch.compDetect;
    if (patch.compAutoTime !== undefined) mPatch.compAutoTime = patch.compAutoTime;
    if (patch.compScOn !== undefined) mPatch.compScOn = patch.compScOn;
    if (patch.compScFreq !== undefined) mPatch.compScFreq = patch.compScFreq;
    if (patch.compScType !== undefined) mPatch.compScType = patch.compScType;
    if (patch.compScSrc !== undefined) mPatch.compScSrc = patch.compScSrc;
    if (patch.pan !== undefined) mPatch.pan = patch.pan;
    if (patch.faderDb !== undefined) mPatch.faderDb = patch.faderDb;
    if (patch.mute !== undefined) mPatch.mute = patch.mute;
    if (patch.solo !== undefined) mPatch.solo = patch.solo;
    if (Object.keys(mPatch).length > 0) {
      onUpdateMaster(mPatch);
    }
  };

  const insertSlot = isMasterSelected ? (master.insertSlot ?? 'Off') : (selectedChannel.insertSlot ?? 'Off');
  const defaultInpLbl = `INP ${String(selectedChannel.index).padStart(2, '0')}`;
  const defaultUsbLbl = `USB ${String(selectedChannel.index).padStart(2, '0')}`;
  const analogInputVal = selectedChannel.analogInput ?? defaultInpLbl;
  const usbReturnVal = selectedChannel.usbReturn ?? defaultUsbLbl;

  const isSelectedInput = !isMasterSelected && selectedChannel.stripKind === 'input';
  const isEvenSelected = isSelectedInput && selectedChannel.index % 2 === 0;
  const pairOddSelected = isSelectedInput
    ? (isEvenSelected ? channels.find((c) => c.id === `ch-${selectedChannel.index - 1}`) : selectedChannel)
    : undefined;
  const isSelectedLinked = Boolean(pairOddSelected?.linkedToNext);
  const canLink = isSelectedInput && (isEvenSelected ? Boolean(pairOddSelected) : nextChannel?.stripKind === 'input');
  const defaultSelectedPan = isMasterSelected ? 0 : isSelectedLinked ? (isEvenSelected ? 1 : -1) : 0;

  // --- MIXER OVERVIEW TAB (Matches X-AIR-Edit-Mixer screenshot 1:1 with interactive logic) ---
  if (tab === 'mixer') {
    const channelById = new Map(channels.map((c) => [c.id, c]));
    const bypass = master.fxBypass ?? [false, false, false, false];
    return (
      <div
        ref={mixerScrollRef}
        onScroll={(e) => onMixerScroll?.(e.currentTarget.scrollLeft)}
        className="flex-1 h-full flex items-stretch bg-[#141517] border-b border-[#0B0C0E] overflow-x-auto overflow-y-hidden min-h-0 mixer-scroll"
      >
        {channels.map((ch) => {
          const selected = !isMasterSelected && ch.id === selectedChannel.id;
          const isInput = ch.stripKind === 'input';
          const isAux = ch.stripKind === 'aux';
          const isFx = ch.stripKind === 'fx';
          const chMeter = channelMeters[ch.id];
          const isEven = isInput && ch.index % 2 === 0;
          const pairOdd = isInput ? (isEven ? channelById.get(`ch-${ch.index - 1}`) : ch) : undefined;
          const isLinked = Boolean(pairOdd?.linkedToNext);
          const fxIdx = isFx ? ch.index - 1 : -1;
          const fxBypassed = isFx && Boolean(bypass[fxIdx]);
          const grPct = Math.min(100, Math.abs(chMeter?.gainReductionDb ?? 0) * (100 / 18));

          const openTab = (target: XAirTab) => {
            onSelectChannel(ch.id);
            onSwitchTab?.(target);
          };

          const renderStatusIcons = () => {
            const polarityBtn = (
              <button
                key="pol"
                type="button"
                title="Polarity (Phase Invert)"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateChannel(ch.id, { phaseInvert: !ch.phaseInvert });
                }}
                className={`text-[9px] font-mono leading-none px-0.5 rounded-[1px] transition-colors ${
                  ch.phaseInvert ? 'text-[#24E0E8] font-bold' : 'text-[#686C74] hover:text-[#CBD5E1]'
                }`}
              >
                Ø
              </button>
            );
            const phantomBtn = (
              <button
                key="48v"
                type="button"
                title="Phantom Power +48V"
                onClick={(e) => {
                  e.stopPropagation();
                  onUpdateChannel(ch.id, { phantom48v: !ch.phantom48v });
                }}
                className={`text-[8px] font-mono leading-none px-0.5 rounded-[1px] transition-colors ${
                  ch.phantom48v ? 'text-[#EF4444] font-bold' : 'text-[#686C74] hover:text-[#CBD5E1]'
                }`}
              >
                48
              </button>
            );
            const linkBtn = (
              <button
                key="lnk"
                type="button"
                title={isLinked ? 'Putuskan Stereo Link' : 'Aktifkan Stereo Link (pasangan ganjil-genap)'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStereoLink?.(ch.id);
                }}
                className={`text-[10px] font-mono leading-none px-0.5 rounded-[1px] transition-colors ${
                  isLinked ? 'text-[#24E0E8] font-bold' : 'text-[#686C74] hover:text-[#CBD5E1]'
                }`}
              >
                ∞
              </button>
            );

            // Mirror odd/even icons matching X-AIR-Edit-Mixer screenshot: odd = Ø 48 ∞, even = ∞ 48 Ø
            return (
              <div className="relative flex items-center justify-between px-1 py-[2px] border-b border-[#111214] bg-[#1A1C1F]">
                {/* Glowing cyan bridge linking paired stereo channels across strip border */}
                {isLinked && !isEven && (
                  <span className="absolute right-0 top-1/2 -translate-y-1/2 w-[5px] h-[2px] bg-[#24E0E8] z-20 pointer-events-none" />
                )}
                {isLinked && isEven && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[5px] h-[2px] bg-[#24E0E8] z-20 pointer-events-none" />
                )}
                {isEven ? (
                  <>
                    {linkBtn}
                    {phantomBtn}
                    {polarityBtn}
                  </>
                ) : (
                  <>
                    {polarityBtn}
                    {phantomBtn}
                    {linkBtn}
                  </>
                )}
              </div>
            );
          };

          const fxShortNames = [0, 1, 2, 3].map((i) => getFxDef(master.fxTypes?.[i], i).shortName);

          return (
            <div
              key={ch.id}
              onMouseDown={() => onSelectChannel(ch.id)}
              className={`relative flex-1 min-w-[44px] flex flex-col border-r border-[#0E0F11] bg-[#1D1F22] ${
                selected ? 'shadow-[inset_1px_0_0_#24E0E8,inset_-1px_0_0_#24E0E8,inset_0_1px_0_#24E0E8] z-10' : ''
              }`}
            >
              {/* Top scribble color accent bar overlay so neighboring channels stay pixel-aligned */}
              {isInput && ch.color !== '#222427' && (
                <div className="absolute top-0 inset-x-0 h-[2px] z-10 pointer-events-none" style={{ backgroundColor: ch.color }} />
              )}

              {/* Gain Block (Inputs 01-16 + Aux, matching screenshot) */}
              {isInput || isAux ? (
                <MixerGainCell
                  channel={ch}
                  selected={selected}
                  clipped={Boolean(chMeter?.clipped)}
                  peakLevel={chMeter?.peak ?? 0}
                  onChangeGain={(gainDb) => onUpdateChannel(ch.id, { gainDb })}
                  onChangeTrim={(usbTrimDb) => onUpdateChannel(ch.id, { usbTrimDb })}
                  onOpenInput={() => openTab('input')}
                />
              ) : (
                <div
                  title="Klik ganda: buka tab FX"
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    openTab('fx');
                  }}
                  className="h-[35px] border-b border-[#111214] bg-[#17191B] flex flex-col items-center justify-center gap-0.5"
                >
                  <button
                    type="button"
                    title="Aktif/Bypass Slot FX"
                    onClick={(e) => {
                      e.stopPropagation();
                      const next = [...bypass] as [boolean, boolean, boolean, boolean];
                      next[fxIdx] = !next[fxIdx];
                      onUpdateMaster({ fxBypass: next });
                    }}
                    className={`px-1.5 py-[1px] text-[8px] font-mono rounded-[1px] border ${
                      fxBypassed
                        ? 'bg-[#2A2C30] border-[#444] text-[#6B7280]'
                        : 'bg-[#14304C] border-[#2B8CE8] text-[#93C5FD]'
                    }`}
                  >
                    {fxBypassed ? 'BYP' : 'ON'}
                  </button>
                  <span className="text-[7px] text-[#8C9098] font-mono leading-none">
                    {fxShortNames[fxIdx] ?? 'FX'}
                  </span>
                </div>
              )}

              {/* Mirrored Polarity / 48V / StereoLink Row (01-16 only) */}
              {isInput ? (
                renderStatusIcons()
              ) : (
                <div className="h-[17px] border-b border-[#111214] bg-[#181A1C] flex items-center justify-center gap-1">
                  <span className="text-[7px] font-mono text-[#8C9098]">
                    {isAux ? 'AUX' : `FX${fxIdx + 1}`}
                  </span>
                  {ch.dcaGroups.length > 0 && (
                    <span className="text-[7px] font-mono text-[#24E0E8]">D{ch.dcaGroups.join('')}</span>
                  )}
                </div>
              )}

              {/* Interactive Mini Sends Stack: Bus 1-6 (yellow) + FX 1-4 (blue), or Return status for Aux/FX */}
              <div
                title={
                  isInput
                    ? 'Seret horizontal bar send · Klik ganda area kosong: tab Sends'
                    : isFx
                      ? 'Klik ganda: buka Rack FX'
                      : 'Aux Return Stereo'
                }
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  openTab(isInput ? 'sends' : isFx ? 'fx' : 'input');
                }}
                className="flex-1 min-h-[58px] flex flex-col justify-stretch bg-[#181A1C] border-b border-[#111214] px-[2px] py-[2px] gap-[1.5px]"
              >
                {isInput ? (
                  <>
                    {ch.busSends.map((val, i) => (
                      <MiniSendBar
                        key={`b${i}`}
                        value={val}
                        color="#E5D229"
                        label={`Bus ${i + 1}`}
                        tapPoint={master.busTaps[i]}
                        highlighted={sofTarget === `bus${i + 1}`}
                        onChange={(v) => {
                          const next = [...ch.busSends] as [number, number, number, number, number, number];
                          next[i] = v;
                          onUpdateChannel(ch.id, { busSends: next });
                        }}
                      />
                    ))}
                    <div className="h-[1px] bg-[#2D3036] my-[1px]" />
                    {ch.fxSends.map((val, i) => (
                      <MiniSendBar
                        key={`f${i}`}
                        value={val}
                        color="#2B8CE8"
                        label={`FX ${i + 1}`}
                        tapPoint={master.fxTaps[i]}
                        highlighted={sofTarget === `fx${i + 1}`}
                        onChange={(v) => {
                          const next = [...ch.fxSends] as [number, number, number, number];
                          next[i] = v;
                          onUpdateChannel(ch.id, { fxSends: next });
                        }}
                      />
                    ))}
                  </>
                ) : isFx ? (
                  <div className="flex-1 flex flex-col justify-between p-1 bg-[#141619] border border-[#22252A] text-center cursor-pointer">
                    <span className="text-[7px] font-mono text-[#93C5FD] leading-tight">
                      {fxIdx === 0
                        ? `${master.reverbDecay.toFixed(1)}s`
                        : fxIdx === 1
                          ? `${Math.round(master.delayTimeMs)}ms`
                          : fxIdx === 2
                            ? `${master.chorusRate.toFixed(1)}Hz`
                            : `${master.roomSize.toFixed(1)}s`}
                    </span>
                    <div className="flex-1 my-1 w-2 mx-auto bg-[#0B0C0E] border border-[#25282D] relative overflow-hidden">
                      <div
                        className="absolute bottom-0 inset-x-0 bg-[#24E0E8] transition-[height] duration-75"
                        style={{ width: '100%', height: `${Math.min(100, (chMeter?.peak ?? 0) * 140)}%` }}
                      />
                    </div>
                    <span className="text-[7px] font-mono text-[#6B7280] leading-tight">
                      {fxIdx === 0
                        ? `${Math.round(master.reverbMix * 100)}%`
                        : fxIdx === 1
                          ? `${Math.round(master.delayFeedback * 100)}%`
                          : fxIdx === 2
                            ? `${Math.round(master.chorusDepth * 100)}%`
                            : `${Math.round(master.roomDamp * 100)}%`}
                    </span>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center gap-1 p-1 bg-[#141619] border border-[#22252A] text-center">
                    <span className="text-[8px] font-mono text-[#FCA5A5]">LINE IN</span>
                    <span className="text-[7px] font-mono text-[#8C9098]">
                      {ch.sourceType === 'file' ? 'USB' : ch.sourceType === 'mic' ? 'MIC' : '17/18'}
                    </span>
                  </div>
                )}
              </div>

              {/* Gate mini curve (01-16 only) */}
              <div
                title={isInput ? 'Klik: buka tab Gate · Klik titik: on/off' : undefined}
                onClick={(e) => {
                  if (!isInput) return;
                  e.stopPropagation();
                  openTab('gate');
                }}
                className={`relative p-[2px] border-b border-[#111214] bg-[#181A1C] h-[28px] transition-colors ${
                  isInput ? 'cursor-pointer hover:bg-[#1F272B]' : ''
                }`}
              >
                {isInput ? (
                  <>
                    <TransferCurve
                      mode="gate"
                      gateMode={ch.gateMode}
                      thresholdDb={ch.gateThresholdDb}
                      ratio={4}
                      rangeDb={ch.gateRangeDb}
                      active={ch.gateEnabled}
                      compact
                    />
                    <button
                      type="button"
                      title={ch.gateEnabled ? 'Nonaktifkan Gate' : 'Aktifkan Gate'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateChannel(ch.id, { gateEnabled: !ch.gateEnabled });
                      }}
                      className={`absolute top-1 right-1 w-[6px] h-[6px] rounded-full border ${
                        ch.gateEnabled ? 'bg-[#24E0E8] border-[#67E8F9]' : 'bg-[#25272B] border-[#555]'
                      }`}
                    />
                    {ch.gateEnabled && (
                      <span
                        title={
                          (chMeter && chMeter.rms > 0.0001 ? 20 * Math.log10(chMeter.rms) : -80) >= ch.gateThresholdDb
                            ? 'Gate terbuka'
                            : 'Gate menutup sinyal'
                        }
                        className={`absolute top-1 left-1 w-[5px] h-[5px] rounded-full ${
                          (chMeter && chMeter.rms > 0.0001 ? 20 * Math.log10(chMeter.rms) : -80) >= ch.gateThresholdDb
                            ? 'bg-[#22C55E]'
                            : 'bg-[#EF4444]/80'
                        }`}
                      />
                    )}
                  </>
                ) : (
                  <div className="w-full h-full bg-[#15171A]" />
                )}
              </div>

              {/* Iconic Cyan-Bordered Mini EQ Curve (01-16 only) */}
              <div
                title={isInput ? 'Klik: buka tab EQ' : undefined}
                onClick={(e) => {
                  if (!isInput) return;
                  e.stopPropagation();
                  openTab('eq');
                }}
                className={`relative h-[32px] p-[2px] border-b border-[#111214] transition-colors ${
                  isInput ? 'bg-[#101214] cursor-pointer hover:bg-[#192429]' : 'bg-[#15171A]'
                }`}
              >
                {isInput && (
                  <div
                    className={`relative w-full h-full border ${
                      ch.eqBypass ? 'border-[#3E4A4D] opacity-60' : 'border-[#24E0E8]'
                    } overflow-hidden`}
                  >
                    <EqGraphCanvas
                      channel={ch}
                      getFftData={() => null}
                      showRta={false}
                      rtaPostEq
                      onChangeChannel={() => {}}
                      compact
                    />
                    {ch.hpfEnabled && (
                      <span
                        title={`Low Cut aktif (${Math.round(ch.hpfFreq)} Hz)`}
                        className="absolute top-[1px] left-[2px] font-mono text-[6px] font-bold text-[#24E0E8] bg-[#07080A]/80 px-[1px] leading-none pointer-events-none"
                      >
                        LC
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Compressor mini curve + live GR meter strip (01-16 only) */}
              <div
                title={isInput ? 'Klik: buka tab Comp · Klik titik: on/off' : undefined}
                onClick={(e) => {
                  if (!isInput) return;
                  e.stopPropagation();
                  openTab('comp');
                }}
                className={`relative p-[2px] border-b border-[#111214] bg-[#181A1C] h-[28px] transition-colors ${
                  isInput ? 'cursor-pointer hover:bg-[#1F272B]' : ''
                }`}
              >
                {isInput ? (
                  <>
                    <TransferCurve
                      mode="comp"
                      thresholdDb={ch.compThresholdDb}
                      ratio={ch.compRatio}
                      active={ch.compEnabled}
                      compact
                    />
                    {grPct > 1 && (
                      <>
                        <div
                          className="absolute top-[2px] right-[2px] w-[3px] bg-[#F59E0B] pointer-events-none transition-[height] duration-75"
                          style={{ height: `${Math.min(30, (grPct / 100) * 30)}px` }}
                        />
                        <span className="absolute bottom-[3px] left-[4px] font-mono text-[7px] font-bold text-[#F59E0B] bg-[#090A0C]/85 px-[1px] leading-none pointer-events-none tabular-nums">
                          {Math.abs(chMeter?.gainReductionDb ?? 0).toFixed(1)}
                        </span>
                      </>
                    )}
                    <button
                      type="button"
                      title={ch.compEnabled ? 'Nonaktifkan Comp' : 'Aktifkan Comp'}
                      onClick={(e) => {
                        e.stopPropagation();
                        onUpdateChannel(ch.id, { compEnabled: !ch.compEnabled });
                      }}
                      className={`absolute top-1 right-1 w-[6px] h-[6px] rounded-full border ${
                        ch.compEnabled ? 'bg-[#24E0E8] border-[#67E8F9]' : 'bg-[#25272B] border-[#555]'
                      }`}
                    />
                  </>
                ) : (
                  <div className="w-full h-full bg-[#15171A]" />
                )}
              </div>

              {/* Pan Bowtie (Double-click resets: mono 0, stereo link -100/+100) */}
              <div className="p-[2px] bg-[#181A1C]">
                <PanBowtie
                  pan={ch.pan}
                  defaultPan={isLinked ? (isEven ? 1 : -1) : 0}
                  onChange={(pan) => onUpdateChannel(ch.id, { pan })}
                  compact
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex-1 h-full flex items-stretch gap-1.5 bg-[#36383B] p-1.5 border-b border-[#111214] min-h-0 overflow-hidden">
      <SideChannelMeter
        channel={targetChannel}
        meter={meter}
        isMaster={isMasterSelected}
        master={master}
        masterMeter={masterMeter}
        mode="in"
        onResetClip={onResetClips}
      />

      <div className="flex-1 min-w-0 bg-[#111214] border border-[#1E2023] p-1.5 overflow-auto flex">
        {/* CHANNEL OVERVIEW TAB (Matches X-AIR-Edit-Channel & Master LR proportions) */}
        {tab === 'channel' && isMasterSelected && (
          <div className="flex items-stretch justify-between gap-4 w-full min-h-full px-4 py-2">
            {/* Channel Input (Master LR only displays FX Insert) */}
            <div className="flex flex-col justify-between min-w-[160px] pr-4 py-0.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('input')}
                title="Buka tab Input"
                className="text-xs font-semibold tracking-wide text-[#D1D5DB] hover:text-[#24E0E8] bg-[#191B1F] border border-[#282B31] rounded-[2px] py-1 px-2 text-center transition-colors"
              >
                Channel Input
              </button>
              <div className="flex items-center justify-center gap-2 my-auto">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateMaster({
                      insertSlot: insertSlot === 'Off' ? 'FX 1' : 'Off',
                    })
                  }
                  className={`px-2.5 py-1 text-[11px] font-mono border rounded-[2px] ${
                    insertSlot !== 'Off' ? 'bg-[#2B8CE8] border-[#60A5FA] text-white' : 'bg-[#232528] border-[#4A4E55] text-[#9CA3AF]'
                  }`}
                >
                  FX
                </button>
                <select
                  value={insertSlot}
                  onChange={(e) => onUpdateMaster({ insertSlot: e.target.value })}
                  className="w-[96px] bg-[#1A1C1F] border border-[#3E4146] text-xs text-white px-2.5 py-1.5 rounded-[2px] outline-none"
                >
                  <option value="Off">Off</option>
                  <option value="FX 1">FX 1</option>
                  <option value="FX 2">FX 2</option>
                  <option value="FX 3">FX 3</option>
                  <option value="FX 4">FX 4</option>
                </select>
              </div>
              <div className="h-[18px]" />
            </div>

            {/* Empty Noise Gate column spacer matching X-AIR Edit Master LR screenshot */}
            <div className="hidden lg:block flex-1 max-w-[160px]" />

            {/* Equalizer (Master LR 4-Band PEQ without Low Cut) */}
            <div className="flex flex-col justify-start flex-[1.4] min-w-[230px] max-w-[340px] px-3 py-0.5 gap-2.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('eq')}
                title="Buka tab EQ Master LR"
                className="text-xs font-semibold tracking-wide text-[#D1D5DB] hover:text-[#24E0E8] bg-[#191B1F] border border-[#282B31] rounded-[2px] py-1 px-2 text-center transition-colors"
              >
                Equalizer
              </button>
              <div
                onClick={() => onSwitchTab?.('eq')}
                title="Klik: buka tab EQ Master LR"
                className="flex-1 min-h-[126px] cursor-pointer hover:opacity-90"
              >
                <EqGraphCanvas
                  channel={targetChannel}
                  getFftData={() => getFftData(undefined, prefs.rtaPostEq)}
                  showRta={prefs.rtaOverlayOnEq}
                  rtaPostEq={prefs.rtaPostEq}
                  rtaMode={prefs.rtaMode ?? (prefs.rtaSpecMode ? 'spec' : 'bar')}
                  rtaResolution={prefs.rtaResolution ?? '100'}
                  rtaDecay={prefs.rtaDecay ?? 'med'}
                  rtaPeakHold={prefs.rtaPeakHold ?? true}
                  rtaGainDb={prefs.rtaGainDb ?? 0}
                  rtaColorMode={prefs.rtaColorMode ?? 'thermal'}
                  rtaEqFill={prefs.rtaEqFill ?? true}
                  onChangeChannel={upd}
                  compact
                />
              </div>
              <button
                type="button"
                onClick={() => upd({ eqBypass: !targetChannel.eqBypass })}
                className={`py-2 text-xs font-semibold rounded-[2px] border shrink-0 ${
                  !targetChannel.eqBypass
                    ? 'bg-[#35383D] border-[#24E0E8] text-[#E5E7EB]'
                    : 'bg-[#26282C] border-[#111] text-[#9CA3AF]'
                }`}
              >
                Equalizer
              </button>
            </div>

            {/* Compressor (Master LR Dynamics) */}
            <div className="flex flex-col justify-between min-w-[190px] px-3 py-0.5 gap-2">
              <button
                type="button"
                onClick={() => onSwitchTab?.('comp')}
                title="Buka tab Comp Master LR"
                className="text-sm font-semibold text-[#D1D5DB] hover:text-[#24E0E8] text-center transition-colors pb-0.5"
              >
                Compressor
              </button>
              <div
                onClick={() => onSwitchTab?.('comp')}
                title="Klik: buka tab Comp Master LR"
                className="cursor-pointer hover:opacity-90"
              >
                <TransferCurve
                  mode="comp"
                  compMode={targetChannel.compMode}
                  knee={targetChannel.compKnee}
                  thresholdDb={targetChannel.compThresholdDb}
                  ratio={targetChannel.compRatio}
                  active={targetChannel.compEnabled}
                  height={106}
                />
              </div>
              <button
                type="button"
                onClick={() => upd({ compEnabled: !targetChannel.compEnabled })}
                className={`py-2 text-xs font-semibold rounded-[2px] border ${
                  targetChannel.compEnabled
                    ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                    : 'bg-[#45484D] border-[#111] text-white'
                }`}
              >
                Compressor
              </button>
              <div className="flex items-end justify-center gap-3.5 pt-0.5">
                <MiniSendFader
                  value={targetChannel.compThresholdDb}
                  min={-60}
                  max={0}
                  defaultValue={-18}
                  height={102}
                  topText={`${targetChannel.compThresholdDb.toFixed(0)} dB`}
                  bottomLabel="Threshold"
                  ticks={[
                    { label: '-10', pct: 83 },
                    { label: '-20', pct: 66 },
                    { label: '-30', pct: 50 },
                    { label: '-40', pct: 33 },
                    { label: '-60', pct: 0 },
                  ]}
                  onChange={(v) => upd({ compThresholdDb: v })}
                />
                <div className="flex flex-col items-center gap-0.5">
                  <span className="font-mono text-[10px] text-[#F5A623] tabular-nums">
                    {Math.abs(meter?.gainReductionDb ?? 0).toFixed(1)}
                  </span>
                  <div className="relative flex flex-col justify-between items-end pr-0.5 h-[102px] w-8 overflow-hidden">
                    <div
                      className="absolute top-0 left-0 right-3.5 bg-[#F5A623]/80 transition-[height] duration-75"
                      style={{ height: `${Math.min(100, Math.abs(meter?.gainReductionDb ?? 0) * (100 / 18))}%` }}
                    />
                    {['3', '6', '9', '12', '15', '18'].map((t) => (
                      <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                        <span className="flex-1 h-px bg-[#4B4E54]" />
                        <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-[10px] text-[#B8BCC4]">GR</span>
                </div>
              </div>
            </div>

            {/* Empty Aux Bus & Effect Sends spacer matching X-AIR Edit Master LR screenshot */}
            <div className="hidden lg:block flex-1 max-w-[180px]" />

            {/* Main Out (Balance + dimmed group headers matching X-AIR Edit Master LR screenshot) */}
            <div className="flex flex-col justify-between min-w-[165px] items-center gap-2 py-0.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('main')}
                title="Buka tab Main LR"
                className="w-full text-sm font-semibold text-[#D1D5DB] hover:text-[#24E0E8] text-center transition-colors pb-0.5"
              >
                Main Out
              </button>
              <div className="w-full flex flex-col items-center gap-1.5 my-auto">
                <span className="text-xs text-[#D1D5DB]">Balance</span>
                <span className="min-w-[68px] text-center font-mono text-xs text-[#E5E7EB] bg-[#16181A] border border-[#24E0E8] px-3 py-1 tabular-nums">
                  {formatPan(targetChannel.pan)}
                </span>
                <PanBowtie pan={targetChannel.pan} defaultPan={0} onChange={(pan) => upd({ pan })} />
              </div>
              <div className="flex flex-col items-center gap-3 pb-2 text-xs font-semibold text-[#9CA3AF]/85">
                <span>Auto Mix</span>
                <span>DCA Groups</span>
                <span>Mute Groups</span>
              </div>
            </div>
          </div>
        )}

        {tab === 'channel' && !isMasterSelected && (
          <div className="flex items-stretch justify-between gap-3.5 w-full min-h-full px-3 py-1.5">
            {/* Channel Input */}
            <div className="flex flex-col justify-between min-w-[152px] border-r border-[#1F2227] pr-3.5 gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('input')}
                title="Buka tab Input"
                className="text-xs font-semibold tracking-wide text-[#D1D5DB] hover:text-[#24E0E8] bg-[#191B1F] border border-[#282B31] rounded-[2px] py-1 px-2 text-center transition-colors"
              >
                Channel Input
              </button>
              <div className="flex flex-col gap-1.5 my-1">
                <div className="flex items-center justify-between text-[11px] text-[#9CA3AF]">
                  <span>Return</span>
                  <button
                    type="button"
                    onClick={() => onSelectSource(selectedChannel.sourceType === 'file' ? 'synth' : 'file')}
                    title={selectedChannel.sourceType === 'file' ? `Sumber File: ${selectedChannel.fileName ?? 'USB Audio'}` : 'Alihkan ke USB Return'}
                    className="rounded-[2px] overflow-hidden border border-[#141618] hover:border-[#24E0E8]/70 transition-colors"
                  >
                    <img
                      src={selectedChannel.sourceType === 'file' ? XAIR_STRIP_ICONS.usb.on : XAIR_STRIP_ICONS.usb.off}
                      alt="USB"
                      draggable={false}
                      className="w-[26px] h-[20px] object-contain pointer-events-none block"
                    />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => upd({ phantom48v: !selectedChannel.phantom48v })}
                  className={`flex items-center justify-between text-[11px] hover:text-white ${selectedChannel.phantom48v ? 'text-[#EF4444]' : 'text-[#9CA3AF]'}`}
                >
                  <span className="flex items-center gap-2">
                    <img
                      src={selectedChannel.phantom48v ? XAIR_STRIP_ICONS.phantom48v.on : XAIR_STRIP_ICONS.phantom48v.off}
                      alt="48V"
                      draggable={false}
                      className="w-[26px] h-[20px] object-contain pointer-events-none rounded-[1px]"
                    />
                    Phantom
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full ${selectedChannel.phantom48v ? 'bg-[#EF4444] shadow-[0_0_5px_#EF4444]' : 'bg-[#2C2E33]'}`} />
                </button>
                <button
                  type="button"
                  onClick={() => upd({ phaseInvert: !selectedChannel.phaseInvert })}
                  className={`flex items-center justify-between text-[11px] hover:text-white ${selectedChannel.phaseInvert ? 'text-[#24E0E8]' : 'text-[#9CA3AF]'}`}
                >
                  <span className="flex items-center gap-2">
                    <img
                      src={selectedChannel.phaseInvert ? XAIR_STRIP_ICONS.phase.on : XAIR_STRIP_ICONS.phase.off}
                      alt="Ø"
                      draggable={false}
                      className="w-[26px] h-[20px] object-contain pointer-events-none rounded-[1px]"
                    />
                    Polarity
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full ${selectedChannel.phaseInvert ? 'bg-[#24E0E8] shadow-[0_0_5px_#24E0E8]' : 'bg-[#2C2E33]'}`} />
                </button>
                <button
                  type="button"
                  disabled={!canLink}
                  onClick={() => onToggleStereoLink?.(selectedChannel.id)}
                  className={`flex items-center justify-between text-[11px] ${isSelectedLinked ? 'text-[#24E0E8]' : 'text-[#9CA3AF]'} ${canLink ? 'hover:text-white' : 'opacity-45'}`}
                >
                  <span className="flex items-center gap-2">
                    <img
                      src={isSelectedLinked ? XAIR_STRIP_ICONS.link.on : XAIR_STRIP_ICONS.link.off}
                      alt="Link"
                      draggable={false}
                      className="w-[26px] h-[20px] object-contain pointer-events-none rounded-[1px]"
                    />
                    StereoLink
                  </span>
                  <span className={`w-1.5 h-1.5 rounded-full ${isSelectedLinked ? 'bg-[#24E0E8] shadow-[0_0_5px_#24E0E8]' : 'bg-[#2C2E33]'}`} />
                </button>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => upd({ insertSlot: insertSlot === 'Off' ? 'FX 1' : 'Off' })}
                    title="Aktif/nonaktifkan Insert FX"
                    className="shrink-0 rounded-[2px] overflow-hidden border border-[#141618] hover:border-[#24E0E8]/70"
                  >
                    <img
                      src={insertSlot !== 'Off' ? XAIR_STRIP_ICONS.fxInsert.on : XAIR_STRIP_ICONS.fxInsert.off}
                      alt="FX"
                      draggable={false}
                      className="w-[26px] h-[22px] object-contain pointer-events-none block"
                    />
                  </button>
                  <select
                    value={insertSlot}
                    onChange={(e) => upd({ insertSlot: e.target.value })}
                    className="flex-1 min-w-0 bg-[#1A1C1F] border border-[#3E4146] text-[10.5px] text-white px-1.5 py-1 rounded-[2px] outline-none"
                  >
                    <option value="Off">Off</option>
                    {[0, 1, 2, 3].map((i) => (
                      <option key={i} value={`FX ${i + 1}`}>
                        FX {i + 1} · {getFxDef(master.fxTypes?.[i], i).shortName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-center gap-3 pt-0.5">
                <XAirBarSlider
                  label="Mic Gain"
                  valueText={`${selectedChannel.gainDb >= 0 ? '+' : ''}${selectedChannel.gainDb.toFixed(1)}`}
                  tooltipText={`${selectedChannel.gainDb >= 0 ? '+' : ''}${selectedChannel.gainDb.toFixed(1)} dB`}
                  height={98}
                  width={24}
                  value={selectedChannel.gainDb}
                  min={-12}
                  max={60}
                  defaultValue={0}
                  step={0.5}
                  ticks={['60', '48', '36', '24', '12', '-12']}
                  onChange={(v) => upd({ gainDb: v })}
                />
                <XAirBarSlider
                  label="USB Trim"
                  valueText={`${selectedChannel.usbTrimDb >= 0 ? '+' : ''}${selectedChannel.usbTrimDb.toFixed(1)}`}
                  tooltipText={`${selectedChannel.usbTrimDb >= 0 ? '+' : ''}${selectedChannel.usbTrimDb.toFixed(1)} dB`}
                  height={98}
                  width={24}
                  value={selectedChannel.usbTrimDb}
                  min={-18}
                  max={18}
                  defaultValue={0}
                  step={0.5}
                  bipolar
                  ticks={['18', '12', '+6', '-6', '-12', '-18']}
                  onChange={(v) => upd({ usbTrimDb: v })}
                />
              </div>
            </div>

            {/* Noise Gate */}
            <div className="flex flex-col justify-between min-w-[158px] border-r border-[#1F2227] pr-3.5 gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('gate')}
                title="Buka tab Gate"
                className="text-xs font-semibold tracking-wide text-[#D1D5DB] hover:text-[#24E0E8] bg-[#191B1F] border border-[#282B31] rounded-[2px] py-1 px-2 text-center transition-colors"
              >
                Noise Gate
              </button>
              <div
                onClick={() => onSwitchTab?.('gate')}
                title="Klik: buka tab Gate"
                className="cursor-pointer hover:opacity-90"
              >
                <TransferCurve
                  mode="gate"
                  gateMode={selectedChannel.gateMode}
                  thresholdDb={selectedChannel.gateThresholdDb}
                  ratio={4}
                  rangeDb={selectedChannel.gateRangeDb}
                  inputDb={livePreDb}
                  active={selectedChannel.gateEnabled}
                  height={96}
                />
              </div>
              <button
                type="button"
                onClick={() => upd({ gateEnabled: !selectedChannel.gateEnabled })}
                className={`py-1.5 px-2 text-[11px] font-semibold rounded-[2px] border flex items-center justify-between ${
                  selectedChannel.gateEnabled
                    ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                    : 'bg-[#3C3F44] border-[#111] text-white'
                }`}
              >
                <span>Noise Gate</span>
                <span className={`font-mono text-[9px] px-1 rounded-[1px] ${selectedChannel.gateEnabled ? 'bg-black/20 text-black' : 'bg-[#1D1F22] text-[#9CA3AF]'}`}>
                  {selectedChannel.gateMode}
                </span>
              </button>
              <div className="flex items-end justify-center gap-3 pt-0.5">
                <MiniSendFader
                  value={selectedChannel.gateThresholdDb}
                  min={-80}
                  max={0}
                  defaultValue={-60}
                  height={98}
                  topText={`${selectedChannel.gateThresholdDb.toFixed(0)} dB`}
                  bottomLabel="Threshold"
                  ticks={[
                    { label: '-10', pct: 87.5 },
                    { label: '-30', pct: 62.5 },
                    { label: '-50', pct: 37.5 },
                    { label: '-70', pct: 12.5 },
                  ]}
                  onChange={(v) => upd({ gateThresholdDb: v })}
                />
                <div className="flex flex-col items-center gap-0.5">
                  <span className="font-mono text-[10px] text-[#EF4444] tabular-nums">
                    {Math.abs(meter?.gateGrDb ?? 0).toFixed(1)}
                  </span>
                  <div className="relative flex flex-col justify-between items-end pr-0.5 h-[98px] w-8 overflow-hidden">
                    <div
                      className="absolute top-0 left-0 right-3.5 bg-[#EF4444]/80 transition-[height] duration-75"
                      style={{ height: `${Math.min(100, Math.abs(meter?.gateGrDb ?? 0) * (100 / 60))}%` }}
                    />
                    {['10', '20', '30', '40', '50', '60'].map((t) => (
                      <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                        <span className="flex-1 h-px bg-[#4B4E54]" />
                        <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-[10px] text-[#B8BCC4]">GR</span>
                </div>
              </div>
            </div>

            {/* Equalizer */}
            <div className="flex flex-col justify-between flex-1 min-w-[220px] border-r border-[#1F2227] pr-3.5 gap-2">
              <button
                type="button"
                onClick={() => onSwitchTab?.('eq')}
                title="Buka tab EQ"
                className="text-xs font-semibold tracking-wide text-[#D1D5DB] hover:text-[#24E0E8] bg-[#191B1F] border border-[#282B31] rounded-[2px] py-1 px-2 text-center transition-colors"
              >
                Equalizer
              </button>
              <div
                onClick={() => onSwitchTab?.('eq')}
                title="Klik: buka tab EQ"
                className="flex-1 min-h-[112px] cursor-pointer hover:opacity-90"
              >
                <EqGraphCanvas
                  channel={selectedChannel}
                  getFftData={() =>
                    getFftData(prefs.rtaSource === 'master' ? undefined : selectedChannel.id, prefs.rtaPostEq)
                  }
                  showRta={prefs.rtaOverlayOnEq}
                  rtaPostEq={prefs.rtaPostEq}
                  rtaMode={prefs.rtaMode ?? (prefs.rtaSpecMode ? 'spec' : 'bar')}
                  rtaResolution={prefs.rtaResolution ?? '100'}
                  rtaDecay={prefs.rtaDecay ?? 'med'}
                  rtaPeakHold={prefs.rtaPeakHold ?? true}
                  rtaGainDb={prefs.rtaGainDb ?? 0}
                  rtaColorMode={prefs.rtaColorMode ?? 'thermal'}
                  rtaEqFill={prefs.rtaEqFill ?? true}
                  onChangeChannel={upd}
                  compact
                />
              </div>
              <button
                type="button"
                onClick={() => upd({ eqBypass: !selectedChannel.eqBypass })}
                className={`py-1.5 text-[11px] font-semibold rounded-[2px] border shrink-0 ${
                  !selectedChannel.eqBypass
                    ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                    : 'bg-[#3C3F44] border-[#111] text-white'
                }`}
              >
                Equalizer
              </button>
              <div className="flex items-center justify-center gap-4 pt-0.5 shrink-0">
                <div className="flex flex-col items-center gap-2">
                  <button
                    type="button"
                    onClick={() => upd({ hpfEnabled: !selectedChannel.hpfEnabled })}
                    className={`flex items-center gap-2 px-2 py-1 text-[11px] border rounded-[2px] ${
                      selectedChannel.hpfEnabled ? 'bg-[#143038] border-[#24E0E8] text-[#24E0E8] font-semibold' : 'bg-[#2A2C30] border-[#4A4E55] text-[#9CA3AF]'
                    }`}
                  >
                    <img
                      src={selectedChannel.hpfEnabled ? XAIR_STRIP_ICONS.lowCut.on : XAIR_STRIP_ICONS.lowCut.off}
                      alt=""
                      draggable={false}
                      className="w-[20px] h-[16px] object-contain pointer-events-none"
                    />
                    Low Cut
                  </button>
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[10px] font-mono">
                    {(
                      [
                        { idx: 0 as const, label: 'L', val: selectedChannel.eqLowDb, color: '#24E0E8' },
                        { idx: 1 as const, label: 'LM', val: selectedChannel.eqLowMidDb, color: '#3BA6B8' },
                        { idx: 2 as const, label: 'HM', val: selectedChannel.eqHighMidDb, color: '#E034A0' },
                        { idx: 3 as const, label: 'H', val: selectedChannel.eqHighDb, color: '#F5A623' },
                      ] as const
                    ).map((b) => (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => {
                          setSelectedEqBand(b.idx);
                          onSwitchTab?.('eq');
                        }}
                        title={`Edit Band ${b.label} di tab EQ`}
                        className="px-1.5 py-0.5 bg-[#181A1D] hover:bg-[#22252A] border border-[#2A2D34] rounded-[2px] text-left tabular-nums transition-colors"
                        style={{ color: b.color }}
                      >
                        {b.label} {b.val >= 0 ? '+' : ''}{b.val.toFixed(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <XAirBarSlider
                  label="Frequency"
                  valueText={`${Math.round(selectedChannel.hpfFreq)} Hz`}
                  height={86}
                  width={24}
                  value={selectedChannel.hpfFreq}
                  min={20}
                  max={400}
                  defaultValue={80}
                  step={5}
                  disabled={!selectedChannel.hpfEnabled}
                  ticks={['400', '305', '210', '115', '20']}
                  onChange={(v) => upd({ hpfFreq: v })}
                />
              </div>
            </div>

            {/* Compressor */}
            <div className="flex flex-col justify-between min-w-[158px] border-r border-[#1F2227] pr-3.5 gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('comp')}
                title="Buka tab Comp"
                className="text-xs font-semibold text-[#D1D5DB] hover:text-[#24E0E8] text-center transition-colors pb-0.5"
              >
                Compressor
              </button>
              <div
                onClick={() => onSwitchTab?.('comp')}
                title="Klik: buka tab Comp"
                className="cursor-pointer hover:opacity-90"
              >
                <TransferCurve
                  mode="comp"
                  compMode={selectedChannel.compMode}
                  knee={selectedChannel.compKnee}
                  thresholdDb={selectedChannel.compThresholdDb}
                  ratio={selectedChannel.compRatio}
                  gainDb={selectedChannel.compGainDb}
                  inputDb={livePreDb}
                  active={selectedChannel.compEnabled}
                  height={96}
                />
              </div>
              <button
                type="button"
                onClick={() => upd({ compEnabled: !selectedChannel.compEnabled })}
                className={`py-1.5 text-[11px] font-semibold rounded-[2px] border ${
                  selectedChannel.compEnabled
                    ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                    : 'bg-[#3C3F44] border-[#111] text-white'
                }`}
              >
                Compressor
              </button>
              <div className="flex items-end justify-center gap-3 pt-0.5">
                <MiniSendFader
                  value={selectedChannel.compThresholdDb}
                  min={-60}
                  max={0}
                  defaultValue={-18}
                  height={98}
                  topText={`${selectedChannel.compThresholdDb.toFixed(0)} dB`}
                  bottomLabel="Threshold"
                  ticks={[
                    { label: '-10', pct: 83 },
                    { label: '-20', pct: 66 },
                    { label: '-30', pct: 50 },
                    { label: '-40', pct: 33 },
                    { label: '-60', pct: 0 },
                  ]}
                  onChange={(v) => upd({ compThresholdDb: v })}
                />
                <div className="flex flex-col items-center gap-0.5">
                  <span className="font-mono text-[10px] text-[#F5A623] tabular-nums">
                    {Math.abs(meter?.gainReductionDb ?? 0).toFixed(1)}
                  </span>
                  <div className="relative flex flex-col justify-between items-end pr-0.5 h-[98px] w-8 overflow-hidden">
                    <div
                      className="absolute top-0 left-0 right-3.5 bg-[#F5A623]/80 transition-[height] duration-75"
                      style={{ height: `${Math.min(100, Math.abs(meter?.gainReductionDb ?? 0) * (100 / 18))}%` }}
                    />
                    {['3', '6', '9', '12', '15', '18'].map((t) => (
                      <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                        <span className="flex-1 h-px bg-[#4B4E54]" />
                        <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-[10px] text-[#B8BCC4]">GR</span>
                </div>
              </div>
            </div>

            {/* Aux Bus & FX Sends */}
            <div className="flex flex-col justify-between min-w-[186px] border-r border-[#1F2227] pr-3.5 gap-1">
              <button
                type="button"
                onClick={() => onSwitchTab?.('sends')}
                title="Buka tab Sends"
                className="text-xs font-semibold text-[#D1D5DB] hover:text-[#24E0E8] text-center transition-colors pb-0.5"
              >
                Aux Bus Sends
              </button>
              <div className="flex flex-col gap-1.5 my-auto">
                {selectedChannel.busSends.map((s, i) => (
                  <div key={i} className="flex items-center gap-1.5" title={`Bus ${i + 1}: ${s <= 0.001 ? '-oo' : `${formatDb(positionToDb(s))} dB`} · Alt+Klik: reset`}>
                    <span className="w-5 h-5 rounded-full border border-[#E5D229] text-[#E5D229] text-[10px] flex items-center justify-center font-mono shrink-0">
                      {i + 1}
                    </span>
                    <div
                      onClick={(e) => {
                        if (!e.altKey) return;
                        const next = [...selectedChannel.busSends] as [number, number, number, number, number, number];
                        next[i] = 0;
                        upd({ busSends: next });
                      }}
                      className="relative flex-1 h-4 bg-[#1A1C1F] border border-[#333] overflow-hidden"
                    >
                      <div className="h-full bg-[#E5D229] pointer-events-none" style={{ width: `${s * 100}%` }} />
                      <span className="absolute inset-y-0 left-[75%] w-px bg-white/25 pointer-events-none" />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={s}
                        disabled={!isSelectedInput}
                        onChange={(e) => {
                          const next = [...selectedChannel.busSends] as [number, number, number, number, number, number];
                          next[i] = Number(e.target.value);
                          upd({ busSends: next });
                        }}
                        aria-label={`Bus ${i + 1} Send`}
                        className="absolute inset-0 w-full opacity-0 cursor-ew-resize disabled:cursor-not-allowed"
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[10px] text-[#9CA3AF] tabular-nums shrink-0">
                      {s <= 0.001 ? '-oo' : formatDb(positionToDb(s))}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-xs font-semibold text-[#D1D5DB] text-center border-t border-[#23262B] pt-1.5">Effect Sends</div>
              <div className="flex flex-col gap-1.5 my-auto">
                {selectedChannel.fxSends.map((s, i) => (
                  <div key={i} className="flex items-center gap-1.5" title={`FX ${i + 1}: ${s <= 0.001 ? '-oo' : `${formatDb(positionToDb(s))} dB`} · Alt+Klik: reset`}>
                    <span className="w-5 h-5 rounded-full border border-[#2B8CE8] text-[#93C5FD] text-[10px] flex items-center justify-center font-mono shrink-0">
                      {i + 1}
                    </span>
                    <div
                      onClick={(e) => {
                        if (!e.altKey) return;
                        const next = [...selectedChannel.fxSends] as [number, number, number, number];
                        next[i] = 0;
                        upd({ fxSends: next });
                      }}
                      className="relative flex-1 h-4 bg-[#1A1C1F] border border-[#333] overflow-hidden"
                    >
                      <div className="h-full bg-[#2B8CE8] pointer-events-none" style={{ width: `${s * 100}%` }} />
                      <span className="absolute inset-y-0 left-[75%] w-px bg-white/25 pointer-events-none" />
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={s}
                        disabled={!isSelectedInput}
                        onChange={(e) => {
                          const next = [...selectedChannel.fxSends] as [number, number, number, number];
                          next[i] = Number(e.target.value);
                          upd({ fxSends: next });
                        }}
                        aria-label={`FX ${i + 1} Send`}
                        className="absolute inset-0 w-full opacity-0 cursor-ew-resize disabled:cursor-not-allowed"
                      />
                    </div>
                    <span className="w-8 text-right font-mono text-[10px] text-[#9CA3AF] tabular-nums shrink-0">
                      {s <= 0.001 ? '-oo' : formatDb(positionToDb(s))}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Main Out */}
            <div className="flex flex-col justify-between min-w-[152px] items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSwitchTab?.('main')}
                title="Buka tab Main"
                className="w-full text-xs font-semibold text-[#D1D5DB] hover:text-[#24E0E8] text-center transition-colors pb-0.5"
              >
                Main Out
              </button>
              <button
                type="button"
                onClick={() => upd({ mainAssign: !selectedChannel.mainAssign })}
                className={`w-full justify-center px-3 py-1.5 text-[11px] font-semibold rounded-[2px] border flex items-center gap-1.5 ${
                  selectedChannel.mainAssign
                    ? 'bg-[#262018] border-[#F5B041] text-[#E5E7EB]'
                    : 'bg-[#2C2E32] border-[#444] text-[#9CA3AF]'
                }`}
              >
                <span className={`px-1.5 text-[10px] font-bold rounded-[1px] ${selectedChannel.mainAssign ? 'bg-[#E67E22] text-black' : 'bg-[#444] text-[#CBD5E1]'}`}>
                  LR
                </span>
                Main Stereo
              </button>
              <div className="w-full flex flex-col items-center gap-1">
                <span className="text-[11px] text-[#9CA3AF]">Panorama</span>
                <span className="font-mono text-[11px] text-[#E5E7EB] tabular-nums">{formatPan(selectedChannel.pan)}</span>
                <PanBowtie pan={selectedChannel.pan} defaultPan={defaultSelectedPan} onChange={(pan) => upd({ pan })} />
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-[#9CA3AF]">Auto Mix</span>
                <div className="flex items-center gap-2">
                  {(['X', 'Y'] as const).map((axis) => (
                    <button
                      key={axis}
                      type="button"
                      onClick={() => upd({ autoMix: selectedChannel.autoMix === axis ? 'none' : axis })}
                      className={`w-6 h-6 rounded-full text-[10px] font-bold border ${
                        selectedChannel.autoMix === axis
                          ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                          : 'bg-[#2A2C30] border-[#5C6066] text-[#CBD5E1]'
                      }`}
                    >
                      {axis}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-[#9CA3AF]">DCA Groups</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((d) => {
                    const has = selectedChannel.dcaGroups.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          upd({
                            dcaGroups: has
                              ? selectedChannel.dcaGroups.filter((x) => x !== d)
                              : [...selectedChannel.dcaGroups, d],
                          })
                        }
                        className={`w-6 h-6 rounded-full text-[10px] font-mono border ${
                          has ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-bold' : 'bg-[#2A2C30] border-[#5C6066] text-[#9CA3AF]'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col items-center gap-1">
                <span className="text-[10px] text-[#9CA3AF]">Mute Groups</span>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        const has = selectedChannel.muteGroups.includes(g);
                        upd({ muteGroups: has ? selectedChannel.muteGroups.filter((x) => x !== g) : [...selectedChannel.muteGroups, g] });
                      }}
                      className={`w-6 h-6 text-[10px] font-mono border ${
                        selectedChannel.muteGroups.includes(g) ? 'bg-[#D92626] border-[#FF5A5A] text-white' : 'bg-[#2A2C30] border-[#444] text-[#9CA3AF]'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* INPUT TAB (Matches X-AIR-Edit-Input reference proportions) */}
        {tab === 'input' && isMasterSelected && (() => {
          const insertIdx = insertSlot.startsWith('FX ') ? Number(insertSlot.slice(3)) - 1 : -1;
          const insertBypassed = insertIdx >= 0 ? Boolean((master.fxBypass ?? [false, false, false, false])[insertIdx]) : false;
          const insertSendLv = insertIdx >= 0 ? Math.min(100, (masterMeter.fxSendPeaks[insertIdx] ?? 0) * 140) : 0;
          const insertRetLv = insertIdx >= 0 ? Math.min(100, (channelMeters[`fx-${insertIdx + 1}`]?.peak ?? 0) * 140) : 0;
          return (
            <div className="flex items-stretch justify-center gap-8 w-full min-h-full max-w-[1060px] mx-auto py-2 px-4">
              <div className="flex-1 flex flex-col items-center justify-center gap-3 pr-8 border-r border-[#1F2227] text-center">
                <div className="text-sm font-semibold text-[#24E0E8]">Master LR Bus</div>
                <p className="text-xs text-[#9CA3AF] max-w-[360px] leading-relaxed">
                  Preamp Mic Gain, Phantom +48V, Polarity, dan USB Return hanya tersedia untuk kanal Input (01–16) dan Aux.
                </p>
                <div className="flex items-center gap-3 px-3 py-1.5 bg-[#16181A] border border-[#2C2F34] rounded-[2px] text-[11px] font-mono">
                  <span className="text-[#9CA3AF]">OUT L/R</span>
                  <span className={masterMeter.clipped ? 'text-[#FF4D4D] font-bold' : 'text-[#24E0E8]'}>
                    {livePreDb <= -60 ? '-oo dB' : `${livePreDb >= 0 ? '+' : ''}${livePreDb.toFixed(1)} dB`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectChannel('ch-1')}
                  className="px-4 py-1.5 text-[11px] font-semibold bg-[#143038] hover:bg-[#1A3E48] border border-[#24E0E8] text-[#24E0E8] rounded-[2px]"
                >
                  Pilih CH 01
                </button>
              </div>

              <div className="w-[270px] shrink-0 flex flex-col justify-between py-2 bg-[#16181B]/70 border border-[#25282E] rounded-[2px] px-4">
                <div className="flex items-center justify-between border-b border-[#25282E] pb-1.5">
                  <span className="text-xs font-semibold text-[#D1D5DB]">Master LR Insert</span>
                  <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-[1px] border ${
                    insertSlot === 'Off'
                      ? 'bg-[#232528] border-[#3E4146] text-[#8C9098]'
                      : insertBypassed
                        ? 'bg-[#3D2222] border-[#C91D1D] text-[#FCA5A5]'
                        : 'bg-[#143038] border-[#24E0E8] text-[#24E0E8]'
                  }`}>
                    {insertSlot === 'Off' ? 'OFF' : insertBypassed ? 'FX BYP' : 'ACTIVE'}
                  </span>
                </div>
                <div className="flex flex-col items-stretch gap-3 my-auto py-2">
                  <div className="flex items-center gap-2 w-full">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateMaster({ insertSlot: insertSlot === 'Off' ? 'FX 1' : 'Off' })
                      }
                      title="Aktif/nonaktifkan Insert FX Master"
                      className="shrink-0 rounded-[2px] overflow-hidden border border-[#141618] hover:border-[#24E0E8]/70"
                    >
                      <img
                        src={insertSlot !== 'Off' ? XAIR_STRIP_ICONS.fxInsert.on : XAIR_STRIP_ICONS.fxInsert.off}
                        alt="FX"
                        draggable={false}
                        className="w-[30px] h-[24px] object-contain pointer-events-none block"
                      />
                    </button>
                    <select
                      value={insertSlot}
                      onChange={(e) => onUpdateMaster({ insertSlot: e.target.value })}
                      className="flex-1 min-w-0 bg-[#1A1C1F] border border-[#3E4146] text-xs text-white px-2 py-1.5 rounded-[2px] outline-none"
                    >
                      <option value="Off">Off</option>
                      {[0, 1, 2, 3].map((i) => (
                        <option key={i} value={`FX ${i + 1}`}>
                          FX {i + 1} · {getFxDef(master.fxTypes?.[i], i).shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  {insertSlot !== 'Off' && (
                    <div className="flex flex-col gap-1.5 bg-[#121417] border border-[#24272D] p-2 rounded-[2px]">
                      <div className="flex items-center gap-2 text-[9px] font-mono text-[#9CA3AF]">
                        <span className="w-8 shrink-0">SEND</span>
                        <div className="flex-1 h-1.5 bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#2B8CE8] transition-[width] duration-75" style={{ width: `${insertSendLv}%` }} />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[9px] font-mono text-[#9CA3AF]">
                        <span className="w-8 shrink-0">RET</span>
                        <div className="flex-1 h-1.5 bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#24E0E8] transition-[width] duration-75" style={{ width: `${insertRetLv}%` }} />
                        </div>
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (insertIdx < 0) return;
                            const next = [...(master.fxBypass ?? [false, false, false, false])] as [boolean, boolean, boolean, boolean];
                            next[insertIdx] = !next[insertIdx];
                            onUpdateMaster({ fxBypass: next });
                          }}
                          className={`flex-1 py-1 text-[10px] font-semibold border rounded-[2px] ${
                            insertBypassed
                              ? 'bg-[#2C2E32] border-[#555] text-[#CBD5E1]'
                              : 'bg-[#1D2528] border-[#24E0E8] text-[#24E0E8]'
                          }`}
                        >
                          {insertBypassed ? 'Aktifkan' : 'Bypass'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSwitchTab?.('fx')}
                          className="flex-1 py-1 text-[10px] font-semibold bg-[#14304C] hover:bg-[#1B3E62] border border-[#2B8CE8] text-[#93C5FD] rounded-[2px]"
                        >
                          Rack {insertSlot}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[#8C9098] text-center border-t border-[#25282E] pt-1.5">Main Stereo LR</span>
              </div>
            </div>
          );
        })()}

        {tab === 'input' && !isMasterSelected && (() => {
          const prePct = Math.min(100, Math.max(0, ((livePreDb + 60) / 60) * 100));
          const insertIdx = insertSlot.startsWith('FX ') ? Number(insertSlot.slice(3)) - 1 : -1;
          const insertBypassed = insertIdx >= 0 ? Boolean((master.fxBypass ?? [false, false, false, false])[insertIdx]) : false;
          const insertSendLv = insertIdx >= 0 ? Math.min(100, (masterMeter.fxSendPeaks[insertIdx] ?? 0) * 140) : 0;
          const insertRetLv = insertIdx >= 0 ? Math.min(100, (channelMeters[`fx-${insertIdx + 1}`]?.peak ?? 0) * 140) : 0;
          return (
            <div className="flex items-stretch justify-center gap-8 w-full min-h-full max-w-[1280px] mx-auto py-2.5 px-5">
              <div className="flex-1 flex flex-col justify-between gap-3 pr-8 border-r border-[#1F2227]">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-semibold text-[#D1D5DB]">Channel Source</span>
                    <div className="flex items-center gap-2 px-2.5 py-1 bg-[#141618] border border-[#2A2D33] rounded-[2px]">
                      <span className={`w-2 h-2 rounded-full ${meter?.clipped ? 'bg-[#FF3B30] shadow-[0_0_5px_#FF3B30]' : (meter?.prePeak ?? 0) > 0.01 ? 'bg-[#52D638]' : 'bg-[#374151]'}`} />
                      <div className="w-16 h-1.5 bg-[#0A0B0D] overflow-hidden">
                        <div
                          className={`h-full transition-[width] duration-75 ${meter?.clipped ? 'bg-[#FF3B30]' : 'bg-[#52D638]'}`}
                          style={{ width: `${prePct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10px] text-[#CBD5E1] tabular-nums w-12 text-right">
                        {livePreDb <= -60 ? '-oo' : `${livePreDb >= 0 ? '+' : ''}${livePreDb.toFixed(1)}`} dB
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {(['synth', 'file', 'mic'] as ChannelSourceType[]).map((src) => {
                      const active = selectedChannel.sourceType === src;
                      const iconSrc =
                        src === 'synth'
                          ? active ? XAIR_STRIP_ICONS.ad.on : XAIR_STRIP_ICONS.ad.off
                          : src === 'file'
                            ? active ? XAIR_STRIP_ICONS.usb.on : XAIR_STRIP_ICONS.usb.off
                            : null;
                      return (
                        <button
                          key={src}
                          type="button"
                          onClick={() => onSelectSource(src)}
                          className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-[2px] border transition-colors ${
                            active
                              ? 'bg-[#1D3528] border-[#52D638] text-[#B8F7AC]'
                              : 'bg-[#2C2E32] border-[#444] text-[#CBD5E1] hover:text-white'
                          }`}
                        >
                          {iconSrc && (
                            <img src={iconSrc} alt="" draggable={false} className="w-[22px] h-[18px] object-contain pointer-events-none rounded-[1px]" />
                          )}
                          {src === 'synth' ? 'A/D Synth' : src === 'file' ? 'USB File' : 'Mic Live'}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {selectedChannel.sourceType === 'file' && (
                  <div className="flex items-center justify-center gap-2 py-0.5">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="audio/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onUploadFile(f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] bg-[#2D3036] border border-[#555] text-white rounded-[2px]"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Pilih Audio
                    </button>
                    <span className="text-[11px] text-[#9CA3AF] truncate max-w-[240px]">
                      {selectedChannel.fileName ?? 'Belum dipilih'}
                    </span>
                  </div>
                )}
                {micError && selectedChannel.sourceType === 'mic' && (
                  <span className="text-[11px] text-[#FCA5A5] text-center">{micError}</span>
                )}

                <div className="flex items-center justify-around gap-6 my-auto">
                  <div className="flex flex-col gap-3.5">
                    <button
                      type="button"
                      onClick={() => upd({ phantom48v: !selectedChannel.phantom48v })}
                      className="flex items-center gap-3 text-xs text-[#D1D5DB] hover:text-white"
                    >
                      <img
                        src={selectedChannel.phantom48v ? XAIR_STRIP_ICONS.phantom48v.on : XAIR_STRIP_ICONS.phantom48v.off}
                        alt="48V"
                        draggable={false}
                        className="w-[40px] h-[28px] object-contain pointer-events-none rounded-[2px]"
                      />
                      Phantom
                    </button>
                    <button
                      type="button"
                      onClick={() => upd({ phaseInvert: !selectedChannel.phaseInvert })}
                      className="flex items-center gap-3 text-xs text-[#D1D5DB] hover:text-white"
                    >
                      <img
                        src={selectedChannel.phaseInvert ? XAIR_STRIP_ICONS.phase.on : XAIR_STRIP_ICONS.phase.off}
                        alt="Ø"
                        draggable={false}
                        className="w-[40px] h-[28px] object-contain pointer-events-none rounded-[2px]"
                      />
                      Polarity
                    </button>
                    <button
                      type="button"
                      disabled={!canLink}
                      onClick={() => onToggleStereoLink?.(selectedChannel.id)}
                      className={`flex items-center gap-3 text-xs text-[#D1D5DB] ${canLink ? 'hover:text-white' : 'opacity-40'}`}
                    >
                      <img
                        src={isSelectedLinked ? XAIR_STRIP_ICONS.link.on : XAIR_STRIP_ICONS.link.off}
                        alt="Link"
                        draggable={false}
                        className="w-[40px] h-[28px] object-contain pointer-events-none rounded-[2px]"
                      />
                      Stereo Link
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <span className="text-xs text-[#9CA3AF]">Analog Input</span>
                    <select
                      value={analogInputVal}
                      onChange={(e) => upd({ analogInput: e.target.value })}
                      className="bg-[#1A1C1F] border border-[#3E4146] text-xs font-mono text-white px-3 py-1 rounded-[2px] outline-none"
                    >
                      {Array.from({ length: 16 }, (_, i) => `INP ${String(i + 1).padStart(2, '0')}`).map((lbl) => (
                        <option key={lbl} value={lbl}>{lbl}</option>
                      ))}
                    </select>
                    <XAirBarSlider
                      label="Mic Gain"
                      valueText={`${selectedChannel.gainDb >= 0 ? '+' : ''}${selectedChannel.gainDb.toFixed(1)} dB`}
                      value={selectedChannel.gainDb}
                      min={-12}
                      max={60}
                      defaultValue={0}
                      step={0.5}
                      height={130}
                      width={28}
                      ticks={['60', '48', '36', '24', '12', '0', '-12']}
                      onChange={(v) => upd({ gainDb: v })}
                    />
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <span className="text-xs text-[#9CA3AF]">USB Return</span>
                    <select
                      value={usbReturnVal}
                      onChange={(e) => upd({ usbReturn: e.target.value })}
                      className="bg-[#1A1C1F] border border-[#3E4146] text-xs font-mono text-white px-3 py-1 rounded-[2px] outline-none"
                    >
                      {Array.from({ length: 16 }, (_, i) => `USB ${String(i + 1).padStart(2, '0')}`).map((lbl) => (
                        <option key={lbl} value={lbl}>{lbl}</option>
                      ))}
                    </select>
                    <XAirBarSlider
                      label="USB Trim"
                      valueText={`${selectedChannel.usbTrimDb >= 0 ? '+' : ''}${selectedChannel.usbTrimDb.toFixed(1)} dB`}
                      value={selectedChannel.usbTrimDb}
                      min={-18}
                      max={18}
                      defaultValue={0}
                      step={0.5}
                      height={130}
                      width={28}
                      bipolar
                      ticks={['18', '12', '+6', '0', '-6', '-12', '-18']}
                      onChange={(v) => upd({ usbTrimDb: v })}
                    />
                  </div>

                  <div className="flex flex-col items-center gap-2">
                    <button
                      type="button"
                      onClick={() => upd({ hpfEnabled: !selectedChannel.hpfEnabled })}
                      className={`flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold border rounded-[2px] ${
                        selectedChannel.hpfEnabled ? 'bg-[#143038] text-[#24E0E8] border-[#24E0E8]' : 'bg-[#2C2E32] text-[#9CA3AF] border-[#555]'
                      }`}
                    >
                      <img
                        src={selectedChannel.hpfEnabled ? XAIR_STRIP_ICONS.lowCut.on : XAIR_STRIP_ICONS.lowCut.off}
                        alt=""
                        draggable={false}
                        className="w-[22px] h-[18px] object-contain pointer-events-none"
                      />
                      Low Cut
                    </button>
                    <XAirBarSlider
                      label="Frequency"
                      valueText={`${Math.round(selectedChannel.hpfFreq)} Hz`}
                      value={selectedChannel.hpfFreq}
                      min={20}
                      max={400}
                      defaultValue={80}
                      step={5}
                      height={130}
                      width={28}
                      disabled={!selectedChannel.hpfEnabled}
                      ticks={['400', '305', '210', '115', '20']}
                      onChange={(v) => upd({ hpfFreq: v })}
                    />
                  </div>
                </div>
              </div>

              {/* Right Channel Insert matching X-AIR-Edit-input screenshot */}
              <div className="w-[266px] shrink-0 flex flex-col justify-between py-2 bg-[#16181B]/70 border border-[#25282E] rounded-[2px] px-4">
                <div className="flex items-center justify-between border-b border-[#25282E] pb-1.5">
                  <span className="text-xs font-semibold text-[#D1D5DB]">Channel Insert</span>
                  <span className={`font-mono text-[10px] px-1.5 py-0.5 rounded-[1px] border ${
                    insertSlot === 'Off'
                      ? 'bg-[#232528] border-[#3E4146] text-[#8C9098]'
                      : insertBypassed
                        ? 'bg-[#3D2222] border-[#C91D1D] text-[#FCA5A5]'
                        : 'bg-[#143038] border-[#24E0E8] text-[#24E0E8]'
                  }`}>
                    {insertSlot === 'Off' ? 'OFF' : insertBypassed ? 'FX BYP' : 'ACTIVE'}
                  </span>
                </div>
                <div className="flex flex-col items-stretch gap-3 my-auto py-2">
                  <div className="flex items-center gap-2 w-full">
                    <button
                      type="button"
                      onClick={() => upd({ insertSlot: insertSlot === 'Off' ? 'FX 1' : 'Off' })}
                      title="Aktif/nonaktifkan Insert FX"
                      className="shrink-0 rounded-[2px] overflow-hidden border border-[#141618] hover:border-[#24E0E8]/70"
                    >
                      <img
                        src={insertSlot !== 'Off' ? XAIR_STRIP_ICONS.fxInsert.on : XAIR_STRIP_ICONS.fxInsert.off}
                        alt="FX"
                        draggable={false}
                        className="w-[30px] h-[24px] object-contain pointer-events-none block"
                      />
                    </button>
                    <select
                      value={insertSlot}
                      onChange={(e) => upd({ insertSlot: e.target.value })}
                      className="flex-1 min-w-0 bg-[#1A1C1F] border border-[#3E4146] text-xs text-white px-2 py-1.5 rounded-[2px] outline-none"
                    >
                      <option value="Off">Off</option>
                      {[0, 1, 2, 3].map((i) => (
                        <option key={i} value={`FX ${i + 1}`}>
                          FX {i + 1} · {getFxDef(master.fxTypes?.[i], i).shortName}
                        </option>
                      ))}
                    </select>
                  </div>
                  {insertSlot !== 'Off' ? (
                    <div className="flex flex-col gap-1.5 bg-[#121417] border border-[#24272D] p-2 rounded-[2px]">
                      <div className="flex items-center gap-2 text-[9px] font-mono text-[#9CA3AF]">
                        <span className="w-8 shrink-0">SEND</span>
                        <div className="flex-1 h-1.5 bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#2B8CE8] transition-[width] duration-75" style={{ width: `${insertSendLv}%` }} />
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[9px] font-mono text-[#9CA3AF]">
                        <span className="w-8 shrink-0">RET</span>
                        <div className="flex-1 h-1.5 bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#24E0E8] transition-[width] duration-75" style={{ width: `${insertRetLv}%` }} />
                        </div>
                      </div>
                      <div className="flex gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            if (insertIdx < 0) return;
                            const next = [...(master.fxBypass ?? [false, false, false, false])] as [boolean, boolean, boolean, boolean];
                            next[insertIdx] = !next[insertIdx];
                            onUpdateMaster({ fxBypass: next });
                          }}
                          className={`flex-1 py-1 text-[10px] font-semibold border rounded-[2px] ${
                            insertBypassed
                              ? 'bg-[#2C2E32] border-[#555] text-[#CBD5E1]'
                              : 'bg-[#1D2528] border-[#24E0E8] text-[#24E0E8]'
                          }`}
                        >
                          {insertBypassed ? 'Aktifkan' : 'Bypass'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSwitchTab?.('fx')}
                          className="flex-1 py-1 text-[10px] font-semibold bg-[#14304C] hover:bg-[#1B3E62] border border-[#2B8CE8] text-[#93C5FD] rounded-[2px]"
                        >
                          Rack {insertSlot}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#6B7280] text-center py-2 border border-dashed border-[#272A30] rounded-[2px]">
                      Pilih FX 1–4 untuk insert langsung pasca-preamp
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[#8C9098] text-center border-t border-[#25282E] pt-1.5">
                  {selectedChannel.stripKind === 'input'
                    ? `Kanal ${String(selectedChannel.index).padStart(2, '0')} · ${selectedChannel.name}`
                    : selectedChannel.name}
                </span>
              </div>
            </div>
          );
        })()}

        {/* GATE TAB (Matches X-AIR-Edit-Gate reference proportions) */}
        {tab === 'gate' && isMasterSelected && (
          <div className="flex flex-col items-center justify-center w-full min-h-full gap-3 text-center">
            <Globe className="w-9 h-9 text-[#24E0E8]/70" />
            <div className="text-sm font-semibold text-[#D1D5DB]">
              Noise Gate hanya tersedia untuk kanal Input (01–16)
            </div>
            <div className="text-xs text-[#8C9098]">
              Master LR menyediakan 4-Band PEQ, Compressor, GEQ 31-Band, dan Stereo Balance.
            </div>
            <button
              type="button"
              onClick={() => onSelectChannel('ch-1')}
              className="mt-1 px-4 py-1.5 text-[11px] font-semibold bg-[#143038] hover:bg-[#1A3E48] border border-[#24E0E8] text-[#24E0E8] rounded-[2px]"
            >
              Pilih CH 01
            </button>
          </div>
        )}

        {tab === 'gate' && !isMasterSelected && (
          <div className="flex items-stretch justify-between gap-5 w-full min-h-full py-2 px-4">
            <div className="flex flex-col gap-2 w-[148px] shrink-0 border-r border-[#1F2227] pr-4 justify-center">
              <button
                type="button"
                onClick={() => upd({ gateEnabled: !selectedChannel.gateEnabled })}
                className={`py-2.5 px-2 text-xs font-bold border rounded-[2px] flex items-center justify-center gap-2 ${
                  selectedChannel.gateEnabled
                    ? 'bg-[#24E0E8] text-black border-[#67E8F9]'
                    : 'bg-[#42454A] text-white border-[#111]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${selectedChannel.gateEnabled ? 'bg-black' : 'bg-[#1F2227]'}`} />
                Noise Gate
              </button>
              <span className="text-[11px] uppercase tracking-wider text-[#9CA3AF] text-center mt-0.5">Presets</span>
              {(
                [
                  { name: 'Kick', mode: 'Gate' as GateMode, t: -34, r: 50, a: 1, h: 120, rel: 220 },
                  { name: 'Snare', mode: 'Gate' as GateMode, t: -38, r: 42, a: 2, h: 160, rel: 340 },
                  { name: 'Acoustic', mode: 'Exp 3:1' as GateMode, t: -52, r: 24, a: 8, h: 300, rel: 650 },
                  { name: 'Vocal', mode: 'Gate' as GateMode, t: -48, r: 30, a: 5, h: 250, rel: 480 },
                ]
              ).map((p) => {
                const activePreset =
                  selectedChannel.gateEnabled &&
                  selectedChannel.gateMode === p.mode &&
                  selectedChannel.gateThresholdDb === p.t &&
                  selectedChannel.gateRangeDb === p.r &&
                  selectedChannel.gateAttackMs === p.a &&
                  selectedChannel.gateHoldMs === p.h &&
                  selectedChannel.gateReleaseMs === p.rel;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() =>
                      upd({
                        gateEnabled: true,
                        gateMode: p.mode,
                        gateThresholdDb: p.t,
                        gateRangeDb: p.r,
                        gateAttackMs: p.a,
                        gateHoldMs: p.h,
                        gateReleaseMs: p.rel,
                      })
                    }
                    className={`py-1.5 text-xs border rounded-[2px] transition-colors ${
                      activePreset
                        ? 'bg-[#143038] border-[#24E0E8] text-[#24E0E8] font-semibold'
                        : 'bg-[#3C3F44] hover:bg-[#4B4F56] border-[#141517] text-white'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  upd({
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
                  })
                }
                className="mt-0.5 py-1 text-[10px] font-semibold bg-[#23252A] hover:bg-[#2F3238] border border-[#3E4148] text-[#9CA3AF] hover:text-white rounded-[2px]"
              >
                Reset
              </button>
            </div>

            <div className="flex flex-col justify-between flex-[1.25] min-w-[300px] border-r border-[#1F2227] pr-5 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Gain</div>
              <div className="flex items-center justify-center gap-5">
                <div className="w-[216px]">
                  <TransferCurve
                    mode="gate"
                    gateMode={selectedChannel.gateMode}
                    thresholdDb={selectedChannel.gateThresholdDb}
                    ratio={4}
                    rangeDb={selectedChannel.gateRangeDb}
                    inputDb={livePreDb}
                    active={selectedChannel.gateEnabled}
                    height={116}
                  />
                </div>
                <div className="flex flex-col gap-2 text-xs text-[#CBD5E1]">
                  {(['Exp 2:1', 'Exp 3:1', 'Exp 4:1', 'Gate', 'Ducker'] as GateMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => upd({ gateMode: m, gateEnabled: true })}
                      className="flex items-center gap-2 text-left hover:text-white"
                    >
                      <span
                        className={`w-3.5 h-3.5 rounded-full border ${
                          selectedChannel.gateMode === m ? 'border-[#24E0E8] bg-[#24E0E8]' : 'border-[#777]'
                        }`}
                      />
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-end justify-center gap-6">
                <XAirBarSlider
                  label="Threshold"
                  valueText={`${selectedChannel.gateThresholdDb.toFixed(1)} dB`}
                  value={selectedChannel.gateThresholdDb}
                  min={-80}
                  max={0}
                  defaultValue={-60}
                  step={1}
                  height={126}
                  width={28}
                  ticks={['-10', '-30', '-50', '-70']}
                  onChange={(v) => upd({ gateThresholdDb: v })}
                />
                <div className="flex flex-col items-center gap-1">
                  <span className="font-mono text-[11px] font-medium text-[#EF4444] tabular-nums">
                    {Math.abs(meter?.gateGrDb ?? 0).toFixed(1)}
                  </span>
                  <div className="relative flex flex-col justify-between items-end pr-0.5 w-9 h-[126px] bg-[#181A1C] border border-[#050607] overflow-hidden">
                    <div
                      className="absolute top-0 left-0 right-4 bg-[#EF4444]/90 transition-[height] duration-75"
                      style={{ height: `${Math.min(100, Math.abs(meter?.gateGrDb ?? 0) * (100 / 60))}%` }}
                    />
                    {['10', '20', '30', '40', '50', '60'].map((t) => (
                      <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                        <span className="flex-1 h-px bg-[#4B4E54]" />
                        <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-[#C5C8CE]">GR</span>
                </div>
                <XAirBarSlider
                  label="Range"
                  valueText={`${selectedChannel.gateRangeDb.toFixed(1)} dB`}
                  value={selectedChannel.gateRangeDb}
                  min={3}
                  max={60}
                  defaultValue={60}
                  step={1}
                  height={126}
                  width={28}
                  ticks={['60', '45', '30', '15', '3']}
                  onChange={(v) => upd({ gateRangeDb: v })}
                />
              </div>
            </div>

            <div className="flex flex-col justify-between flex-1 min-w-[260px] border-r border-[#1F2227] pr-5 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Gain Envelope</div>
              <div>
                <EnvelopeCurve
                  attackMs={selectedChannel.gateAttackMs}
                  holdMs={selectedChannel.gateHoldMs}
                  releaseMs={selectedChannel.gateReleaseMs}
                  maxAttack={120}
                  maxHold={1000}
                  maxRelease={1200}
                  height={112}
                />
              </div>
              <div className="flex items-end gap-5 justify-center">
                <XAirBarSlider
                  label="Attack"
                  valueText={`${selectedChannel.gateAttackMs} ms`}
                  value={selectedChannel.gateAttackMs}
                  min={1}
                  max={120}
                  defaultValue={1}
                  step={1}
                  height={126}
                  width={28}
                  ticks={['120', '90', '60', '30', '1']}
                  onChange={(v) => upd({ gateAttackMs: v })}
                />
                <XAirBarSlider
                  label="Hold"
                  valueText={`${selectedChannel.gateHoldMs} ms`}
                  value={selectedChannel.gateHoldMs}
                  min={10}
                  max={1000}
                  defaultValue={502}
                  step={10}
                  height={126}
                  width={28}
                  ticks={['1k', '750', '500', '250', '10']}
                  onChange={(v) => upd({ gateHoldMs: v })}
                />
                <XAirBarSlider
                  label="Release"
                  valueText={`${selectedChannel.gateReleaseMs} ms`}
                  value={selectedChannel.gateReleaseMs}
                  min={20}
                  max={1200}
                  defaultValue={983}
                  step={10}
                  height={126}
                  width={28}
                  ticks={['1.2k', '900', '600', '300', '20']}
                  onChange={(v) => upd({ gateReleaseMs: v })}
                />
              </div>
            </div>

            <div className="flex flex-col justify-between w-[240px] shrink-0 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Side Chain Filter</div>
              <div>
                <SideChainCurve
                  freqHz={selectedChannel.gateScFreq ?? 990}
                  filterType={5}
                  active={Boolean(selectedChannel.gateScOn)}
                  height={112}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                <button
                  type="button"
                  onClick={() => upd({ gateScOn: !Boolean(selectedChannel.gateScOn) })}
                  className={`px-3 py-1 border rounded-[2px] ${
                    selectedChannel.gateScOn ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-semibold' : 'bg-[#2A2C30] border-[#444] text-[#CBD5E1]'
                  }`}
                >
                  Filter
                </button>
                <span className="text-[11px]">KeySrc</span>
                <select
                  value={selectedChannel.gateScSrc ?? 'Self'}
                  onChange={(e) => upd({ gateScSrc: e.target.value })}
                  className="bg-[#1A1C1F] border border-[#3E4146] text-xs text-white px-2 py-1 outline-none"
                >
                  <option value="Self">Self</option>
                  {Array.from({ length: 16 }, (_, i) => `Ch ${String(i + 1).padStart(2, '0')}`).map((lbl) => (
                    <option key={lbl} value={lbl}>{lbl}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-center">
                <XAirBarSlider
                  label="Frequency"
                  valueText={`${Math.round(selectedChannel.gateScFreq ?? 990)} Hz`}
                  value={selectedChannel.gateScFreq ?? 990}
                  min={40}
                  max={10000}
                  defaultValue={990}
                  step={20}
                  height={116}
                  width={28}
                  disabled={!selectedChannel.gateScOn}
                  ticks={['10k', '3k', '1k', '300', '40']}
                  onChange={(v) => upd({ gateScFreq: v })}
                />
              </div>
            </div>
          </div>
        )}

        {/* EQ TAB (Full X-AIR Thermal RTA + 4-Band PEQ) */}
        {tab === 'eq' && (() => {
          const bands = [
            { idx: 0 as const, name: 'Low', color: EQ_BAND_COLORS[0], defaultFreq: 120, mode: targetChannel.eqLowMode, db: targetChannel.eqLowDb, freq: targetChannel.eqLowFreq, q: targetChannel.eqLowQ, setMode: (m: EqBandMode) => upd({ eqLowMode: m }), setDb: (v: number) => upd({ eqLowDb: v, eqBypass: false }), setFreq: (v: number) => upd({ eqLowFreq: v }), setQ: (v: number) => upd({ eqLowQ: v }) },
            { idx: 1 as const, name: 'LoMid', color: EQ_BAND_COLORS[1], defaultFreq: 480, mode: targetChannel.eqLowMidMode, db: targetChannel.eqLowMidDb, freq: targetChannel.eqLowMidFreq, q: targetChannel.eqLowMidQ, setMode: (m: EqBandMode) => upd({ eqLowMidMode: m }), setDb: (v: number) => upd({ eqLowMidDb: v, eqBypass: false }), setFreq: (v: number) => upd({ eqLowMidFreq: v }), setQ: (v: number) => upd({ eqLowMidQ: v }) },
            { idx: 2 as const, name: 'HiMid', color: EQ_BAND_COLORS[2], defaultFreq: 2000, mode: targetChannel.eqHighMidMode, db: targetChannel.eqHighMidDb, freq: targetChannel.eqHighMidFreq, q: targetChannel.eqHighMidQ, setMode: (m: EqBandMode) => upd({ eqHighMidMode: m }), setDb: (v: number) => upd({ eqHighMidDb: v, eqBypass: false }), setFreq: (v: number) => upd({ eqHighMidFreq: v }), setQ: (v: number) => upd({ eqHighMidQ: v }) },
            { idx: 3 as const, name: 'High', color: EQ_BAND_COLORS[3], defaultFreq: 10000, mode: targetChannel.eqHighMode, db: targetChannel.eqHighDb, freq: targetChannel.eqHighFreq, q: targetChannel.eqHighQ, setMode: (m: EqBandMode) => upd({ eqHighMode: m }), setDb: (v: number) => upd({ eqHighDb: v, eqBypass: false }), setFreq: (v: number) => upd({ eqHighFreq: v }), setQ: (v: number) => upd({ eqHighQ: v }) },
          ];
          const activeBand = bands[selectedEqBand];
          const rtaMode = prefs.rtaMode ?? (prefs.rtaSpecMode ? 'spec' : 'bar');
          const rtaRes = prefs.rtaResolution ?? '100';
          const rtaDecay = prefs.rtaDecay ?? 'med';
          const rtaPeak = prefs.rtaPeakHold ?? true;
          const rtaGain = prefs.rtaGainDb ?? 0;
          const rtaColor = prefs.rtaColorMode ?? 'thermal';
          const rtaEqFill = prefs.rtaEqFill ?? true;
          const rtaSrc = prefs.rtaSource ?? 'selected';
          const effRtaChannelId = isMasterSelected || rtaSrc === 'master' ? undefined : selectedChannel.id;

          return (
            <div className="flex gap-1.5 w-full h-full min-w-0">
              <div className="flex-1 flex flex-col gap-1.5 min-w-0 h-full">
                {/* Compact Complete RTA Control Strip */}
                <div className="flex items-center justify-between gap-2 px-2 py-1 bg-[#14161A] border border-[#282B31] rounded-[2px] shrink-0 overflow-x-auto no-scrollbar">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ rtaOverlayOnEq: !prefs.rtaOverlayOnEq })}
                      className={`px-2 py-0.5 text-[9.5px] font-bold border rounded-[2px] transition-colors ${
                        prefs.rtaOverlayOnEq
                          ? 'bg-[#143038] border-[#24E0E8] text-[#24E0E8]'
                          : 'bg-[#23252A] border-[#3E4148] text-[#8C9098]'
                      }`}
                    >
                      RTA {prefs.rtaOverlayOnEq ? 'ON' : 'OFF'}
                    </button>

                    {/* Display Mode: Bar / Spec / Waterfall */}
                    <div className="flex items-center border border-[#32363E] rounded-[2px] overflow-hidden">
                      {(
                        [
                          { id: 'bar' as const, label: 'Bar' },
                          { id: 'spec' as const, label: 'Spec' },
                          { id: 'fall' as const, label: 'Fall' },
                        ]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onUpdatePrefs({ rtaMode: m.id, rtaSpecMode: m.id === 'spec', rtaOverlayOnEq: true })}
                          className={`px-1.5 py-0.5 text-[9.5px] font-mono ${
                            rtaMode === m.id
                              ? 'bg-[#24E0E8] text-black font-bold'
                              : 'bg-[#1D2025] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {/* Resolution: 31 / 61 / 100 */}
                    <div className="flex items-center border border-[#32363E] rounded-[2px] overflow-hidden" title="Resolusi Band RTA">
                      {(['31', '61', '100'] as const).map((res) => (
                        <button
                          key={res}
                          type="button"
                          onClick={() => onUpdatePrefs({ rtaResolution: res })}
                          className={`px-1.5 py-0.5 text-[9.5px] font-mono ${
                            rtaRes === res
                              ? 'bg-[#38D94B] text-black font-bold'
                              : 'bg-[#1D2025] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {res}
                        </button>
                      ))}
                    </div>

                    {/* Decay: Fast / Med / Slow */}
                    <div className="flex items-center border border-[#32363E] rounded-[2px] overflow-hidden" title="Kecepatan Decay RTA">
                      {(
                        [
                          { id: 'fast' as const, label: 'F' },
                          { id: 'med' as const, label: 'M' },
                          { id: 'slow' as const, label: 'S' },
                        ]
                      ).map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => onUpdatePrefs({ rtaDecay: d.id })}
                          className={`px-1.5 py-0.5 text-[9.5px] font-mono ${
                            rtaDecay === d.id
                              ? 'bg-[#FACC15] text-black font-bold'
                              : 'bg-[#1D2025] text-[#9CA3AF] hover:text-white'
                          }`}
                        >
                          {d.label}
                        </button>
                      ))}
                    </div>

                    {/* Pre / Post Tap */}
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ rtaPostEq: !prefs.rtaPostEq })}
                      title="Titik Tap Analisator Spektrum"
                      className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        !prefs.rtaPostEq
                          ? 'bg-[#3D2A14] border-[#F5A623] text-[#F5A623]'
                          : 'bg-[#1D2025] border-[#383C44] text-[#CBD5E1] hover:text-white'
                      }`}
                    >
                      {prefs.rtaPostEq ? 'POST' : 'PRE'}
                    </button>

                    {/* Source: Channel vs Master LR */}
                    {!isMasterSelected && (
                      <button
                        type="button"
                        onClick={() => onUpdatePrefs({ rtaSource: rtaSrc === 'master' ? 'selected' : 'master' })}
                        title="Sumber RTA: kanal aktif atau Master LR"
                        className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                          rtaSrc === 'master'
                            ? 'bg-[#2B1F3A] border-[#E855E8] text-[#E855E8]'
                            : 'bg-[#1D2025] border-[#383C44] text-[#CBD5E1] hover:text-white'
                        }`}
                      >
                        {rtaSrc === 'master' ? 'SRC:LR' : `SRC:${String(selectedChannel.index).padStart(2, '0')}`}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {/* Peak Hold + Clear */}
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ rtaPeakHold: !rtaPeak })}
                      className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        rtaPeak
                          ? 'bg-[#1D2528] border-[#24E0E8] text-[#24E0E8]'
                          : 'bg-[#1D2025] border-[#383C44] text-[#8C9098]'
                      }`}
                    >
                      PK
                    </button>
                    <button
                      type="button"
                      onClick={() => setClearPeakSeq((s) => s + 1)}
                      title="Reset garis Peak Hold"
                      className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#23262C] hover:bg-[#32363E] border border-[#3E4148] text-[#D1D5DB] rounded-[2px]"
                    >
                      CLR
                    </button>

                    {/* Color Palette: Thermal Rainbow vs Classic */}
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ rtaColorMode: rtaColor === 'thermal' ? 'classic' : 'thermal' })}
                      title="Palet warna RTA"
                      className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        rtaColor === 'thermal'
                          ? 'bg-gradient-to-r from-[#0055FF] via-[#22E54B] to-[#FACC15] border-[#67E8F9] text-black font-bold'
                          : 'bg-[#1D2025] border-[#383C44] text-[#CBD5E1]'
                      }`}
                    >
                      {rtaColor === 'thermal' ? 'HEAT' : 'MONO'}
                    </button>

                    {/* Yellow Filled EQ Curve toggle */}
                    <button
                      type="button"
                      onClick={() => onUpdatePrefs({ rtaEqFill: !rtaEqFill })}
                      title="Gaya kurva EQ: Fill Kuning X-AIR atau Garis Oranye"
                      className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
                        rtaEqFill
                          ? 'bg-[#3D3608] border-[#FACC15] text-[#FACC15]'
                          : 'bg-[#1D2025] border-[#383C44] text-[#F28C28]'
                      }`}
                    >
                      {rtaEqFill ? 'FILL' : 'LINE'}
                    </button>

                    {/* RTA Gain Sensitivity Slider */}
                    <div className="flex items-center gap-1 pl-1 border-l border-[#2C3038]">
                      <span className="text-[9px] text-[#9CA3AF] font-mono">G</span>
                      <input
                        type="range"
                        min={-18}
                        max={18}
                        step={1}
                        value={rtaGain}
                        onChange={(e) => onUpdatePrefs({ rtaGainDb: Number(e.target.value) })}
                        onDoubleClick={() => onUpdatePrefs({ rtaGainDb: 0 })}
                        aria-label="RTA Gain Offset"
                        className="w-16 accent-[#24E0E8] h-1 cursor-ew-resize"
                      />
                      <span className="w-7 text-right font-mono text-[9px] text-[#E5E7EB] tabular-nums">
                        {rtaGain > 0 ? `+${rtaGain}` : rtaGain}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex-1 min-h-[110px]">
                  <EqGraphCanvas
                    channel={targetChannel}
                    getFftData={() => getFftData(effRtaChannelId, prefs.rtaPostEq)}
                    showRta={prefs.rtaOverlayOnEq}
                    rtaPostEq={prefs.rtaPostEq}
                    rtaMode={rtaMode}
                    rtaResolution={rtaRes}
                    rtaDecay={rtaDecay}
                    rtaPeakHold={rtaPeak}
                    rtaGainDb={rtaGain}
                    rtaColorMode={rtaColor}
                    rtaEqFill={rtaEqFill}
                    clearPeakSeq={clearPeakSeq}
                    onChangeChannel={upd}
                    onSelectBand={setSelectedEqBand}
                    sampleRate={sampleRate}
                  />
                </div>

                <div className="flex items-end justify-between gap-3 pt-0.5 shrink-0">
                  {/* Left EQ/RESET + Low Cut */}
                  <div className="flex flex-col gap-1.5 w-[112px] shrink-0">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => upd({ eqBypass: !targetChannel.eqBypass })}
                        className={`flex-1 py-1 text-[10px] font-semibold border rounded-[2px] ${
                          !targetChannel.eqBypass
                            ? 'bg-[#1D2528] border-[#24E0E8] text-[#24E0E8]'
                            : 'bg-[#2C2E32] border-[#555] text-[#9CA3AF]'
                        }`}
                      >
                        EQ
                      </button>
                      <button
                        type="button"
                        onClick={() => upd({ eqLowDb: 0, eqLowMidDb: 0, eqHighMidDb: 0, eqHighDb: 0, eqBypass: false })}
                        className="flex-1 py-1 text-[10px] font-semibold bg-[#2C2E32] border border-[#555] text-[#E5E7EB] hover:bg-[#3A3D42] rounded-[2px]"
                      >
                        RESET
                      </button>
                    </div>
                    {isMasterSelected ? (
                      <div className="py-1 text-center text-[10px] font-mono border border-[#24E0E8]/40 bg-[#14282C]/50 text-[#24E0E8] rounded-[2px]">
                        Master LR
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => upd({ hpfEnabled: !targetChannel.hpfEnabled })}
                          className={`py-0.5 text-[10px] border rounded-[2px] ${
                            targetChannel.hpfEnabled ? 'border-[#24E0E8] text-[#24E0E8] bg-[#14282C]' : 'border-[#444] text-[#9CA3AF] bg-[#1D1F22]'
                          }`}
                        >
                          Low Cut
                        </button>
                        <div className="relative h-[16px] bg-[#181A1C] border border-[#32353B] flex items-center px-1">
                          <div
                            className="absolute left-0 top-0 bottom-0 bg-[#24E0E8]/70 pointer-events-none"
                            style={{ width: `${((targetChannel.hpfFreq - 20) / 380) * 100}%` }}
                          />
                          <input
                            type="range"
                            min={20}
                            max={400}
                            step={5}
                            value={targetChannel.hpfFreq}
                            onChange={(e) => upd({ hpfFreq: Number(e.target.value), hpfEnabled: true })}
                            aria-label="Low Cut Frequency"
                            className="absolute inset-0 w-full opacity-0 cursor-ew-resize"
                          />
                          <span className="relative z-10 w-full text-center font-mono text-[10px] text-white tabular-nums pointer-events-none">
                            {Math.round(targetChannel.hpfFreq)} Hz
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* 4 Band Columns matching screenshot colors: Cyan, Steel, Magenta, Amber */}
                  <div className="flex-1 flex items-end justify-center gap-2.5 min-w-0">
                    {bands.map((band) => {
                      const isActive = selectedEqBand === band.idx;
                      return (
                        <div
                          key={band.name}
                          onMouseDown={() => setSelectedEqBand(band.idx)}
                          className={`flex-1 min-w-[100px] max-w-[175px] flex flex-col gap-0.5 pl-2 border-l-2 transition-opacity ${
                            isActive ? 'opacity-100' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ borderColor: band.color }}
                        >
                          <div className="flex items-center gap-1">
                            <div
                              className="flex-1 text-[10px] font-semibold px-1.5 py-0.5 text-black rounded-[1px] cursor-pointer"
                              style={{ backgroundColor: isActive ? band.color : `${band.color}B8` }}
                            >
                              {band.name}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                band.setDb(0);
                              }}
                              title={`Reset ${band.name}`}
                              className="w-4 h-4 rounded-full border text-[8px] flex items-center justify-center border-[#4A4E55] text-[#9CA3AF] hover:text-white"
                              style={{ borderColor: band.db !== 0 ? band.color : undefined, color: band.db !== 0 ? band.color : undefined }}
                            >
                              ⏻
                            </button>
                          </div>
                          <select
                            value={band.mode}
                            onChange={(e) => band.setMode(e.target.value as EqBandMode)}
                            className="bg-[#1A1C1F] border border-[#3E4146] text-[10px] text-white px-1 py-0.5 outline-none"
                          >
                            <option value="LShv">LShv</option>
                            <option value="PEQ">PEQ</option>
                            <option value="VEQ">VEQ</option>
                            <option value="HShv">HShv</option>
                            <option value="LCut">LCut</option>
                            <option value="HCut">HCut</option>
                          </select>
                          <ScrubReadout
                            label="G"
                            display={`${band.db > 0 ? `+${band.db.toFixed(1)}` : band.db.toFixed(1)} dB`}
                            value={band.db}
                            min={-15}
                            max={15}
                            defaultValue={0}
                            sensitivity={0.18}
                            onChange={band.setDb}
                          />
                          <ScrubReadout
                            label="F"
                            display={`${formatFreq(band.freq)} Hz`}
                            value={band.freq}
                            min={20}
                            max={20000}
                            defaultValue={band.defaultFreq}
                            sensitivity={1.2}
                            logScale
                            onChange={band.setFreq}
                          />
                          <ScrubReadout
                            label="Q"
                            display={band.q.toFixed(1)}
                            value={band.q}
                            min={0.3}
                            max={10}
                            defaultValue={2.0}
                            sensitivity={0.05}
                            textColor="#E5E7EB"
                            onChange={band.setQ}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Right Active Band Horizontal Gain/Frequency/Quality bars */}
                  <div className="flex flex-col gap-1 w-[176px] shrink-0">
                    <div className="flex items-center justify-between px-1 py-0.5 bg-[#181A1E] border border-[#2C3038] rounded-[2px] text-[9.5px] font-mono">
                      <span className="font-bold" style={{ color: activeBand.color }}>
                        Band {activeBand.idx + 1} · {activeBand.name}
                      </span>
                      <span className="text-[#9CA3AF]">{activeBand.mode}</span>
                    </div>
                    {[
                      {
                        label: 'Gain',
                        readout: activeBand.db > 0 ? `+${activeBand.db.toFixed(1)}` : activeBand.db.toFixed(1),
                        pct: ((activeBand.db + 15) / 30) * 100,
                        val: activeBand.db,
                        min: -15,
                        max: 15,
                        step: 0.1,
                        bipolar: true,
                        onChange: activeBand.setDb,
                      },
                      {
                        label: 'Freq',
                        readout: formatFreq(activeBand.freq),
                        pct: ((Math.log10(activeBand.freq) - Math.log10(20)) / 3) * 100,
                        val: activeBand.freq,
                        min: 20,
                        max: 20000,
                        step: 10,
                        bipolar: false,
                        onChange: activeBand.setFreq,
                      },
                      {
                        label: 'Qual',
                        readout: activeBand.q.toFixed(1),
                        pct: ((activeBand.q - 0.3) / 9.7) * 100,
                        val: activeBand.q,
                        min: 0.3,
                        max: 10,
                        step: 0.1,
                        bipolar: false,
                        onChange: activeBand.setQ,
                      },
                    ].map((bar) => (
                      <div key={bar.label} className="flex items-center gap-1.5 text-[9px] text-[#9CA3AF]">
                        <span className="w-[24px] text-right shrink-0">{bar.label}</span>
                        <div className="relative flex-1 h-[10px] bg-[#181A1C] border border-[#0B0C0E] overflow-hidden">
                          {bar.bipolar ? (
                            <>
                              <div
                                className="absolute inset-y-0 pointer-events-none"
                                style={{
                                  left: `${Math.min(50, bar.pct)}%`,
                                  width: `${Math.max(1, Math.abs(bar.pct - 50))}%`,
                                  backgroundColor: activeBand.color,
                                }}
                              />
                              <span className="absolute inset-y-0 left-1/2 w-px bg-white/40 pointer-events-none" />
                            </>
                          ) : (
                            <div
                              className="absolute inset-y-0 left-0 pointer-events-none"
                              style={{ width: `${Math.max(2, Math.min(100, bar.pct))}%`, backgroundColor: activeBand.color }}
                            />
                          )}
                          <input
                            type="range"
                            min={bar.min}
                            max={bar.max}
                            step={bar.step}
                            value={bar.val}
                            onChange={(e) => bar.onChange(Number(e.target.value))}
                            className="absolute inset-0 w-full opacity-0 cursor-ew-resize"
                            aria-label={`${activeBand.name} ${bar.label}`}
                          />
                        </div>
                        <span className="w-[34px] font-mono text-[9px] text-white text-right tabular-nums shrink-0">
                          {bar.readout}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Iconic vertical rotated PEQ side badge (interactive bypass toggle) */}
              <button
                type="button"
                onClick={() => upd({ eqBypass: !targetChannel.eqBypass })}
                title={targetChannel.eqBypass ? 'Aktifkan 4-Band PEQ' : 'Bypass 4-Band PEQ'}
                className={`w-[20px] shrink-0 border flex items-center justify-center transition-colors ${
                  !targetChannel.eqBypass
                    ? 'bg-[#1D2528] border-[#24E0E8]/60 hover:border-[#24E0E8]'
                    : 'bg-[#23262A] border-[#32363C] hover:border-[#555]'
                }`}
              >
                <span className={`font-mono text-[10px] font-bold tracking-[0.2em] [writing-mode:vertical-rl] ${
                  !targetChannel.eqBypass ? 'text-[#24E0E8]' : 'text-[#6B7280]'
                }`}>
                  {targetChannel.eqBypass ? 'BYP' : 'PEQ'}
                </span>
              </button>
            </div>
          );
        })()}

        {/* COMP TAB (Matches X-AIR-Edit dynamics reference proportions) */}
        {tab === 'comp' && (
          <div className="flex items-stretch justify-between gap-5 w-full min-h-full py-2 px-4">
            <div className="flex flex-col gap-2 w-[148px] shrink-0 border-r border-[#1F2227] pr-4 justify-center">
              <button
                type="button"
                onClick={() => upd({ compEnabled: !targetChannel.compEnabled })}
                className={`py-2.5 px-2 text-xs font-bold border rounded-[2px] flex items-center justify-center gap-2 ${
                  targetChannel.compEnabled
                    ? 'bg-[#24E0E8] text-black border-[#67E8F9]'
                    : 'bg-[#42454A] text-white border-[#111]'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${targetChannel.compEnabled ? 'bg-black' : 'bg-[#1F2227]'}`} />
                Compressor
              </button>
              <span className="text-[11px] uppercase tracking-wider text-[#9CA3AF] text-center mt-0.5">Presets</span>
              {[
                { name: 'Kick', mode: 'Comp' as const, knee: 1, t: -16, r: 4, g: 2, mix: 100, a: 10, h: 10, rel: 120 },
                { name: 'Snare', mode: 'Comp' as const, knee: 1, t: -18, r: 4, g: 3, mix: 100, a: 8, h: 10, rel: 150 },
                { name: 'Bass', mode: 'Comp' as const, knee: 2, t: -15, r: 5, g: 2, mix: 100, a: 14, h: 10, rel: 180 },
                { name: 'Vocal', mode: 'Comp' as const, knee: 2, t: -20, r: 3.5, g: 2.5, mix: 100, a: 6, h: 10, rel: 140 },
              ].map((p) => {
                const activePreset =
                  targetChannel.compEnabled &&
                  targetChannel.compMode === p.mode &&
                  targetChannel.compKnee === p.knee &&
                  targetChannel.compThresholdDb === p.t &&
                  targetChannel.compRatio === p.r &&
                  targetChannel.compGainDb === p.g &&
                  targetChannel.compMix === p.mix &&
                  targetChannel.compAttackMs === p.a &&
                  targetChannel.compReleaseMs === p.rel;
                return (
                  <button
                    key={p.name}
                    type="button"
                    onClick={() =>
                      upd({
                        compEnabled: true,
                        compAutoTime: false,
                        compMode: p.mode,
                        compKnee: p.knee,
                        compThresholdDb: p.t,
                        compRatio: p.r,
                        compGainDb: p.g,
                        compMix: p.mix,
                        compAttackMs: p.a,
                        compHoldMs: p.h,
                        compReleaseMs: p.rel,
                      })
                    }
                    className={`py-1.5 text-xs border rounded-[2px] transition-colors ${
                      activePreset
                        ? 'bg-[#143038] border-[#24E0E8] text-[#24E0E8] font-semibold'
                        : 'bg-[#3C3F44] hover:bg-[#4B4F56] border-[#141517] text-white'
                    }`}
                  >
                    {p.name}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() =>
                  upd({
                    compEnabled: false,
                    compAutoTime: false,
                    compMode: 'Comp',
                    compKnee: 1,
                    compThresholdDb: -18,
                    compRatio: 3,
                    compMix: 100,
                    compGainDb: 0,
                    compAttackMs: 10,
                    compHoldMs: 10,
                    compReleaseMs: 151,
                    compScOn: false,
                    compScFreq: 990,
                    compScType: 5,
                    compScSrc: 'Self',
                  })
                }
                className="mt-0.5 py-1 text-[10px] font-semibold bg-[#23252A] hover:bg-[#2F3238] border border-[#3E4148] text-[#9CA3AF] hover:text-white rounded-[2px]"
              >
                Reset
              </button>
            </div>

            <div className="flex flex-col justify-between flex-[1.35] min-w-[340px] border-r border-[#1F2227] pr-5 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Gain</div>
              <div className="flex items-center justify-center gap-5">
                <div className="flex flex-col gap-2 w-[216px]">
                  <TransferCurve
                    mode="comp"
                    compMode={targetChannel.compMode}
                    knee={targetChannel.compKnee}
                    thresholdDb={targetChannel.compThresholdDb}
                    ratio={targetChannel.compRatio}
                    gainDb={targetChannel.compGainDb}
                    inputDb={livePreDb}
                    active={targetChannel.compEnabled}
                    height={116}
                  />
                  <div className="flex items-center justify-center gap-6 text-xs text-[#CBD5E1]">
                    {(['Comp', 'Exp'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          upd(
                            targetChannel.compAutoTime
                              ? { compMode: m, ...computeAutoCompTimes(targetChannel.compRatio, m) }
                              : { compMode: m },
                          )
                        }
                        className="flex items-center gap-2 hover:text-white"
                      >
                        <span className={`w-3.5 h-3.5 rounded-full border ${targetChannel.compMode === m ? 'bg-[#24E0E8] border-[#24E0E8]' : 'border-[#777]'}`} />
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col text-[11px] text-[#CBD5E1] justify-start gap-1.5">
                  {[0, 1, 2, 3, 4, 5].map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => upd({ compKnee: k })}
                      className="flex items-center gap-2 hover:text-white"
                    >
                      <span className={`w-3 h-3 rounded-full border ${targetChannel.compKnee === k ? 'bg-[#24E0E8] border-[#24E0E8]' : 'border-[#777]'}`} />
                      {k}
                    </button>
                  ))}
                  <span className="text-[10px] text-[#9CA3AF] mt-0.5">Knee</span>
                </div>
              </div>
              <div className="flex items-end justify-center gap-5">
                <XAirBarSlider
                  label="Threshold"
                  valueText={`${targetChannel.compThresholdDb.toFixed(1)} dB`}
                  value={targetChannel.compThresholdDb}
                  min={-60}
                  max={0}
                  defaultValue={-18}
                  step={1}
                  height={126}
                  width={28}
                  ticks={['-10', '-20', '-30', '-40', '-60']}
                  onChange={(v) => upd({ compThresholdDb: v })}
                />
                <div className="flex flex-col items-center gap-1">
                  <span className="font-mono text-[11px] font-medium text-[#F5A623] tabular-nums">
                    {Math.abs(meter?.gainReductionDb ?? 0).toFixed(1)}
                  </span>
                  <div className="relative flex flex-col justify-between items-end pr-0.5 w-9 h-[126px] bg-[#181A1C] border border-[#050607] overflow-hidden">
                    <div
                      className="absolute top-0 left-0 right-4 bg-[#F5A623]/90 transition-[height] duration-75"
                      style={{ height: `${Math.min(100, Math.abs(meter?.gainReductionDb ?? 0) * (100 / 18))}%` }}
                    />
                    {['3', '6', '9', '12', '15', '18'].map((t) => (
                      <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                        <span className="flex-1 h-px bg-[#4B4E54]" />
                        <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                      </div>
                    ))}
                  </div>
                  <span className="text-[11px] font-medium text-[#C5C8CE]">GR</span>
                </div>
                <XAirBarSlider
                  label="Ratio"
                  valueText={`${targetChannel.compRatio.toFixed(1)}`}
                  tooltipText={`${targetChannel.compRatio.toFixed(1)} : 1`}
                  value={targetChannel.compRatio}
                  min={1}
                  max={12}
                  defaultValue={3}
                  step={0.5}
                  height={126}
                  width={28}
                  ticks={['12', '9', '6', '3', '1']}
                  onChange={(v) =>
                    upd(
                      targetChannel.compAutoTime
                        ? { compRatio: v, ...computeAutoCompTimes(v, targetChannel.compMode) }
                        : { compRatio: v },
                    )
                  }
                />
                <XAirBarSlider
                  label="Mix"
                  valueText={`${targetChannel.compMix}%`}
                  value={targetChannel.compMix}
                  min={0}
                  max={100}
                  defaultValue={100}
                  step={1}
                  height={126}
                  width={28}
                  ticks={['100', '75', '50', '25', '0']}
                  onChange={(v) => upd({ compMix: v })}
                />
                <XAirBarSlider
                  label="Gain"
                  valueText={`${targetChannel.compGainDb >= 0 ? '+' : ''}${targetChannel.compGainDb.toFixed(1)} dB`}
                  value={targetChannel.compGainDb}
                  min={-6}
                  max={12}
                  defaultValue={0}
                  step={0.5}
                  height={126}
                  width={28}
                  ticks={['+12', '+6', '0', '-6']}
                  onChange={(v) => upd({ compGainDb: v })}
                />
              </div>
            </div>

            <div className="flex flex-col justify-between flex-1 min-w-[270px] border-r border-[#1F2227] pr-5 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Gain Envelope</div>
              <div className="flex items-start gap-3">
                <div className="flex flex-col gap-1.5 text-[11px] text-[#CBD5E1] pt-0.5">
                  {(['Lin', 'Log'] as const).map((sc) => {
                    const active = (targetChannel.compEnvScale ?? 'Log') === sc;
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => upd({ compEnvScale: sc })}
                        className="flex items-center gap-2 hover:text-white"
                      >
                        <span className={`w-3 h-3 rounded-full border ${active ? 'bg-[#24E0E8] border-[#24E0E8]' : 'border-[#777]'}`} />
                        {sc}
                      </button>
                    );
                  })}
                  <div className="h-2" />
                  {(['Peak', 'RMS'] as const).map((d) => {
                    const active = (targetChannel.compDetect ?? 'Peak') === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => upd({ compDetect: d })}
                        className="flex items-center gap-2 hover:text-white"
                      >
                        <span className={`w-3 h-3 rounded-full border ${active ? 'bg-[#24E0E8] border-[#24E0E8]' : 'border-[#777]'}`} />
                        {d}
                      </button>
                    );
                  })}
                </div>
                <div className="flex-1 flex flex-col gap-2">
                  <EnvelopeCurve
                    attackMs={targetChannel.compAttackMs}
                    holdMs={targetChannel.compHoldMs}
                    releaseMs={targetChannel.compReleaseMs}
                    maxAttack={120}
                    maxHold={500}
                    maxRelease={1000}
                    scale={targetChannel.compEnvScale ?? 'Log'}
                    height={108}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const next = !targetChannel.compAutoTime;
                      if (next) {
                        upd({
                          compAutoTime: true,
                          ...computeAutoCompTimes(targetChannel.compRatio, targetChannel.compMode),
                        });
                      } else {
                        upd({ compAutoTime: false });
                      }
                    }}
                    className={`py-1.5 text-xs font-semibold border rounded-[2px] ${
                      targetChannel.compAutoTime ? 'bg-[#24E0E8] border-[#67E8F9] text-black' : 'bg-[#3A3D42] border-[#111] text-[#E5E7EB]'
                    }`}
                  >
                    Auto Time
                  </button>
                </div>
              </div>
              <div className="flex items-end gap-5 justify-center">
                <XAirBarSlider
                  label="Attack"
                  valueText={`${targetChannel.compAttackMs} ms`}
                  value={targetChannel.compAttackMs}
                  min={1}
                  max={120}
                  defaultValue={10}
                  step={1}
                  height={126}
                  width={28}
                  disabled={Boolean(targetChannel.compAutoTime)}
                  ticks={['120', '90', '60', '30', '1']}
                  onChange={(v) => upd({ compAttackMs: v })}
                />
                <XAirBarSlider
                  label="Hold"
                  valueText={`${targetChannel.compHoldMs} ms`}
                  value={targetChannel.compHoldMs}
                  min={0}
                  max={500}
                  defaultValue={10}
                  step={5}
                  height={126}
                  width={28}
                  disabled={Boolean(targetChannel.compAutoTime)}
                  ticks={['500', '375', '250', '125', '0']}
                  onChange={(v) => upd({ compHoldMs: v })}
                />
                <XAirBarSlider
                  label="Release"
                  valueText={`${targetChannel.compReleaseMs} ms`}
                  value={targetChannel.compReleaseMs}
                  min={20}
                  max={1000}
                  defaultValue={151}
                  step={10}
                  height={126}
                  width={28}
                  disabled={Boolean(targetChannel.compAutoTime)}
                  ticks={['1k', '750', '500', '250', '20']}
                  onChange={(v) => upd({ compReleaseMs: v })}
                />
              </div>
            </div>

            <div className="flex flex-col justify-between w-[240px] shrink-0 gap-2">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">Side Chain Filter</div>
              <div>
                <SideChainCurve
                  freqHz={targetChannel.compScFreq ?? 990}
                  filterType={targetChannel.compScType ?? 5}
                  active={Boolean(targetChannel.compScOn)}
                  height={112}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs text-[#9CA3AF]">
                <button
                  type="button"
                  onClick={() => upd({ compScOn: !Boolean(targetChannel.compScOn) })}
                  className={`px-3 py-1 border rounded-[2px] ${
                    targetChannel.compScOn ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-semibold' : 'bg-[#2A2C30] border-[#444] text-[#CBD5E1]'
                  }`}
                >
                  Filter
                </button>
                <span className="text-[11px]">KeySrc</span>
                <select
                  value={targetChannel.compScSrc ?? 'Self'}
                  onChange={(e) => upd({ compScSrc: e.target.value })}
                  className="bg-[#1A1C1F] border border-[#3E4146] text-xs text-white px-2 py-1 outline-none"
                >
                  <option value="Self">Self</option>
                  {Array.from({ length: 16 }, (_, i) => `Ch ${String(i + 1).padStart(2, '0')}`).map((lbl) => (
                    <option key={lbl} value={lbl}>{lbl}</option>
                  ))}
                </select>
              </div>
              <div className="flex items-end justify-around">
                <XAirBarSlider
                  label="Type"
                  valueText={SC_TYPE_LABELS[Math.round(targetChannel.compScType ?? 5)] ?? 'BP W'}
                  tooltipText={SC_TYPE_LABELS[Math.round(targetChannel.compScType ?? 5)] ?? 'BP W'}
                  value={Math.round(targetChannel.compScType ?? 5)}
                  min={1}
                  max={6}
                  defaultValue={5}
                  step={1}
                  height={116}
                  width={28}
                  disabled={!targetChannel.compScOn}
                  ticks={['BPN', 'BPW', 'HC12', 'HC6', 'LC12', 'LC6']}
                  onChange={(v) => upd({ compScType: Math.round(v) })}
                />
                <XAirBarSlider
                  label="Frequency"
                  valueText={`${Math.round(targetChannel.compScFreq ?? 990)} Hz`}
                  value={targetChannel.compScFreq ?? 990}
                  min={40}
                  max={10000}
                  defaultValue={990}
                  step={20}
                  height={116}
                  width={28}
                  disabled={!targetChannel.compScOn}
                  ticks={['10k', '3k', '1k', '300', '40']}
                  onChange={(v) => upd({ compScFreq: v })}
                />
              </div>
            </div>
          </div>
        )}

        {/* SENDS TAB (Matches X-AIR Edit Tap-Point Matrix + Mini Faders proportions) */}
        {tab === 'sends' && (() => {
          const tapRows: SendTapPoint[] = ['Input', 'Pre EQ', 'Post EQ', 'Pre Fader', 'Post Fader', 'Sub Group'];
          if (!isSelectedInput) {
            return (
              <div className="flex flex-col items-center justify-center w-full min-h-full gap-3 text-center">
                <Globe className="w-9 h-9 text-[#24E0E8]/70" />
                <div className="text-sm font-semibold text-[#D1D5DB]">
                  Send Bus & FX hanya tersedia untuk kanal Input (01–16)
                </div>
                <div className="text-xs text-[#8C9098]">
                  Pilih salah satu kanal 01–16 di bawah untuk mengatur Bus 1–6, FX 1–4, dan titik tap.
                </div>
                <button
                  type="button"
                  onClick={() => onSelectChannel('ch-1')}
                  className="mt-1 px-4 py-1.5 text-[11px] font-semibold bg-[#143038] hover:bg-[#1A3E48] border border-[#24E0E8] text-[#24E0E8] rounded-[2px]"
                >
                  Pilih CH 01
                </button>
              </div>
            );
          }
          return (
            <div className="flex items-stretch justify-center gap-7 w-full min-h-full py-2 px-4">
              {/* Bus 1..6 */}
              <div className="flex flex-col justify-between pr-6 border-r border-[#1F2227]">
                <div className="flex items-center justify-between mb-1.5 pl-[76px]">
                  <span className="text-xs font-semibold tracking-wide text-[#E5D229]">Aux Bus 1–6 Sends</span>
                  <span className="text-[10px] font-mono text-[#8C9098]">Tap Point Matrix</span>
                </div>
                <div className="flex flex-col gap-1.5 pb-2.5 border-b border-[#23262B]">
                  {tapRows.map((tap) => (
                    <div key={tap} className="flex items-center gap-2 hover:bg-[#191C20] rounded-[1px] py-[1px]">
                      <span className="w-[68px] text-[11px] text-[#B8BCC4] text-right shrink-0">{tap}</span>
                      <div className="relative flex items-center">
                        <span className="absolute left-7 right-7 h-px bg-[#383B40] pointer-events-none" />
                        {master.busTaps.map((curTap, i) => (
                          <div key={i} className="w-[56px] flex items-center justify-center relative z-10">
                            <button
                              type="button"
                              title={`Bus ${i + 1}: ${tap}`}
                              onClick={() => {
                                const next = [...master.busTaps] as MasterState['busTaps'];
                                next[i] = tap;
                                onUpdateMaster({ busTaps: next });
                              }}
                              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                                curTap === tap
                                  ? 'bg-[#24E0E8] border-[#67E8F9] shadow-[0_0_5px_rgba(36,224,232,0.75)]'
                                  : 'bg-[#121315] border-[#6B7078] hover:border-[#B8BCC4]'
                              }`}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-end pl-[76px] pt-2.5">
                  {selectedChannel.busSends.map((s, i) => {
                    const busLv = Math.min(100, (masterMeter.busPeaks[i] ?? 0) * 140);
                    return (
                      <div key={i} className="flex flex-col items-center gap-1 w-[56px]">
                        <div className="w-[46px] text-center py-0.5 bg-[#E5D229] text-black text-[11px] font-bold rounded-[1px]">
                          Bus {i + 1}
                        </div>
                        <div className="w-[46px] h-[3px] bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#22C55E] transition-[width] duration-75" style={{ width: `${busLv}%` }} />
                        </div>
                        <MiniSendFader
                          value={s}
                          topText={s <= 0.001 ? '-oo dB' : `${formatDb(positionToDb(s))} dB`}
                          height={122}
                          onChange={(v) => {
                            const next = [...selectedChannel.busSends] as [number, number, number, number, number, number];
                            next[i] = v;
                            upd({ busSends: next });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* FX 1..4 */}
              <div className="flex flex-col justify-between pr-6 border-r border-[#1F2227]">
                <div className="flex items-center justify-between mb-1.5 pr-[76px]">
                  <span className="text-[10px] font-mono text-[#8C9098]">Tap Point Matrix</span>
                  <span className="text-xs font-semibold tracking-wide text-[#93C5FD]">FX 1–4 Sends</span>
                </div>
                <div className="flex flex-col gap-1.5 pb-2.5 border-b border-[#23262B]">
                  {tapRows.map((tap) => (
                    <div key={tap} className="flex items-center gap-2 hover:bg-[#191C20] rounded-[1px] py-[1px]">
                      <div className="relative flex items-center">
                        <span className="absolute left-7 right-7 h-px bg-[#383B40] pointer-events-none" />
                        {master.fxTaps.map((curTap, i) => (
                          <div key={i} className="w-[56px] flex items-center justify-center relative z-10">
                            <button
                              type="button"
                              title={`FX ${i + 1}: ${tap}`}
                              onClick={() => {
                                const next = [...master.fxTaps] as MasterState['fxTaps'];
                                next[i] = tap;
                                onUpdateMaster({ fxTaps: next });
                              }}
                              className={`w-3.5 h-3.5 rounded-full border transition-colors ${
                                curTap === tap
                                  ? 'bg-[#24E0E8] border-[#67E8F9] shadow-[0_0_5px_rgba(36,224,232,0.75)]'
                                  : 'bg-[#121315] border-[#6B7078] hover:border-[#B8BCC4]'
                              }`}
                            />
                          </div>
                        ))}
                      </div>
                      <span className="w-[68px] text-[11px] text-[#B8BCC4] shrink-0">{tap}</span>
                    </div>
                  ))}
                </div>

                <div className="flex items-end pt-2.5">
                  {selectedChannel.fxSends.map((s, i) => {
                    const fxLv = Math.min(100, (masterMeter.fxSendPeaks[i] ?? 0) * 140);
                    return (
                      <div key={i} className="flex flex-col items-center gap-1 w-[56px]">
                        <div className="w-[46px] text-center py-0.5 bg-[#2B8CE8] text-white text-[11px] font-bold rounded-[1px]">
                          FX {i + 1}
                        </div>
                        <div className="w-[46px] h-[3px] bg-[#0B0C0E] overflow-hidden">
                          <div className="h-full bg-[#24E0E8] transition-[width] duration-75" style={{ width: `${fxLv}%` }} />
                        </div>
                        <MiniSendFader
                          value={s}
                          topText={s <= 0.001 ? '-oo dB' : `${formatDb(positionToDb(s))} dB`}
                          height={122}
                          onChange={(v) => {
                            const next = [...selectedChannel.fxSends] as [number, number, number, number];
                            next[i] = v;
                            upd({ fxSends: next });
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="hidden md:flex flex-col items-center justify-between py-2 text-xs text-[#9CA3AF] w-[156px] shrink-0">
                <div className="w-full text-center pb-1.5 border-b border-[#23262B]">
                  <div className="font-mono text-[11px] font-bold text-[#24E0E8]">
                    CH {String(selectedChannel.index).padStart(2, '0')} · {selectedChannel.name}
                  </div>
                  <div className="text-[10px] text-[#8C9098] mt-0.5">
                    {selectedChannel.busSends.filter((v) => v > 0.01).length} Bus · {selectedChannel.fxSends.filter((v) => v > 0.01).length} FX aktif
                  </div>
                </div>

                <div className="flex flex-col items-center gap-2 text-center my-auto">
                  <Globe className="w-8 h-8 text-[#24E0E8]" />
                  <span className="text-[11px] leading-snug text-[#9CA3AF]">
                    Titik tap berlaku global untuk seluruh kanal input
                  </span>
                </div>

                <div className="w-full flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => onSwitchTab?.('fx')}
                    className="w-full py-1.5 px-3 text-[11px] font-semibold bg-[#14304C] hover:bg-[#1B3E62] border border-[#2B8CE8] text-[#93C5FD] rounded-[2px]"
                  >
                    Buka Rack FX
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      upd({
                        busSends: [0, 0, 0, 0, 0, 0],
                        fxSends: [0, 0, 0, 0],
                      })
                    }
                    className="w-full py-1.5 px-3 text-[11px] font-semibold bg-[#2C2E32] hover:bg-[#3B3E44] border border-[#4B4E54] text-[#E5E7EB] rounded-[2px]"
                  >
                    Reset Sends
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* MAIN TAB (Matches X-AIR Edit Main reference proportions) */}
        {tab === 'main' && isMasterSelected && (
          <div className="flex items-stretch justify-center gap-10 w-full min-h-full max-w-[1100px] mx-auto py-2.5 px-5">
            <div className="flex-1 flex flex-col items-center justify-center gap-4 min-w-[280px] pr-10 border-r border-[#1F2227]">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">
                Main Output · <span className="text-[#24E0E8] font-mono">LR</span>
              </div>
              <div className="w-full max-w-[260px] flex flex-col items-center gap-1.5">
                <span className="text-xs text-[#CBD5E1]">Balance</span>
                <span className="min-w-[68px] text-center font-mono text-xs text-white bg-[#16181A] border border-[#24E0E8] px-3 py-1 tabular-nums">
                  {formatPan(targetChannel.pan)}
                </span>
                <PanBowtie pan={targetChannel.pan} defaultPan={0} onChange={(pan) => upd({ pan })} />
              </div>
            </div>

            <div className="flex-1 flex flex-col items-center justify-center gap-4 min-w-[300px]">
              <div className="text-sm font-semibold text-[#D1D5DB]">Main LR Protection &amp; Output</div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onUpdateMaster({ limiterEnabled: !master.limiterEnabled })}
                  className={`px-5 py-2 text-xs font-semibold border rounded-[2px] ${
                    master.limiterEnabled
                      ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                      : 'bg-[#2C2E32] border-[#555] text-[#9CA3AF]'
                  }`}
                >
                  Master Limiter: {master.limiterEnabled ? 'ON' : 'OFF'}
                </button>
                <div className="px-4 py-2 bg-[#16181A] border border-[#2C2F34] font-mono text-xs text-[#24E0E8] tabular-nums">
                  Fader: {formatDb(master.faderDb)} dB
                </div>
              </div>
              <div className="text-xs text-[#8C9098] text-center max-w-[360px]">
                Auto Mix, DCA Groups, dan Mute Groups tidak diterapkan pada bus Master LR.
              </div>
            </div>
          </div>
        )}

        {tab === 'main' && !isMasterSelected && (
          <div className="flex items-stretch justify-center gap-10 w-full min-h-full max-w-[1200px] mx-auto py-2.5 px-5">
            <div className="flex flex-col items-center justify-center gap-4 min-w-[270px] pr-10 border-r border-[#1F2227]">
              <div className="text-sm font-semibold text-[#D1D5DB] text-center">
                Main Output · <span className="text-[#24E0E8] font-mono">{selectedChannel.stripKind === 'input' ? String(selectedChannel.index).padStart(2, '0') : ''} {selectedChannel.name}</span>
              </div>
              <div className="flex flex-col items-center gap-2">
                <span className="text-xs text-[#CBD5E1]">Main Stereo</span>
                <button
                  type="button"
                  onClick={() => upd({ mainAssign: !selectedChannel.mainAssign })}
                  className={`px-8 py-2 text-xs font-bold border rounded-[2px] transition-colors ${
                    selectedChannel.mainAssign
                      ? 'bg-[#E67E22] border-[#F5B041] text-black shadow-[0_0_8px_rgba(230,126,34,0.45)]'
                      : 'bg-[#2C2E32] border-[#555] text-[#9CA3AF]'
                  }`}
                >
                  LR
                </button>
              </div>
              <div className="w-full max-w-[260px] flex flex-col items-center gap-1.5">
                <span className="text-xs text-[#CBD5E1]">Panorama</span>
                <span className="font-mono text-xs text-white tabular-nums">{formatPan(selectedChannel.pan)}</span>
                <PanBowtie pan={selectedChannel.pan} defaultPan={defaultSelectedPan} onChange={(pan) => upd({ pan })} />
                {isSelectedLinked && (
                  <span className="text-[11px] text-[#24E0E8] font-mono">Stereo Linked ({isEvenSelected ? 'R' : 'L'})</span>
                )}
              </div>
            </div>

            <div className="flex-1 flex items-stretch gap-10 justify-center">
              <div className="flex flex-col items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#D1D5DB]">DCA Group</div>
                <div className="flex flex-col gap-3 my-auto">
                  {[1, 2, 3, 4].map((d) => {
                    const has = selectedChannel.dcaGroups.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          upd({
                            dcaGroups: has
                              ? selectedChannel.dcaGroups.filter((x) => x !== d)
                              : [...selectedChannel.dcaGroups, d],
                          })
                        }
                        className={`w-9 h-9 rounded-full border text-xs font-semibold ${
                          has ? 'bg-[#24E0E8] border-[#67E8F9] text-black' : 'bg-[#2A2C30] border-[#666] text-[#CBD5E1] hover:border-[#9CA3AF]'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#D1D5DB]">Mute Group</div>
                <div className="flex flex-col gap-3 my-auto">
                  {[1, 2, 3, 4].map((m) => {
                    const has = selectedChannel.muteGroups.includes(m);
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() =>
                          upd({
                            muteGroups: has
                              ? selectedChannel.muteGroups.filter((x) => x !== m)
                              : [...selectedChannel.muteGroups, m],
                          })
                        }
                        className={`w-9 h-9 rounded-[2px] border text-xs font-semibold ${
                          has ? 'bg-[#C91D1D] border-[#FF5A5A] text-white' : 'bg-[#2A2C30] border-[#666] text-[#CBD5E1] hover:border-[#9CA3AF]'
                        }`}
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col items-center justify-between gap-3">
                <div className="text-sm font-semibold text-[#D1D5DB]">Auto Mix</div>
                <div className="flex gap-3">
                  {(['X', 'Y'] as const).map((axis) => (
                    <button
                      key={axis}
                      type="button"
                      onClick={() => upd({ autoMix: selectedChannel.autoMix === axis ? 'none' : axis })}
                      className={`w-9 h-9 rounded-full border text-xs font-semibold ${
                        selectedChannel.autoMix === axis ? 'bg-[#24E0E8] border-[#67E8F9] text-black' : 'bg-[#2A2C30] border-[#666] text-[#CBD5E1] hover:border-[#9CA3AF]'
                      }`}
                    >
                      {axis}
                    </button>
                  ))}
                </div>
                <div className="flex items-end gap-5">
                  <XAirBarSlider
                    label="Weight"
                    valueText={`${selectedChannel.autoMixWeightDb >= 0 ? '+' : ''}${selectedChannel.autoMixWeightDb.toFixed(1)} dB`}
                    value={selectedChannel.autoMixWeightDb}
                    min={-12}
                    max={12}
                    defaultValue={0}
                    step={0.5}
                    height={132}
                    width={28}
                    bipolar
                    ticks={['+12', '+6', '0', '-6', '-12']}
                    onChange={(v) => upd({ autoMixWeightDb: v })}
                  />
                  {/* Live Auto-Mix Gain Reduction (GR) meter matching X-AIR Edit Main screenshot */}
                  <div className="flex flex-col items-center gap-1">
                    <span className="font-mono text-[11px] font-medium text-[#F5A623] tabular-nums whitespace-nowrap">
                      {(meter?.autoMixGrDb ?? 0).toFixed(1)}
                    </span>
                    <div className="relative flex flex-col justify-between items-end pr-0.5 w-9 h-[132px] bg-[#1B1D20] border border-[#050607] overflow-hidden">
                      <div
                        className="absolute top-0 left-0 right-4 bg-[#E68A30] transition-[height] duration-75"
                        style={{ height: `${Math.min(100, Math.abs(meter?.autoMixGrDb ?? 0) * (100 / 15))}%` }}
                      />
                      {['3', '6', '9', '12', '15'].map((t) => (
                        <div key={t} className="relative z-10 flex items-center gap-1 w-full">
                          <span className="flex-1 h-px bg-[#34373D]" />
                          <span className="font-mono text-[8px] text-[#9CA3AF] leading-none">{t}</span>
                        </div>
                      ))}
                    </div>
                    <span className="text-[11px] font-medium text-[#C5C8CE]">GR</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* FX 4-SLOT RACK (33 EFFECTS) + 31-BAND MASTER GEQ TAB */}
        {tab === 'fx' && (
          <FxRackView
            channels={channels}
            master={master}
            channelMeters={channelMeters}
            masterMeter={masterMeter}
            fxSubTab={fxSubTab}
            onChangeSubTab={setFxSubTab}
            onUpdateChannel={onUpdateChannel}
            onUpdateMaster={onUpdateMaster}
          />
        )}

        {/* METER BRIDGE TAB (Matches X-AIR Edit Meter layout with real Web Audio Analysers) */}
        {tab === 'meter' && (
          <MeterBridgeView
            channels={channels}
            selectedChannel={selectedChannel}
            master={master}
            channelMeters={channelMeters}
            masterMeter={masterMeter}
            onSelectChannel={onSelectChannel}
            onSwitchTab={onSwitchTab}
            onResetClips={onResetClips}
          />
        )}
      </div>

      <SideChannelMeter
        channel={targetChannel}
        meter={meter}
        isMaster={isMasterSelected}
        master={master}
        masterMeter={masterMeter}
        mode="out"
        onResetClip={onResetClips}
      />
    </div>
  );
};
