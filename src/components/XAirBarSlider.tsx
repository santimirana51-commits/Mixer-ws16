import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export const SliderCalloutBubble: React.FC<{
  visible: boolean;
  anchorRect: DOMRect | null;
  knobNorm: number; // 0 = bottom, 1 = top
  capHeight?: number;
  text: string;
}> = ({ visible, anchorRect, knobNorm, capHeight = 10, text }) => {
  if (!visible || !anchorRect || typeof document === 'undefined') return null;

  const usableH = Math.max(10, anchorRect.height - capHeight);
  const knobCenterY = anchorRect.bottom - capHeight / 2 - knobNorm * usableH;
  const preferLeft = anchorRect.right + 96 > window.innerWidth;
  const left = preferLeft ? anchorRect.left - 8 : anchorRect.right + 8;

  return createPortal(
    <div
      className="fixed z-[9999] pointer-events-none select-none"
      style={{
        left,
        top: knobCenterY,
        transform: preferLeft ? 'translate(-100%, -50%)' : 'translate(0, -50%)',
      }}
    >
      <div className="relative bg-[#EBE9D8] text-[#0B0C0E] border border-[#232529] rounded-[4px] px-2 py-[2px] font-sans font-bold text-[11px] leading-tight tabular-nums whitespace-nowrap shadow-[0_2px_8px_rgba(0,0,0,0.65)]">
        {text}
        {preferLeft ? (
          <svg
            width="6"
            height="10"
            viewBox="0 0 6 10"
            className="absolute -right-[6px] top-1/2 -translate-y-1/2 block"
          >
            <polygon points="0,0 6,5 0,10" fill="#232529" />
            <polygon points="0,1 5,5 0,9" fill="#EBE9D8" />
          </svg>
        ) : (
          <svg
            width="6"
            height="10"
            viewBox="0 0 6 10"
            className="absolute -left-[6px] top-1/2 -translate-y-1/2 block"
          >
            <polygon points="6,0 0,5 6,10" fill="#232529" />
            <polygon points="6,1 1,5 6,9" fill="#EBE9D8" />
          </svg>
        )}
      </div>
    </div>,
    document.body,
  );
};

interface XAirBarSliderProps {
  label?: string;
  valueText?: string;
  tooltipText?: string;
  value: number;
  min: number;
  max: number;
  defaultValue?: number;
  step?: number;
  height?: number;
  width?: number;
  bipolar?: boolean;
  color?: string;
  ticks?: string[];
  disabled?: boolean;
  onChange: (val: number) => void;
}

export const XAirBarSlider: React.FC<XAirBarSliderProps> = ({
  label,
  valueText,
  tooltipText,
  value,
  min,
  max,
  defaultValue,
  step = 0.1,
  height = 96,
  width = 26,
  bipolar = false,
  color = '#24E0E8',
  ticks,
  disabled = false,
  onChange,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ lastY: number; curVal: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [anchorRect, setAnchorRect] = useState<DOMRect | null>(null);

  const clamped = Math.max(min, Math.min(max, value));
  const norm = (clamped - min) / (max - min || 1);
  const capH = width <= 14 ? 8 : width >= 24 ? 12 : 10;

  useEffect(() => {
    if (!isDragging || !trackRef.current) return;
    setAnchorRect(trackRef.current.getBoundingClientRect());
  }, [isDragging, value]);

  const updateFromAbsoluteY = useCallback(
    (clientY: number) => {
      if (disabled || !trackRef.current) return;
      const rect = trackRef.current.getBoundingClientRect();
      const span = Math.max(1, rect.height - capH);
      const raw = 1 - (clientY - rect.top - capH / 2) / span;
      const t = Math.max(0, Math.min(1, raw));
      let next = min + t * (max - min);
      if (step > 0) next = Math.round(next / step) * step;
      next = Math.max(min, Math.min(max, next));
      dragRef.current = { lastY: clientY, curVal: next };
      onChange(Number(next.toFixed(3)));
    },
    [capH, disabled, max, min, onChange, step],
  );

  const updateFromDelta = useCallback(
    (clientY: number, fine: boolean) => {
      if (disabled || !trackRef.current || !dragRef.current) return;
      if (!fine) {
        updateFromAbsoluteY(clientY);
        return;
      }
      const rect = trackRef.current.getBoundingClientRect();
      const dy = dragRef.current.lastY - clientY;
      const delta = (dy / Math.max(1, rect.height)) * (max - min) * 0.2;
      const rawNext = Math.max(min, Math.min(max, dragRef.current.curVal + delta));
      dragRef.current = { lastY: clientY, curVal: rawNext };
      const snapped = step > 0 ? Math.round(rawNext / (step * 0.5 || 0.05)) * (step * 0.5 || 0.05) : rawNext;
      onChange(Number(Math.max(min, Math.min(max, snapped)).toFixed(3)));
    },
    [disabled, max, min, onChange, step, updateFromAbsoluteY],
  );

  const fillBottomPct = bipolar ? Math.min(norm, 0.5) * 100 : 0;
  const fillHeightPct = bipolar ? Math.abs(norm - 0.5) * 100 : norm * 100;
  const calloutLabel = tooltipText ?? valueText ?? `${clamped.toFixed(1)}`;

  return (
    <div className={`inline-flex items-start select-none ${disabled ? 'opacity-40' : ''}`}>
      <div className="flex flex-col items-center gap-1">
        {valueText && (
          <span className="font-mono text-[11px] font-medium text-[#E5E7EB] tabular-nums whitespace-nowrap leading-none">
            {valueText}
          </span>
        )}

        <div className="relative flex items-center">
          <div
            ref={trackRef}
            role="slider"
            tabIndex={disabled ? -1 : 0}
            aria-label={label ?? 'Slider'}
            aria-valuemin={min}
            aria-valuemax={max}
            aria-valuenow={clamped}
            onPointerDown={(e) => {
              if (disabled) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture(e.pointerId);
              setIsDragging(true);
              setAnchorRect(e.currentTarget.getBoundingClientRect());
              if (e.shiftKey) {
                dragRef.current = { lastY: e.clientY, curVal: clamped };
              } else {
                updateFromAbsoluteY(e.clientY);
              }
            }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              updateFromDelta(e.clientY, e.shiftKey);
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
            onDoubleClick={() => {
              if (!disabled && defaultValue !== undefined) onChange(defaultValue);
            }}
            title="Seret · Shift+Seret untuk presisi halus · Klik ganda reset"
            className={`relative bg-[#1B1D20] border border-[#050607] box-border ${
              disabled ? 'cursor-not-allowed' : 'cursor-ns-resize'
            }`}
            style={{ width, height, touchAction: 'none' }}
          >
            {/* Clipped interior for active fill + zero notch */}
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
              <div
                className="absolute left-0 right-0"
                style={{
                  bottom: `${fillBottomPct}%`,
                  height: `${fillHeightPct}%`,
                  backgroundColor: color,
                }}
              />
              {bipolar && (
                <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-white/45" />
              )}
            </div>

            {/* Brushed metallic silver fader knob (kenop) */}
            <div
              className="absolute -left-[2px] -right-[2px] rounded-[1px] border border-[#0B0C0E] shadow-[0_2px_3px_rgba(0,0,0,0.8)] pointer-events-none flex items-center"
              style={{
                height: capH,
                bottom: `calc(${(norm * 100).toFixed(2)}% - ${(norm * capH).toFixed(2)}px)`,
                background:
                  'linear-gradient(180deg, #F3F4F6 0%, #B4BAC2 22%, #686D74 42%, #1E2024 46%, #1E2024 54%, #F8FAFC 58%, #CBD0D6 80%, #7C8188 100%)',
              }}
            />
          </div>
        </div>

        {label && (
          <span className="text-[11px] font-medium text-[#C5C8CE] whitespace-nowrap tracking-tight leading-none">
            {label}
          </span>
        )}
      </div>

      {ticks && ticks.length > 0 && (
        <div
          className="relative ml-1 font-mono text-[9px] leading-none text-[#9CA3AF] tabular-nums pointer-events-none shrink-0"
          style={{
            height,
            marginTop: valueText ? 15 : 0, // 11px text + 4px gap
            minWidth: 24,
          }}
        >
          <div className="absolute inset-x-0" style={{ top: capH / 2, bottom: capH / 2 }}>
            {ticks.map((t, i) => {
              const pct = ticks.length > 1 ? (i / (ticks.length - 1)) * 100 : 50;
              return (
                <span
                  key={`${t}-${i}`}
                  className="absolute left-0 flex items-center gap-0.5 -translate-y-1/2 whitespace-nowrap"
                  style={{ top: `${pct}%` }}
                >
                  <span className="w-1.5 h-px bg-[#5B6068]" />
                  <span>{t}</span>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <SliderCalloutBubble
        visible={isDragging}
        anchorRect={anchorRect}
        knobNorm={norm}
        capHeight={capH}
        text={calloutLabel}
      />
    </div>
  );
};
