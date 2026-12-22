import React from 'react';

interface LevelMeterProps {
  /** Linear peak hold 0..1.5 */
  peak: number;
  /** Linear RMS level 0..1.5 */
  rms: number;
  clipped?: boolean;
  onResetClip?: () => void;
  height?: number;
  width?: number;
  fillHeight?: boolean;
}

const SEGMENTS = 18;

function linearToMeterRatio(lin: number): number {
  if (lin <= 0.0001) return 0;
  const db = 20 * Math.log10(lin);
  // Display range: -48 dB to +3 dB
  return Math.max(0, Math.min(1, (db + 48) / 51));
}

export const LevelMeter: React.FC<LevelMeterProps> = ({
  peak,
  rms,
  clipped = false,
  onResetClip,
  height = 176,
  width = 8,
  fillHeight = false,
}) => {
  const rmsRatio = linearToMeterRatio(rms * 1.35);
  const peakRatio = linearToMeterRatio(peak);
  const activeCount = Math.round(rmsRatio * SEGMENTS);
  const peakIndex = peakRatio > 0.02 ? Math.min(SEGMENTS - 1, Math.floor(peakRatio * SEGMENTS)) : -1;

  return (
    <div className={`flex flex-col items-center gap-1 select-none ${fillHeight ? 'h-full min-h-0' : ''}`}>
      {/* Clip LED */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onResetClip?.();
        }}
        title={clipped ? 'Clip terdeteksi — klik untuk reset' : 'Indikator clip'}
        className={`rounded-[1px] shrink-0 transition-colors ${
          clipped
            ? 'bg-[#EF4444] shadow-[0_0_6px_rgba(239,68,68,0.8)]'
            : 'bg-[#261A1C] hover:bg-[#3A2326]'
        }`}
        style={{ width, height: 5 }}
      />

      {/* Segmented bar */}
      <div
        className={`flex flex-col-reverse justify-between rounded-[2px] bg-[#0B0D10] p-[1px] border border-[#22262E] ${
          fillHeight ? 'flex-1 min-h-[120px]' : ''
        }`}
        style={fillHeight ? { width: width + 2 } : { width: width + 2, height: height - 10 }}
      >
        {Array.from({ length: SEGMENTS }).map((_, idx) => {
          const isLit = idx < activeCount || idx === peakIndex;
          const isHot = idx >= SEGMENTS - 2; // Red clip zone
          const isWarm = idx >= SEGMENTS - 6 && !isHot; // Amber headroom zone

          let bg = '#1A1E24';
          if (isLit) {
            if (isHot) bg = '#EF4444';
            else if (isWarm) bg = '#E59534';
            else bg = '#22C55E';
          }

          return (
            <div
              key={idx}
              className="w-full rounded-[1px]"
              style={{
                height: '4%',
                minHeight: 3,
                backgroundColor: bg,
                opacity: isLit ? (idx === peakIndex && idx >= activeCount ? 0.95 : 1) : 0.75,
              }}
            />
          );
        })}
      </div>
    </div>
  );
};
