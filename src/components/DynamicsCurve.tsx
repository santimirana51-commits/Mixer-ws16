import React from 'react';
import type { GateMode } from '../types/mixer';

interface TransferCurveProps {
  mode: 'gate' | 'comp';
  gateMode?: GateMode;
  compMode?: 'Comp' | 'Exp';
  knee?: number;
  thresholdDb: number;
  ratio: number;
  rangeDb?: number;
  gainDb?: number;
  inputDb?: number;
  active: boolean;
  compact?: boolean;
  height?: number;
}

function evalTransferOutDb(
  db: number,
  mode: 'gate' | 'comp',
  gateMode: GateMode,
  compMode: 'Comp' | 'Exp',
  knee: number,
  thresholdDb: number,
  ratio: number,
  rangeDb: number,
  gainDb: number,
  active: boolean,
  minDb: number,
): number {
  let outDb = db;
  if (mode === 'comp' && active) {
    const kneeWidth = knee * 2.5;
    if (compMode === 'Comp') {
      const slope = 1 / Math.max(1, ratio) - 1;
      if (kneeWidth > 0 && Math.abs(db - thresholdDb) < kneeWidth / 2) {
        const x = db - thresholdDb + kneeWidth / 2;
        outDb = db + (slope * x * x) / (2 * kneeWidth);
      } else if (db > thresholdDb) {
        outDb = thresholdDb + (db - thresholdDb) / Math.max(1, ratio);
      }
    } else if (db < thresholdDb) {
      outDb = Math.max(minDb, thresholdDb - (thresholdDb - db) * Math.max(1, ratio));
    }
    outDb += gainDb;
  } else if (mode === 'gate' && active) {
    if (gateMode === 'Ducker') {
      if (db > thresholdDb) {
        outDb = Math.max(minDb, db - Math.min(rangeDb, (db - thresholdDb) * 1.15));
      }
    } else if (db < thresholdDb) {
      const under = thresholdDb - db;
      if (gateMode === 'Exp 2:1') {
        outDb = Math.max(minDb, db - Math.min(rangeDb, under * 1.0));
      } else if (gateMode === 'Exp 3:1') {
        outDb = Math.max(minDb, db - Math.min(rangeDb, under * 2.0));
      } else if (gateMode === 'Exp 4:1') {
        outDb = Math.max(minDb, db - Math.min(rangeDb, under * 3.0));
      } else {
        outDb = Math.max(minDb, db - Math.min(rangeDb, under * 6.0));
      }
    }
  }
  return Math.max(minDb, Math.min(0, outDb));
}

export const TransferCurve: React.FC<TransferCurveProps> = ({
  mode,
  gateMode = 'Gate',
  compMode = 'Comp',
  knee = 0,
  thresholdDb,
  ratio,
  rangeDb = 40,
  gainDb = 0,
  inputDb,
  active,
  compact = false,
  height,
}) => {
  const w = compact ? 64 : 132;
  const h = compact ? 38 : (height ?? 84);
  const minDb = mode === 'gate' ? -80 : -60;
  const spanDb = Math.abs(minDb);
  const mapDb = (db: number) => Math.max(0, Math.min(1, (db - minDb) / spanDb));

  const points: string[] = [];
  const step = mode === 'gate' ? 2 : 1.5;
  for (let db = minDb; db <= 0; db += step) {
    const outDb = evalTransferOutDb(
      db,
      mode,
      gateMode,
      compMode,
      knee,
      thresholdDb,
      ratio,
      rangeDb,
      gainDb,
      active,
      minDb,
    );
    const x = mapDb(db) * w;
    const y = (1 - mapDb(outDb)) * h;
    points.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }

  const threshX = mapDb(thresholdDb) * w;
  const hasLiveSignal = !compact && inputDb !== undefined && inputDb > minDb + 2;
  const liveOutDb = hasLiveSignal
    ? evalTransferOutDb(inputDb!, mode, gateMode, compMode, knee, thresholdDb, ratio, rangeDb, gainDb, active, minDb)
    : minDb;
  const dotX = mapDb(inputDb ?? minDb) * w;
  const dotY = (1 - mapDb(liveOutDb)) * h;

  const areaPath = `M 0,${h} L ${points.join(' L ')} L ${w},${h} Z`;
  const midGridDbs = mode === 'gate' ? [-20, -40, -60] : [-20, -40];

  return (
    <svg
      width="100%"
      height={compact ? '100%' : h}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      className="bg-[#090A0C] border border-[#2A2C30] block w-full"
    >
      <line x1={0} y1={h} x2={w} y2={0} stroke="rgba(255,255,255,0.12)" strokeWidth={1} />
      {!compact && (
        <>
          {midGridDbs.map((gdb) => {
            const p = mapDb(gdb);
            const gx = p * w;
            const gy = (1 - p) * h;
            return (
              <React.Fragment key={gdb}>
                <line x1={gx} y1={0} x2={gx} y2={h} stroke="rgba(255,255,255,0.06)" strokeWidth={0.7} />
                <line x1={0} y1={gy} x2={w} y2={gy} stroke="rgba(255,255,255,0.06)" strokeWidth={0.7} />
              </React.Fragment>
            );
          })}
          <line
            x1={threshX}
            y1={0}
            x2={threshX}
            y2={h}
            stroke={active ? 'rgba(36,224,232,0.34)' : 'rgba(156,163,175,0.2)'}
            strokeWidth={0.9}
            strokeDasharray="2 2"
          />
          <path d={areaPath} fill={active ? 'rgba(36,224,232,0.08)' : 'rgba(156,163,175,0.05)'} />
        </>
      )}
      <polyline
        points={points.join(' ')}
        fill="none"
        stroke={active ? '#24E0E8' : '#9CA3AF'}
        strokeWidth={compact ? 1.5 : 2}
      />
      {!compact && (
        <>
          <text x={4} y={h - 3} fill="#6B7280" fontSize="7" fontFamily="monospace">
            {minDb}
          </text>
          <text x={w - 3} y={9} textAnchor="end" fill="#6B7280" fontSize="7" fontFamily="monospace">
            0dB
          </text>
        </>
      )}
      {hasLiveSignal && (
        <circle
          cx={dotX}
          cy={dotY}
          r={3}
          fill={active ? '#F5A623' : '#9CA3AF'}
          stroke="#090A0C"
          strokeWidth={1}
        />
      )}
    </svg>
  );
};

interface EnvelopeCurveProps {
  attackMs: number;
  holdMs: number;
  releaseMs: number;
  maxAttack?: number;
  maxHold?: number;
  maxRelease?: number;
  scale?: 'Lin' | 'Log';
  height?: number;
}

export const EnvelopeCurve: React.FC<EnvelopeCurveProps> = ({
  attackMs,
  holdMs,
  releaseMs,
  maxAttack = 120,
  maxHold = 1000,
  maxRelease = 1200,
  scale = 'Log',
  height = 88,
}) => {
  const w = 160;
  const h = height;
  const norm = (val: number, max: number) => {
    const ratio = Math.max(0, Math.min(1, val / Math.max(1, max)));
    return scale === 'Log' ? Math.log10(1 + ratio * 9) : ratio;
  };

  const startX = 6;
  const ax = startX + 3 + norm(attackMs, maxAttack) * 38;
  const hx = ax + 3 + norm(holdMs, maxHold) * 48;
  const rx = hx + 4 + norm(releaseMs, maxRelease) * 52;
  const topY = Math.round(h * 0.18);
  const botY = h - 3;

  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="bg-[#090A0C] border border-[#2A2C30] block w-full">
      <line x1={w * 0.25} y1={0} x2={w * 0.25} y2={h} stroke="rgba(255,255,255,0.05)" strokeWidth={0.7} />
      <line x1={w * 0.5} y1={0} x2={w * 0.5} y2={h} stroke="rgba(255,255,255,0.05)" strokeWidth={0.7} />
      <line x1={w * 0.75} y1={0} x2={w * 0.75} y2={h} stroke="rgba(255,255,255,0.05)" strokeWidth={0.7} />
      <line x1={0} y1={h * 0.5} x2={w} y2={h * 0.5} stroke="rgba(255,255,255,0.06)" strokeWidth={0.7} />
      <polygon
        points={`${startX},${botY} ${ax.toFixed(1)},${topY} ${hx.toFixed(1)},${topY} ${rx.toFixed(1)},${botY}`}
        fill="rgba(36,224,232,0.34)"
      />
      <polyline
        points={`2,${botY} ${startX},${botY} ${ax.toFixed(1)},${topY} ${hx.toFixed(1)},${topY} ${rx.toFixed(1)},${botY} ${w - 2},${botY}`}
        fill="none"
        stroke="#24E0E8"
        strokeWidth={1.6}
      />
      <line x1={ax} y1={0} x2={ax} y2={h} stroke="#24E0E8" strokeWidth={0.8} strokeDasharray="2 2" opacity={0.55} />
      <line x1={hx} y1={0} x2={hx} y2={h} stroke="#24E0E8" strokeWidth={0.8} strokeDasharray="2 2" opacity={0.55} />
      <line x1={rx} y1={0} x2={rx} y2={h} stroke="#24E0E8" strokeWidth={0.8} strokeDasharray="2 2" opacity={0.35} />
      <text x={ax - 2} y={10} textAnchor="end" fill="#67E8F9" fontSize="7" fontFamily="monospace" opacity={0.8}>
        A
      </text>
      <text x={(ax + hx) / 2} y={10} textAnchor="middle" fill="#67E8F9" fontSize="7" fontFamily="monospace" opacity={0.8}>
        H
      </text>
      <text x={(hx + rx) / 2} y={10} textAnchor="middle" fill="#67E8F9" fontSize="7" fontFamily="monospace" opacity={0.65}>
        R
      </text>
      <text x={w - 5} y={11} textAnchor="end" fill="#6B7280" fontSize="7.5" fontFamily="monospace">
        {scale.toUpperCase()}
      </text>
    </svg>
  );
};

export const SideChainCurve: React.FC<{
  freqHz: number;
  filterType?: number; // 1=LC6, 2=LC12, 3=HC6, 4=HC12, 5=BP Wide, 6=BP Narrow
  active?: boolean;
  height?: number;
}> = ({
  freqHz,
  filterType = 5,
  active = false,
  height = 88,
}) => {
  const w = 156;
  const h = height;
  const fType = Math.max(1, Math.min(6, Math.round(filterType)));
  const logMin = Math.log10(20);
  const logMax = Math.log10(20000);
  const cx = ((Math.log10(Math.max(20, Math.min(20000, freqHz))) - logMin) / (logMax - logMin)) * w;
  const passY = Math.round(h * 0.22);
  const floorY = h - 1;

  const curvePoints: string[] = [];
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const f = Math.pow(10, logMin + t * (logMax - logMin));
    const ratio = f / Math.max(20, freqHz);
    let mag = 1;
    if (fType === 1) {
      // LC6 (6 dB/oct highpass)
      mag = ratio / Math.sqrt(1 + ratio * ratio);
    } else if (fType === 2) {
      // LC12 (12 dB/oct highpass)
      const r2 = ratio * ratio;
      mag = r2 / Math.sqrt(1 + r2 * r2);
    } else if (fType === 3) {
      // HC6 (6 dB/oct lowpass)
      mag = 1 / Math.sqrt(1 + ratio * ratio);
    } else if (fType === 4) {
      // HC12 (12 dB/oct lowpass)
      const r2 = ratio * ratio;
      mag = 1 / Math.sqrt(1 + r2 * r2);
    } else {
      // Bandpass (5 = Wide Q~1.2, 6 = Narrow Q~3.5)
      const q = fType === 6 ? 3.5 : 1.2;
      const diff = (ratio - 1 / ratio) * q;
      mag = 1 / Math.sqrt(1 + diff * diff);
    }
    const db = 20 * Math.log10(Math.max(0.02, mag));
    const normDb = Math.max(0, Math.min(1, (db + 30) / 30));
    const y = floorY - normDb * (floorY - passY);
    curvePoints.push(`${(t * w).toFixed(1)},${y.toFixed(1)}`);
  }

  const areaPath = `M 0 ${floorY} L ${curvePoints.join(' L ')} L ${w} ${floorY} Z`;
  const linePoints = curvePoints.join(' ');
  const labelMap: Record<number, string> = {
    1: 'LC6',
    2: 'LC12',
    3: 'HC6',
    4: 'HC12',
    5: 'BP W',
    6: 'BP N',
  };

  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="bg-[#090A0C] border border-[#2A2C30] block w-full">
      <line x1={0} y1={passY} x2={w} y2={passY} stroke="rgba(255,255,255,0.06)" strokeWidth={0.7} />
      <line x1={0} y1={h * 0.58} x2={w} y2={h * 0.58} stroke="rgba(255,255,255,0.06)" strokeWidth={0.7} />
      <path
        d={areaPath}
        fill={active ? 'rgba(36,224,232,0.28)' : 'rgba(180,185,195,0.16)'}
      />
      <polyline
        points={linePoints}
        fill="none"
        stroke={active ? '#24E0E8' : '#9CA3AF'}
        strokeWidth={1.6}
      />
      <line
        x1={cx}
        y1={0}
        x2={cx}
        y2={h}
        stroke={active ? '#24E0E8' : '#6B7280'}
        strokeWidth={0.8}
        strokeDasharray="2 2"
        opacity={0.75}
      />
      <text x={w - 5} y={11} textAnchor="end" fill={active ? '#24E0E8' : '#6B7280'} fontSize="8" fontFamily="monospace">
        {labelMap[fType]}
      </text>
    </svg>
  );
};

/** X-AIR Edit Pan Panorama Bowtie Display (seen in Main & Channel screenshots) */
export const PanBowtie: React.FC<{
  pan: number;
  onChange: (pan: number) => void;
  defaultPan?: number;
  compact?: boolean;
}> = ({ pan, onChange, defaultPan = 0, compact = false }) => {
  const [active, setActive] = React.useState(false);

  const handlePointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = (e.clientX - rect.left) / Math.max(1, rect.width);
    const next = Math.max(-1, Math.min(1, norm * 2 - 1));
    onChange(Number((Math.abs(next) < 0.04 ? 0 : next).toFixed(2)));
  };

  const posPct = ((pan + 1) / 2) * 100;
  const panInt = Math.round(pan * 100);
  const panText = panInt === 0 ? '0' : panInt > 0 ? `+${panInt}` : `${panInt}`;

  return (
    <div
      onMouseEnter={() => setActive(true)}
      onMouseLeave={() => setActive(false)}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        setActive(true);
        handlePointer(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) handlePointer(e);
      }}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
      }}
      onWheel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const dir = e.deltaY < 0 ? 1 : -1;
        const step = e.shiftKey ? 0.02 : 0.08;
        const next = Math.max(-1, Math.min(1, pan + dir * step));
        onChange(Number((Math.abs(next) < 0.03 ? 0 : next).toFixed(2)));
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onChange(defaultPan);
      }}
      title={`Pan: ${panText} · Seret/scroll roda mouse · Klik ganda: reset (${Math.round(defaultPan * 100)})`}
      className={`relative w-full bg-[#101113] border border-[#3E4146] cursor-ew-resize overflow-hidden ${
        compact ? 'h-[26px]' : 'h-[48px]'
      }`}
      style={{ touchAction: 'none' }}
    >
      <svg width="100%" height="100%" viewBox="0 0 100 40" preserveAspectRatio="none" className="opacity-35">
        <polygon points="0,0 50,20 0,40" fill="#9CA3AF" />
        <polygon points="100,0 50,20 100,40" fill="#9CA3AF" />
      </svg>
      <div
        className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[#E5E7EB] pointer-events-none"
        style={{ left: `calc(1px + ${(posPct / 100).toFixed(4)} * (100% - 2px))` }}
      />
      {active && (
        <span className="absolute inset-0 flex items-center justify-center font-mono text-[9px] font-bold text-[#24E0E8] drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)] pointer-events-none tabular-nums">
          {panText}
        </span>
      )}
    </div>
  );
};
