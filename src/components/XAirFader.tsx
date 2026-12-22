import React, { useCallback, useEffect, useRef, useState } from 'react';
import { dbToPosition, FADER_MAX_DB, FADER_MIN_DB, formatDb, positionToDb } from '../data/presets';
import { SliderCalloutBubble } from './XAirBarSlider';

interface XAirFaderProps {
  valueDb: number;
  onChange: (db: number) => void;
  label: string;
  stripeColor?: string;
  height?: number;
  fillHeight?: boolean;
  onInteract?: () => void;
  meterRms?: number;
  meterPeak?: number;
}

const TICKS = [
  { db: 10, text: '10' },
  { db: 5, text: '5' },
  { db: 0, text: '0' },
  { db: -5, text: '5' },
  { db: -10, text: '10' },
  { db: -20, text: '20' },
  { db: -30, text: '30' },
  { db: -50, text: '50' },
];

export const XAirFader: React.FC<XAirFaderProps> = ({
  valueDb,
  onChange,
  label,
  stripeColor = '#24E0E8',
  height = 196,
  fillHeight = false,
  onInteract,
  meterRms = 0,
  meterPeak = 0,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ lastY: number; curPos: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);
  const pos = dbToPosition(valueDb);
  const capH = 26;
  const usable = Math.max(20, height - capH);
  const capTopStyle = fillHeight
    ? `calc(${((1 - pos) * 100).toFixed(2)}% - ${((1 - pos) * capH).toFixed(2)}px)`
    : (1 - pos) * usable;

  useEffect(() => {
    if (!isDragging || !trackRef.current) return;
    setAnchorRect(trackRef.current.getBoundingClientRect());
  }, [isDragging, valueDb]);

  const rmsDb = meterRms > 0.0001 ? 20 * Math.log10(meterRms) : -60;
  const rmsRatio = Math.max(0, Math.min(1, (rmsDb + 54) / 60));
  const peakDb = meterPeak > 0.0001 ? 20 * Math.log10(meterPeak) : -60;
  const peakRatio = Math.max(0, Math.min(1, (peakDb + 54) / 60));

  const updateFromClientY = useCallback(
    (clientY: number, fine: boolean) => {
      const el = trackRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const span = Math.max(10, rect.height - capH);
      let p: number;
      if (fine && dragRef.current) {
        const dy = dragRef.current.lastY - clientY;
        p = Math.max(0, Math.min(1, dragRef.current.curPos + (dy / span) * 0.2));
      } else {
        const raw = 1 - (clientY - rect.top - capH / 2) / span;
        p = Math.max(0, Math.min(1, raw));
      }
      dragRef.current = { lastY: clientY, curPos: p };
      const db = positionToDb(p);
      const snapped = !fine && Math.abs(db) < 0.35 ? 0 : db;
      onChange(Number(snapped.toFixed(1)));
    },
    [onChange],
  );

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={FADER_MIN_DB}
      aria-valuemax={FADER_MAX_DB}
      aria-valuenow={valueDb}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onInteract?.();
        e.currentTarget.setPointerCapture(e.pointerId);
        setIsDragging(true);
        setAnchorRect(e.currentTarget.getBoundingClientRect());
        if (e.shiftKey) {
          dragRef.current = { lastY: e.clientY, curPos: pos };
        } else {
          updateFromClientY(e.clientY, false);
        }
      }}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        updateFromClientY(e.clientY, e.shiftKey);
      }}
      onPointerUp={(e) => {
        dragRef.current = null;
        setIsDragging(false);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
      onPointerCancel={() => {
        dragRef.current = null;
        setIsDragging(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          const dir = e.key === 'ArrowUp' ? 1 : -1;
          const step = e.shiftKey ? 0.2 : 1.0;
          const next = Math.max(FADER_MIN_DB, Math.min(FADER_MAX_DB, valueDb + dir * step));
          onChange(Number(next.toFixed(1)));
        } else if (e.key === '0' || e.key === 'Home') {
          e.preventDefault();
          onChange(0);
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onChange(0);
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.deltaY < 0 ? 1 : -1;
        const step = e.shiftKey ? 0.2 : 1.0;
        const next = Math.max(FADER_MIN_DB, Math.min(FADER_MAX_DB, valueDb + dir * step));
        onChange(Number(next.toFixed(1)));
      }}
      title="Seret/scroll roda mouse · Shift halus · Klik ganda 0.0 dB"
      className={`relative w-full select-none cursor-ns-resize flex justify-center focus:outline-none ${
        fillHeight ? 'h-full' : ''
      }`}
      style={fillHeight ? { minHeight: 120, touchAction: 'none' } : { height, touchAction: 'none' }}
    >
      {/* Horizontal dB Scale Ticks (symmetrically centered around the fader slot) */}
      <div className="absolute inset-x-0 pointer-events-none" style={{ top: capH / 2, bottom: capH / 2 }}>
        {TICKS.map((t) => {
          const tp = dbToPosition(t.db);
          const pct = (1 - tp) * 100;
          const isZero = t.db === 0;
          return (
            <div
              key={t.db}
              className="absolute inset-x-[3px] flex items-center -translate-y-1/2"
              style={{ top: `${pct}%` }}
            >
              {/* Left tick segment with label overlaid outside so groove stays dead-center */}
              <div className="relative flex-1 flex items-center justify-end pr-[7px]">
                <span
                  className={`font-mono text-[8px] leading-none tabular-nums mr-0.5 shrink-0 ${
                    isZero ? 'text-white font-semibold' : 'text-[#8C9098]'
                  }`}
                >
                  {t.text}
                </span>
                <span className={`h-px flex-1 min-w-[3px] ${isZero ? 'bg-white/75' : 'bg-[#646870]'}`} />
              </div>
              {/* Right tick segment matching left side symmetrically around slot center */}
              <div className="relative flex-1 flex items-center pl-[7px]">
                <span className={`h-px flex-1 min-w-[3px] ${isZero ? 'bg-white/75' : 'bg-[#646870]'}`} />
                <span className="font-mono text-[8px] leading-none tabular-nums ml-0.5 shrink-0 opacity-0 select-none">
                  {t.text}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Recessed center fader groove */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-[6px] bg-[#08090B] border-x border-[#16181B] overflow-hidden"
        style={{ top: 6, bottom: 6 }}
      >
        {/* Live green/amber/red thin meter inside the fader slot */}
        <div
          className="absolute left-[1px] right-[1px] bottom-0 transition-[height] duration-75"
          style={{
            height: `${rmsRatio * 100}%`,
            background:
              peakRatio > 0.88
                ? '#EF4444'
                : peakRatio > 0.72
                  ? 'linear-gradient(to top, #22C55E, #EAB308)'
                  : '#22C55E',
          }}
        />
      </div>

      {/* Iconic X-AIR Edit brushed silver metallic fader cap */}
      <div
        className="absolute left-1/2 -translate-x-1/2 w-[22px] rounded-[2px] border border-[#141517] pointer-events-none shadow-[0_3px_6px_rgba(0,0,0,0.75)] flex flex-col justify-center overflow-hidden"
        style={{
          top: capTopStyle,
          height: capH,
          background:
            'linear-gradient(to bottom, #7B7E84 0%, #D9DBDE 18%, #A2A6AC 40%, #EFF1F3 50%, #9A9EA4 62%, #D4D6DA 82%, #66696F 100%)',
        }}
      >
        <div className="w-full h-[2px]" style={{ backgroundColor: stripeColor }} />
      </div>

      <SliderCalloutBubble
        visible={isDragging}
        anchorRect={anchorRect}
        knobNorm={pos}
        capHeight={capH}
        text={`${valueDb > 0 ? '+' : ''}${formatDb(valueDb)} dB`}
      />
    </div>
  );
};
