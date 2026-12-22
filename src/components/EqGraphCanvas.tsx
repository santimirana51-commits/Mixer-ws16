import React, { useEffect, useRef, useState } from 'react';
import { formatFreqShort } from '../data/presets';
import type { ChannelState, EqBandMode } from '../types/mixer';

export type RtaMode = 'bar' | 'spec' | 'fall';
export type RtaResolution = '31' | '61' | '100';
export type RtaDecay = 'fast' | 'med' | 'slow';
export type RtaColorMode = 'thermal' | 'classic';

interface EqGraphCanvasProps {
  channel: ChannelState;
  getFftData: () => Uint8Array | null;
  showRta: boolean;
  rtaPostEq: boolean;
  rtaSpecMode?: boolean;
  rtaMode?: RtaMode;
  rtaResolution?: RtaResolution;
  rtaDecay?: RtaDecay;
  rtaPeakHold?: boolean;
  rtaGainDb?: number;
  rtaColorMode?: RtaColorMode;
  rtaEqFill?: boolean;
  clearPeakSeq?: number;
  onChangeChannel: (patch: Partial<ChannelState>) => void;
  onSelectBand?: (idx: 0 | 1 | 2 | 3) => void;
  sampleRate?: number;
  compact?: boolean;
}

const MIN_FREQ = 20;
const MAX_FREQ = 20000;
const MIN_DB = -15;
const MAX_DB = 15;

// Full X-AIR Edit frequency & dB grid
const GRID_FREQS = [20, 40, 60, 80, 100, 200, 400, 600, 800, 1000, 2000, 4000, 6000, 8000, 10000, 20000];
const LABELED_FREQS = new Set([20, 40, 60, 80, 100, 200, 400, 600, 800, 1000, 2000, 4000, 6000, 8000, 10000, 20000]);
const GRID_DBS = [-15, -10, -5, 0, 5, 10, 15];

// X-AIR RTA Reference square badge colors: 1=Cyan, 2=Green, 3=Yellow, 4=Magenta
export const EQ_BAND_COLORS = ['#24E0E8', '#38D94B', '#FACC15', '#E855E8'];

function freqToX(freq: number, left: number, plotW: number): number {
  const logMin = Math.log10(MIN_FREQ);
  const logMax = Math.log10(MAX_FREQ);
  const clamped = Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq));
  return left + ((Math.log10(clamped) - logMin) / (logMax - logMin)) * plotW;
}

function xToFreq(x: number, left: number, plotW: number): number {
  const logMin = Math.log10(MIN_FREQ);
  const logMax = Math.log10(MAX_FREQ);
  const t = Math.max(0, Math.min(1, (x - left) / Math.max(1, plotW)));
  return Math.pow(10, logMin + t * (logMax - logMin));
}

function dbToY(db: number, top: number, plotH: number): number {
  const clamped = Math.max(MIN_DB, Math.min(MAX_DB, db));
  return top + ((MAX_DB - clamped) / (MAX_DB - MIN_DB)) * plotH;
}

function yToDb(y: number, top: number, plotH: number): number {
  const t = Math.max(0, Math.min(1, (y - top) / Math.max(1, plotH)));
  return MAX_DB - t * (MAX_DB - MIN_DB);
}

function evalBandDb(freq: number, mode: EqBandMode, gainDb: number, centerFreq: number, q: number): number {
  const logF = Math.log2(freq);
  const logC = Math.log2(Math.max(20, centerFreq));
  if (mode === 'LCut') {
    const ratio = freq / Math.max(20, centerFreq);
    const mag = 1 / Math.sqrt(1 + Math.pow(1 / Math.max(0.01, ratio), 4));
    return 20 * Math.log10(Math.max(0.02, mag));
  }
  if (mode === 'HCut') {
    const ratio = freq / Math.max(20, centerFreq);
    const mag = 1 / Math.sqrt(1 + Math.pow(Math.max(0.01, ratio), 4));
    return 20 * Math.log10(Math.max(0.02, mag));
  }
  if (mode === 'LShv') {
    return gainDb / (1 + Math.exp((logF - logC) * 2.1));
  }
  if (mode === 'HShv') {
    return gainDb / (1 + Math.exp(-(logF - logC) * 2.1));
  }
  // PEQ / VEQ bell
  const d = logF - logC;
  const width = (mode === 'VEQ' ? 1.95 : 1.6) / Math.max(0.5, q);
  return gainDb * Math.exp(-(d * d) / Math.max(0.08, width * width));
}

export function evaluateEqDb(freq: number, ch: ChannelState): number {
  let db = 0;

  if (ch.hpfEnabled && ch.hpfFreq > 20) {
    const ratio = freq / ch.hpfFreq;
    const mag = 1 / Math.sqrt(1 + Math.pow(1 / Math.max(0.01, ratio), 4));
    db += 20 * Math.log10(Math.max(0.02, mag));
  }

  if (ch.eqBypass) return db;

  db += evalBandDb(freq, ch.eqLowMode, ch.eqLowDb, ch.eqLowFreq, ch.eqLowQ);
  db += evalBandDb(freq, ch.eqLowMidMode, ch.eqLowMidDb, ch.eqLowMidFreq, ch.eqLowMidQ);
  db += evalBandDb(freq, ch.eqHighMidMode, ch.eqHighMidDb, ch.eqHighMidFreq, ch.eqHighMidQ);
  db += evalBandDb(freq, ch.eqHighMode, ch.eqHighDb, ch.eqHighFreq, ch.eqHighQ);

  return db;
}

/**
 * X-AIR Edit thermal heatmap spectrum palette (amplitude 0..1 -> Blue, Cyan, Green, Yellow, Red).
 */
function thermalRgb(norm: number): [number, number, number] {
  const n = Math.max(0, Math.min(1, norm));
  const stops: [number, number, number, number][] = [
    [0.0, 0, 42, 175],
    [0.2, 0, 108, 255],
    [0.42, 0, 218, 255],
    [0.62, 34, 232, 74],
    [0.8, 250, 224, 0],
    [0.92, 255, 110, 15],
    [1.0, 245, 34, 34],
  ];
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (n <= b[0]) {
      const t = (n - a[0]) / Math.max(0.0001, b[0] - a[0]);
      return [
        Math.round(a[1] + (b[1] - a[1]) * t),
        Math.round(a[2] + (b[2] - a[2]) * t),
        Math.round(a[3] + (b[3] - a[3]) * t),
      ];
    }
  }
  return [245, 34, 34];
}

function getBarColor(norm: number, alpha: number, colorMode: RtaColorMode, postEq: boolean): string {
  if (colorMode === 'classic') {
    return postEq
      ? `rgba(36, 224, 232, ${alpha.toFixed(3)})`
      : `rgba(242, 140, 40, ${alpha.toFixed(3)})`;
  }
  const [r, g, b] = thermalRgb(norm);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
}

function sampleFftNormalized(
  fft: Uint8Array,
  f0: number,
  f1: number,
  nyquist: number,
  gainOffsetNorm: number
): number {
  const bins = fft.length;
  const rawIdx0 = (f0 / nyquist) * bins;
  const rawIdx1 = (f1 / nyquist) * bins;

  let val = 0;
  if (rawIdx1 - rawIdx0 < 1) {
    // Sub-bin interpolation so low frequencies (20–120 Hz) never show empty gaps
    const mid = Math.max(0, Math.min(bins - 1, (rawIdx0 + rawIdx1) * 0.5));
    const i0 = Math.floor(mid);
    const i1 = Math.min(bins - 1, i0 + 1);
    const frac = mid - i0;
    val = (fft[i0] * (1 - frac) + fft[i1] * frac) / 255;
  } else {
    const b0 = Math.max(0, Math.min(bins - 1, Math.floor(rawIdx0)));
    const b1 = Math.max(b0 + 1, Math.min(bins, Math.ceil(rawIdx1)));
    let maxVal = 0;
    for (let b = b0; b < b1; b++) {
      if (fft[b] > maxVal) maxVal = fft[b];
    }
    val = maxVal / 255;
  }

  return Math.max(0, Math.min(1, val + gainOffsetNorm));
}

function formatReadoutFreq(hz: number): string {
  if (hz >= 1000) return `${(hz / 1000).toFixed(hz >= 10000 ? 1 : 2)}k`;
  return `${Math.round(hz)} Hz`;
}

export const EqGraphCanvas: React.FC<EqGraphCanvasProps> = ({
  channel,
  getFftData,
  showRta,
  rtaPostEq,
  rtaSpecMode = false,
  rtaMode,
  rtaResolution = '100',
  rtaDecay = 'med',
  rtaPeakHold = true,
  rtaGainDb = 0,
  rtaColorMode = 'thermal',
  rtaEqFill = true,
  clearPeakSeq = 0,
  onChangeChannel,
  onSelectBand,
  sampleRate = 48000,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const waterfallRef = useRef<HTMLCanvasElement | null>(null);
  const smoothBarsRef = useRef<Float32Array>(new Float32Array(128));
  const peakBarsRef = useRef<Float32Array>(new Float32Array(128));
  const peakHoldTimeRef = useRef<Float32Array>(new Float32Array(128));
  const lastFrameRef = useRef<number>(performance.now());
  const prevClearSeqRef = useRef<number>(clearPeakSeq);
  const peakTextRef = useRef<{ freq: number; db: number; valid: boolean }>({ freq: 0, db: -90, valid: false });
  const hoverPosRef = useRef<{ x: number; y: number } | null>(null);

  const [draggingBand, setDraggingBand] = useState<number | null>(null); // 0 = LC, 1..4 = EQ bands
  const [hoverBand, setHoverBand] = useState<number | null>(null);

  const effectiveMode: RtaMode = rtaMode ?? (rtaSpecMode ? 'spec' : 'bar');

  // Keep latest props in a ref so the single rAF loop never restarts on drag/state updates
  const latestRef = useRef({
    channel,
    getFftData,
    showRta,
    rtaPostEq,
    effectiveMode,
    rtaResolution,
    rtaDecay,
    rtaPeakHold,
    rtaGainDb,
    rtaColorMode,
    rtaEqFill,
    sampleRate,
    compact,
    draggingBand,
    hoverBand,
  });
  latestRef.current = {
    channel,
    getFftData,
    showRta,
    rtaPostEq,
    effectiveMode,
    rtaResolution,
    rtaDecay,
    rtaPeakHold,
    rtaGainDb,
    rtaColorMode,
    rtaEqFill,
    sampleRate,
    compact,
    draggingBand,
    hoverBand,
  };

  // Clear Peak Hold immediately when parent bumps clearPeakSeq
  useEffect(() => {
    if (clearPeakSeq !== prevClearSeqRef.current) {
      prevClearSeqRef.current = clearPeakSeq;
      peakBarsRef.current.fill(0);
      peakHoldTimeRef.current.fill(0);
    }
  }, [clearPeakSeq]);

  const getPlotRect = (w: number, h: number, isCompact: boolean) => {
    if (isCompact) {
      return { left: 2, top: 2, right: w - 2, bottom: h - 2, plotW: Math.max(10, w - 4), plotH: Math.max(10, h - 4) };
    }
    const left = 30;
    const top = 19;
    const right = w - 6;
    const bottom = h - 15;
    return { left, top, right, bottom, plotW: Math.max(20, right - left), plotH: Math.max(20, bottom - top) };
  };

  const getBandCoords = (w: number, h: number, isCompact: boolean) => {
    const ch = latestRef.current.channel;
    const { left, top, plotW, plotH } = getPlotRect(w, h, isCompact);
    return [
      { idx: 1, x: freqToX(ch.eqLowFreq, left, plotW), y: dbToY(ch.eqLowDb, top, plotH) },
      { idx: 2, x: freqToX(ch.eqLowMidFreq, left, plotW), y: dbToY(ch.eqLowMidDb, top, plotH) },
      { idx: 3, x: freqToX(ch.eqHighMidFreq, left, plotW), y: dbToY(ch.eqHighMidDb, top, plotH) },
      { idx: 4, x: freqToX(ch.eqHighFreq, left, plotW), y: dbToY(ch.eqHighDb, top, plotH) },
    ];
  };

  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      const p = latestRef.current;
      const dt = Math.min(0.1, Math.max(0.005, (now - lastFrameRef.current) / 1000));
      lastFrameRef.current = now;

      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const w = Math.max(60, Math.floor(rect.width));
        const h = Math.max(40, Math.floor(rect.height));

        if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
          canvas.width = w * dpr;
          canvas.height = h * dpr;
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { left, top, plotW, plotH } = getPlotRect(w, h, p.compact);
          const bottom = top + plotH;
          const right = left + plotW;
          const y0 = dbToY(0, top, plotH);

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.fillStyle = '#050608';
          ctx.fillRect(0, 0, w, h);

          // 1. Real-time RTA Visualization Layer (behind EQ curve!)
          const bandCount = p.compact ? 42 : p.rtaResolution === '31' ? 31 : p.rtaResolution === '61' ? 61 : 100;
          const gainOffsetNorm = p.rtaGainDb / 80; // Analyser spans -90..-10 dB (80 dB dynamic range)
          const decayRate = p.rtaDecay === 'fast' ? 2.4 : p.rtaDecay === 'slow' ? 0.35 : 0.95;
          const peakDropRate = p.rtaDecay === 'fast' ? 0.48 : p.rtaDecay === 'slow' ? 0.08 : 0.2;
          const smooth = smoothBarsRef.current;
          const peaks = peakBarsRef.current;
          const peakAge = peakHoldTimeRef.current;

          let fftPeakVal = 0;
          let fftPeakFreq = 0;

          if (p.showRta) {
            const fft = p.getFftData();
            if (fft && fft.length > 0) {
              const nyquist = p.sampleRate / 2;

              // Compute smooth ballistic levels & real peak frequency
              for (let i = 0; i < bandCount; i++) {
                const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                const rawNorm = sampleFftNormalized(fft, f0, f1, nyquist, gainOffsetNorm);

                if (rawNorm > smooth[i]) {
                  // Instant attack like hardware RTA
                  smooth[i] = smooth[i] + (rawNorm - smooth[i]) * Math.min(1, dt * 32);
                } else {
                  smooth[i] = Math.max(0, smooth[i] - decayRate * dt);
                }

                if (rawNorm >= peaks[i]) {
                  peaks[i] = rawNorm;
                  peakAge[i] = 0;
                } else {
                  peakAge[i] += dt;
                  if (peakAge[i] > 0.75) {
                    peaks[i] = Math.max(smooth[i], peaks[i] - peakDropRate * dt);
                  }
                }

                if (rawNorm > fftPeakVal) {
                  fftPeakVal = rawNorm;
                  fftPeakFreq = Math.sqrt(f0 * f1);
                }
              }

              peakTextRef.current = {
                freq: fftPeakFreq,
                db: -90 + fftPeakVal * 80,
                valid: fftPeakVal > 0.03,
              };

              if (p.effectiveMode === 'fall' && !p.compact) {
                // Real-time scrolling Spectrogram Waterfall
                let wf = waterfallRef.current;
                const wfW = Math.max(120, Math.floor(plotW));
                const wfH = Math.max(60, Math.floor(plotH));
                if (!wf) {
                  wf = document.createElement('canvas');
                  waterfallRef.current = wf;
                }
                if (wf.width !== wfW || wf.height !== wfH) {
                  wf.width = wfW;
                  wf.height = wfH;
                  const wctxInit = wf.getContext('2d');
                  if (wctxInit) {
                    wctxInit.fillStyle = '#050608';
                    wctxInit.fillRect(0, 0, wfW, wfH);
                  }
                }
                const wctx = wf.getContext('2d');
                if (wctx) {
                  // Shift existing waterfall down 2px
                  wctx.drawImage(wf, 0, 0, wfW, wfH - 2, 0, 2, wfW, wfH - 2);
                  // Draw newest horizontal FFT row at top
                  for (let i = 0; i < bandCount; i++) {
                    const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                    const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                    const x0 = Math.floor(freqToX(f0, 0, wfW));
                    const x1 = Math.ceil(freqToX(f1, 0, wfW));
                    const v = smooth[i];
                    if (v <= 0.02) {
                      wctx.fillStyle = '#050608';
                    } else if (p.rtaColorMode === 'classic') {
                      const c = p.rtaPostEq ? [36, 224, 232] : [242, 140, 40];
                      wctx.fillStyle = `rgb(${Math.round(c[0] * v)}, ${Math.round(c[1] * v)}, ${Math.round(c[2] * v)})`;
                    } else {
                      const [r, g, b] = thermalRgb(v);
                      const lum = Math.min(1, v * 1.35);
                      wctx.fillStyle = `rgb(${Math.round(r * lum)}, ${Math.round(g * lum)}, ${Math.round(b * lum)})`;
                    }
                    wctx.fillRect(x0, 0, Math.max(1, x1 - x0), 2);
                  }
                  ctx.drawImage(wf, left, top, plotW, plotH);
                }
              } else if (p.effectiveMode === 'spec') {
                // Continuous Spectrum Curve + Vertical Gradient Fill
                ctx.save();
                ctx.beginPath();
                ctx.rect(left, top, plotW, plotH);
                ctx.clip();

                ctx.beginPath();
                for (let i = 0; i < bandCount; i++) {
                  const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                  const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                  const x = freqToX(Math.sqrt(f0 * f1), left, plotW);
                  const y = bottom - smooth[i] * plotH;
                  if (i === 0) ctx.moveTo(left, y);
                  else ctx.lineTo(x, y);
                }
                ctx.lineTo(right, bottom - smooth[bandCount - 1] * plotH);
                ctx.lineTo(right, bottom);
                ctx.lineTo(left, bottom);
                ctx.closePath();

                const sGrad = ctx.createLinearGradient(0, top, 0, bottom);
                if (p.rtaColorMode === 'thermal') {
                  sGrad.addColorStop(0.0, 'rgba(245, 34, 34, 0.85)');
                  sGrad.addColorStop(0.22, 'rgba(250, 224, 0, 0.72)');
                  sGrad.addColorStop(0.46, 'rgba(34, 232, 74, 0.60)');
                  sGrad.addColorStop(0.72, 'rgba(0, 200, 255, 0.50)');
                  sGrad.addColorStop(1.0, 'rgba(0, 40, 175, 0.25)');
                } else {
                  const base = p.rtaPostEq ? '36,224,232' : '242,140,40';
                  sGrad.addColorStop(0, `rgba(${base}, 0.55)`);
                  sGrad.addColorStop(1, `rgba(${base}, 0.05)`);
                }
                ctx.fillStyle = sGrad;
                ctx.fill();

                ctx.beginPath();
                for (let i = 0; i < bandCount; i++) {
                  const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                  const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                  const x = freqToX(Math.sqrt(f0 * f1), left, plotW);
                  const y = bottom - smooth[i] * plotH;
                  if (i === 0) ctx.moveTo(left, y);
                  else ctx.lineTo(x, y);
                }
                ctx.strokeStyle = p.rtaColorMode === 'thermal' ? 'rgba(255,255,255,0.75)' : p.rtaPostEq ? 'rgba(36,224,232,0.92)' : 'rgba(242,140,40,0.92)';
                ctx.lineWidth = 1.4;
                ctx.stroke();

                // Peak hold trace line
                if (p.rtaPeakHold && !p.compact) {
                  ctx.beginPath();
                  for (let i = 0; i < bandCount; i++) {
                    const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                    const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                    const x = freqToX(Math.sqrt(f0 * f1), left, plotW);
                    const y = bottom - peaks[i] * plotH;
                    if (i === 0) ctx.moveTo(left, y);
                    else ctx.lineTo(x, y);
                  }
                  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
                  ctx.lineWidth = 1;
                  ctx.stroke();
                }

                ctx.restore();
              } else {
                // Iconic X-AIR Edit Thermal Multi-Band Vertical Bar RTA (matching reference screenshot!)
                for (let i = 0; i < bandCount; i++) {
                  const f0 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, i / bandCount);
                  const f1 = MIN_FREQ * Math.pow(MAX_FREQ / MIN_FREQ, (i + 1) / bandCount);
                  const x0 = freqToX(f0, left, plotW);
                  const x1 = freqToX(f1, left, plotW);
                  const gap = bandCount >= 80 ? 0.6 : 1.0;
                  const bw = Math.max(1.2, x1 - x0 - gap);
                  const v = smooth[i];

                  if (v > 0.018) {
                    const bh = v * plotH;
                    const yTop = bottom - bh;
                    if (p.rtaColorMode === 'thermal') {
                      // Solid thermal bar colored by peak amplitude, matching X-AIR Edit reference screenshot
                      const [r, g, b] = thermalRgb(v);
                      const grad = ctx.createLinearGradient(0, yTop, 0, bottom);
                      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.92)`);
                      grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, 0.78)`);
                      grad.addColorStop(1, `rgba(${Math.round(r * 0.65)}, ${Math.round(g * 0.72)}, ${Math.round(Math.min(255, b * 0.95 + 24))}, 0.68)`);
                      ctx.fillStyle = grad;
                    } else {
                      ctx.fillStyle = getBarColor(v, 0.25 + v * 0.55, 'classic', p.rtaPostEq);
                    }
                    ctx.fillRect(x0, yTop, bw, bh);
                  }

                  // Peak Hold Cap
                  if (p.rtaPeakHold && !p.compact && peaks[i] > 0.03) {
                    const py = bottom - peaks[i] * plotH;
                    ctx.fillStyle = p.rtaColorMode === 'thermal'
                      ? getBarColor(peaks[i], 0.95, 'thermal', p.rtaPostEq)
                      : 'rgba(255,255,255,0.8)';
                    ctx.fillRect(x0, py - 1.5, bw, 1.5);
                  }
                }
              }
            }
          } else {
            peakTextRef.current.valid = false;
          }

          // 2. Calibrated X-AIR Grid Lines (drawn cleanly above bars like hardware CRT)
          if (!p.compact) {
            ctx.lineWidth = 1;
            ctx.font = '8.5px "JetBrains Mono", monospace';

            // Horizontal dB grid + left ruler labels
            for (const d of GRID_DBS) {
              const y = Math.round(dbToY(d, top, plotH)) + 0.5;
              ctx.strokeStyle = d === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.14)';
              ctx.beginPath();
              ctx.moveTo(left, y);
              ctx.lineTo(right, y);
              ctx.stroke();

              ctx.fillStyle = d === 0 ? '#E5E7EB' : 'rgba(210,214,222,0.72)';
              ctx.textAlign = 'right';
              ctx.textBaseline = 'middle';
              const label = d === 0 ? '0 dB' : d > 0 ? `+${d}` : `${d}`;
              ctx.fillText(label, left - 4, y);
            }

            // Vertical frequency grid + bottom labels
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            for (const f of GRID_FREQS) {
              const x = Math.round(freqToX(f, left, plotW)) + 0.5;
              ctx.strokeStyle = f === 100 || f === 1000 || f === 10000
                ? 'rgba(255,255,255,0.20)'
                : 'rgba(255,255,255,0.10)';
              ctx.beginPath();
              ctx.moveTo(x, top);
              ctx.lineTo(x, bottom);
              ctx.stroke();

              if (LABELED_FREQS.has(f)) {
                ctx.fillStyle = 'rgba(220,224,232,0.78)';
                ctx.fillText(formatFreqShort(f), x, bottom + 3);
              }
            }

            // Crisp plot frame border
            ctx.strokeStyle = 'rgba(255,255,255,0.22)';
            ctx.strokeRect(left + 0.5, top + 0.5, plotW - 1, plotH - 1);
            ctx.textBaseline = 'alphabetic';
          } else {
            const yMid = Math.round(y0) + 0.5;
            ctx.strokeStyle = 'rgba(255,255,255,0.18)';
            ctx.beginPath();
            ctx.moveTo(left, yMid);
            ctx.lineTo(right, yMid);
            ctx.stroke();
          }

          // 3. EQ Response Curve (Signature Filled Yellow matching reference OR classic orange outline)
          const steps = p.compact ? 64 : 200;
          const curvePts: [number, number][] = [];
          for (let i = 0; i <= steps; i++) {
            const x = left + (i / steps) * plotW;
            const db = evaluateEqDb(xToFreq(x, left, plotW), p.channel);
            curvePts.push([x, dbToY(db, top, plotH)]);
          }

          if (p.rtaEqFill && !p.channel.eqBypass) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(left, top, plotW, plotH);
            ctx.clip();

            ctx.beginPath();
            ctx.moveTo(left, y0);
            for (let i = 0; i < curvePts.length; i++) {
              ctx.lineTo(curvePts[i][0], curvePts[i][1]);
            }
            ctx.lineTo(right, y0);
            ctx.closePath();
            ctx.fillStyle = p.compact ? 'rgba(255, 224, 0, 0.52)' : 'rgba(255, 224, 0, 0.72)';
            ctx.fill();
            ctx.restore();
          }

          ctx.beginPath();
          for (let i = 0; i < curvePts.length; i++) {
            if (i === 0) ctx.moveTo(curvePts[i][0], curvePts[i][1]);
            else ctx.lineTo(curvePts[i][0], curvePts[i][1]);
          }
          ctx.strokeStyle = p.channel.eqBypass
            ? '#6B7280'
            : p.rtaEqFill
              ? '#FFE800'
              : '#F28C28';
          ctx.lineWidth = p.compact ? 1.5 : 2;
          ctx.stroke();

          // 4. Band Vertical Lines + Numbered Square Badges pinned at Top (matching screenshot!)
          if (!p.compact) {
            const bands = getBandCoords(w, h, false);

            // Low-Cut handle
            if (p.channel.hpfEnabled) {
              const lx = freqToX(p.channel.hpfFreq, left, plotW);
              const ly = y0;
              ctx.strokeStyle = '#24E0E8';
              ctx.lineWidth = p.draggingBand === 0 || p.hoverBand === 0 ? 2 : 1.2;
              ctx.beginPath();
              ctx.moveTo(lx, top);
              ctx.lineTo(lx, bottom);
              ctx.stroke();

              ctx.beginPath();
              ctx.arc(lx, ly, p.draggingBand === 0 ? 11 : 9, 0, Math.PI * 2);
              ctx.fillStyle = 'rgba(0,0,0,0.6)';
              ctx.fill();
              ctx.stroke();

              ctx.fillStyle = '#07080A';
              ctx.fillRect(lx - 8, 2, 16, 13);
              ctx.strokeStyle = '#24E0E8';
              ctx.strokeRect(lx - 8, 2, 16, 13);
              ctx.fillStyle = '#24E0E8';
              ctx.font = '700 8px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText('LC', lx, 9);
            }

            bands.forEach((b, i) => {
              const color = p.channel.eqBypass ? '#666' : EQ_BAND_COLORS[i];
              const active = p.draggingBand === b.idx || p.hoverBand === b.idx;

              // Full-height vertical band hairline
              ctx.strokeStyle = active ? color : `${color}B8`;
              ctx.lineWidth = active ? 1.8 : 1.1;
              ctx.beginPath();
              ctx.moveTo(b.x, 15);
              ctx.lineTo(b.x, bottom);
              ctx.stroke();

              // Crisp square bordered numbered badge pinned at top edge (matching reference!)
              const bx = Math.round(b.x - 7) + 0.5;
              ctx.fillStyle = active ? color : '#08090C';
              ctx.fillRect(bx, 2.5, 13, 13);
              ctx.strokeStyle = color;
              ctx.lineWidth = 1.4;
              ctx.strokeRect(bx, 2.5, 13, 13);
              ctx.fillStyle = active ? '#050608' : color;
              ctx.font = '700 9px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(String(b.idx), b.x, 9.5);

              // Interactive curve node (clean ring on curve so yellow fill stays super legible)
              ctx.beginPath();
              ctx.arc(b.x, b.y, active ? 12 : 8.5, 0, Math.PI * 2);
              ctx.fillStyle = active ? 'rgba(0,0,0,0.68)' : 'rgba(0,0,0,0.38)';
              ctx.fill();
              ctx.lineWidth = active ? 2.2 : 1.4;
              ctx.strokeStyle = color;
              ctx.stroke();

              ctx.strokeStyle = '#FFFFFF';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(b.x - 3.2, b.y);
              ctx.lineTo(b.x + 3.2, b.y);
              ctx.moveTo(b.x, b.y - 3.2);
              ctx.lineTo(b.x, b.y + 3.2);
              ctx.stroke();
            });

            // 5. Compact Live Peak Frequency & Cursor Readout inside top-right corner
            ctx.textBaseline = 'middle';
            const pk = peakTextRef.current;
            if (p.showRta && pk.valid) {
              const pkLabel = `PK ${formatReadoutFreq(pk.freq)} · ${pk.db.toFixed(0)} dB`;
              ctx.font = '600 9px "JetBrains Mono", monospace';
              const tw = ctx.measureText(pkLabel).width + 10;
              ctx.fillStyle = 'rgba(8,10,14,0.82)';
              ctx.fillRect(right - tw - 2, top + 3, tw, 15);
              ctx.strokeStyle = 'rgba(36,224,232,0.45)';
              ctx.lineWidth = 1;
              ctx.strokeRect(right - tw - 2, top + 3, tw, 15);
              ctx.fillStyle = '#24E0E8';
              ctx.textAlign = 'right';
              ctx.fillText(pkLabel, right - 7, top + 10.5);
            }

            const hp = hoverPosRef.current;
            if (hp && hp.x >= left && hp.x <= right && hp.y >= top && hp.y <= bottom) {
              const cf = xToFreq(hp.x, left, plotW);
              const cd = yToDb(hp.y, top, plotH);
              const curLabel = `${formatReadoutFreq(cf)}  ${cd >= 0 ? '+' : ''}${cd.toFixed(1)} dB`;
              ctx.font = '500 9px "JetBrains Mono", monospace';
              const tw = ctx.measureText(curLabel).width + 10;
              ctx.fillStyle = 'rgba(8,10,14,0.82)';
              ctx.fillRect(left + 3, top + 3, tw, 15);
              ctx.strokeStyle = 'rgba(255,255,255,0.22)';
              ctx.lineWidth = 1;
              ctx.strokeRect(left + 3, top + 3, tw, 15);
              ctx.fillStyle = '#F3F4F6';
              ctx.textAlign = 'left';
              ctx.fillText(curLabel, left + 8, top + 10.5);
            }

            ctx.textBaseline = 'alphabetic';
          }
        }
      }
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const findClosestHandle = (x: number, y: number, w: number, h: number, radius: number): number | null => {
    const bands = getBandCoords(w, h, false);
    const { left, top, plotW, plotH } = getPlotRect(w, h, false);
    let closest: number | null = null;
    let minDist = radius;
    // Allow clicking curve nodes OR top numbered square badges
    for (const b of bands) {
      const distNode = Math.hypot(b.x - x, b.y - y);
      const distBadge = Math.hypot(b.x - x, 9 - y);
      const dist = Math.min(distNode, distBadge);
      if (dist < minDist) {
        minDist = dist;
        closest = b.idx;
      }
    }
    if (closest === null && latestRef.current.channel.hpfEnabled) {
      const lx = freqToX(latestRef.current.channel.hpfFreq, left, plotW);
      const ly = dbToY(0, top, plotH);
      const dist = Math.min(Math.hypot(lx - x, ly - y), Math.hypot(lx - x, 9 - y));
      if (dist < radius) closest = 0;
    }
    return closest;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (compact) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const closest = findClosestHandle(x, y, rect.width, rect.height, 22);
    if (closest !== null) {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDraggingBand(closest);
      if (closest >= 1 && closest <= 4) {
        onSelectBand?.((closest - 1) as 0 | 1 | 2 | 3);
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (compact) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    hoverPosRef.current = { x, y };

    const { left, top, plotW, plotH } = getPlotRect(rect.width, rect.height, false);

    if (draggingBand !== null) {
      const freq = xToFreq(x, left, plotW);
      const db = Math.max(-15, Math.min(15, Number(yToDb(y, top, plotH).toFixed(1))));
      if (draggingBand === 0) {
        onChangeChannel({ hpfFreq: Math.max(20, Math.min(400, Math.round(freq))), hpfEnabled: true });
      } else if (draggingBand === 1) {
        onChangeChannel({ eqLowFreq: Math.max(40, Math.min(400, Math.round(freq))), eqLowDb: db, eqBypass: false });
      } else if (draggingBand === 2) {
        onChangeChannel({ eqLowMidFreq: Math.max(120, Math.min(2000, Math.round(freq))), eqLowMidDb: db, eqBypass: false });
      } else if (draggingBand === 3) {
        onChangeChannel({ eqHighMidFreq: Math.max(500, Math.min(8000, Math.round(freq))), eqHighMidDb: db, eqBypass: false });
      } else if (draggingBand === 4) {
        onChangeChannel({ eqHighFreq: Math.max(2000, Math.min(16000, Math.round(freq))), eqHighDb: db, eqBypass: false });
      }
      return;
    }

    setHoverBand(findClosestHandle(x, y, rect.width, rect.height, 18));
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (compact) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const hit = findClosestHandle(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 22);
    if (hit === 1) onChangeChannel({ eqLowDb: 0 });
    else if (hit === 2) onChangeChannel({ eqLowMidDb: 0 });
    else if (hit === 3) onChangeChannel({ eqHighMidDb: 0 });
    else if (hit === 4) onChangeChannel({ eqHighDb: 0 });
    else if (hit === 0) onChangeChannel({ hpfFreq: 80 });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (compact) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const hit = findClosestHandle(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height, 24);
    if (hit === null || hit === 0) return;
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    const clampQ = (q: number) => Number(Math.max(0.3, Math.min(10, q + delta)).toFixed(1));
    if (hit === 1) onChangeChannel({ eqLowQ: clampQ(channel.eqLowQ) });
    else if (hit === 2) onChangeChannel({ eqLowMidQ: clampQ(channel.eqLowMidQ) });
    else if (hit === 3) onChangeChannel({ eqHighMidQ: clampQ(channel.eqHighMidQ) });
    else if (hit === 4) onChangeChannel({ eqHighQ: clampQ(channel.eqHighQ) });
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onDoubleClick={handleDoubleClick}
      onWheel={handleWheel}
      onPointerUp={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        setDraggingBand(null);
      }}
      onPointerLeave={() => {
        hoverPosRef.current = null;
        if (draggingBand === null) setHoverBand(null);
      }}
      title={compact ? undefined : 'Seret titik/lencana 1–4 (Freq/Gain) · Scroll: Q · Klik ganda: reset 0 dB'}
      className={`w-full h-full block border border-[#2A2D33] ${
        compact ? '' : draggingBand !== null ? 'cursor-grabbing' : hoverBand !== null ? 'cursor-grab' : 'cursor-crosshair'
      }`}
      style={{ touchAction: 'none' }}
    />
  );
};
