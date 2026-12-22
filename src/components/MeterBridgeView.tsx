import React from 'react';
import type {
  ChannelMeterData,
  ChannelState,
  MasterMeterData,
  MasterState,
  XAirTab,
} from '../types/mixer';

interface MeterBridgeViewProps {
  channels: ChannelState[];
  selectedChannel: ChannelState;
  master: MasterState;
  channelMeters: Record<string, ChannelMeterData>;
  masterMeter: MasterMeterData;
  onSelectChannel: (id: string) => void;
  onSwitchTab?: (tab: XAirTab) => void;
  onResetClips: () => void;
}

const SCALE_TICKS: { label: string; bottomPct: number }[] = [
  { label: '0', bottomPct: 100 },
  { label: '-5', bottomPct: (6 / 7) * 100 },
  { label: '-10', bottomPct: (5 / 7) * 100 },
  { label: '-20', bottomPct: (4 / 7) * 100 },
  { label: '-30', bottomPct: (3 / 7) * 100 },
  { label: '-40', bottomPct: (2 / 7) * 100 },
  { label: '-50', bottomPct: (1 / 7) * 100 },
];

const STEREO_HALF_TICKS: number[] = [
  (6.5 / 7) * 100,
  (5.5 / 7) * 100,
  (4.5 / 7) * 100,
  (3.5 / 7) * 100,
  (2.5 / 7) * 100,
  (1.5 / 7) * 100,
  (0.5 / 7) * 100,
];

function ampToScalePct(amp: number): number {
  if (amp <= 0.0004) return 0;
  const db = 20 * Math.log10(amp);
  if (db <= -60) return 0;
  if (db >= 0) return 100;
  if (db >= -10) {
    return ((5 / 7) + ((db + 10) / 10) * (2 / 7)) * 100;
  }
  return (((db + 60) / 50) * (5 / 7)) * 100;
}

const MeterStripColumn: React.FC<{
  rms: number;
  peak: number;
  label: string;
  selected?: boolean;
  clipped?: boolean;
  muted?: boolean;
  grPct?: number;
  title?: string;
  onClick?: () => void;
  onDoubleClick?: () => void;
}> = ({
  rms,
  peak,
  label,
  selected = false,
  clipped = false,
  muted = false,
  grPct = 0,
  title,
  onClick,
  onDoubleClick,
}) => {
  const rmsPct = ampToScalePct(rms);
  const peakPct = ampToScalePct(peak);

  return (
    <button
      type="button"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      title={title}
      className={`group flex-1 min-w-[14px] flex flex-col items-center focus:outline-none ${
        onClick ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      {/* Meter column with authentic X-AIR horizontal grid ticks */}
      <div className="relative w-full flex-1 min-h-0">
        {SCALE_TICKS.map((t) => (
          <span
            key={t.label}
            className="absolute left-[1px] right-[1px] h-px bg-[#62666E]/80 pointer-events-none"
            style={{ bottom: `${t.bottomPct}%` }}
          />
        ))}
        {/* Bottom baseline */}
        <span className="absolute left-[1px] right-[1px] bottom-0 h-px bg-[#7C8088] pointer-events-none" />

        {/* Live RMS bar */}
        <div
          className="absolute left-[22%] right-[22%] bottom-0 transition-[height] duration-75 pointer-events-none rounded-t-[1px]"
          style={{
            height: `${rmsPct}%`,
            opacity: muted ? 0.35 : 1,
            background:
              'linear-gradient(to top, #22C55E 0%, #22C55E 70%, #EAB308 86%, #EF4444 97%)',
          }}
        />

        {/* Live Peak hold line */}
        {peakPct > 1 && (
          <div
            className="absolute left-[18%] right-[18%] h-[2px] pointer-events-none transition-[bottom] duration-75"
            style={{
              bottom: `calc(${Math.min(99, peakPct)}% - 1px)`,
              backgroundColor:
                clipped || peakPct > 94
                  ? '#EF4444'
                  : peakPct > 78
                    ? '#FACC15'
                    : '#86EFAC',
            }}
          />
        )}

        {/* Top amber Comp GR activity bar (only when active) */}
        {grPct > 1 && (
          <div
            className="absolute top-0 right-[12%] w-[2px] bg-[#F59E0B] pointer-events-none transition-[height] duration-75"
            style={{ height: `${Math.min(40, grPct * 0.4)}%` }}
          />
        )}

        {/* Top Clip LED */}
        {clipped && (
          <span className="absolute -top-[2px] left-[20%] right-[20%] h-[3px] bg-[#EF4444] shadow-[0_0_5px_rgba(239,68,68,0.9)] pointer-events-none" />
        )}
      </div>

      {/* Column index label */}
      <span
        className={`mt-1 font-sans text-[10px] leading-none tabular-nums whitespace-nowrap ${
          clipped
            ? 'text-[#EF4444] font-bold'
            : selected
              ? 'text-[#24E0E8] font-bold'
              : 'text-[#B8BCC4] group-hover:text-white'
        }`}
      >
        {label}
      </span>
    </button>
  );
};

const StereoMasterColumn: React.FC<{
  title: string;
  rmsL: number;
  rmsR: number;
  peakL: number;
  peakR: number;
  clipped?: boolean;
  activeHighlight?: boolean;
  onResetClip?: () => void;
}> = ({
  title,
  rmsL,
  rmsR,
  peakL,
  peakR,
  clipped = false,
  activeHighlight = false,
  onResetClip,
}) => {
  const rmsPctL = ampToScalePct(rmsL);
  const rmsPctR = ampToScalePct(rmsR);
  const peakPctL = ampToScalePct(peakL);
  const peakPctR = ampToScalePct(peakR);

  return (
    <div
      onClick={onResetClip}
      title={onResetClip ? `${title} · Klik untuk reset clip` : title}
      className={`flex flex-col items-center h-full w-[56px] shrink-0 select-none ${
        onResetClip ? 'cursor-pointer' : ''
      }`}
    >
      <div
        className={`text-[11px] font-medium mb-1 leading-none whitespace-nowrap ${
          activeHighlight ? 'text-[#24E0E8]' : 'text-[#B8BCC4]'
        }`}
      >
        {title}
      </div>

      <div className="flex-1 w-full min-h-0 flex items-stretch gap-1">
        {/* Scale numbers on left */}
        <div className="relative w-5 shrink-0 font-mono text-[8px] text-[#9CA3AF] tabular-nums pointer-events-none">
          {SCALE_TICKS.filter((t) => t.label !== '0').map((t) => (
            <span
              key={t.label}
              className="absolute right-0 -translate-y-1/2 leading-none"
              style={{ bottom: `${t.bottomPct}%` }}
            >
              {t.label}
            </span>
          ))}
        </div>

        {/* Dual L/R bar area */}
        <div className="relative flex-1 flex items-stretch gap-[3px]">
          {SCALE_TICKS.map((t) => (
            <span
              key={t.label}
              className="absolute inset-x-0 h-px bg-[#6E727A]/85 pointer-events-none"
              style={{ bottom: `${t.bottomPct}%` }}
            />
          ))}
          {STEREO_HALF_TICKS.map((bp, i) => (
            <span
              key={i}
              className="absolute left-[18%] right-[18%] h-px bg-[#4E5259]/75 pointer-events-none"
              style={{ bottom: `${bp}%` }}
            />
          ))}
          <span className="absolute inset-x-0 bottom-0 h-px bg-[#8C9098] pointer-events-none" />

          {/* Left channel bar */}
          <div className="relative flex-1 h-full">
            <div
              className="absolute left-[15%] right-[15%] bottom-0 transition-[height] duration-75 pointer-events-none"
              style={{
                height: `${rmsPctL}%`,
                background:
                  'linear-gradient(to top, #22C55E 0%, #22C55E 70%, #EAB308 86%, #EF4444 97%)',
              }}
            />
            {peakPctL > 1 && (
              <div
                className="absolute inset-x-[10%] h-[2px] pointer-events-none transition-[bottom] duration-75"
                style={{
                  bottom: `calc(${Math.min(99, peakPctL)}% - 1px)`,
                  backgroundColor: clipped || peakPctL > 94 ? '#EF4444' : '#86EFAC',
                }}
              />
            )}
          </div>

          {/* Right channel bar */}
          <div className="relative flex-1 h-full">
            <div
              className="absolute left-[15%] right-[15%] bottom-0 transition-[height] duration-75 pointer-events-none"
              style={{
                height: `${rmsPctR}%`,
                background:
                  'linear-gradient(to top, #22C55E 0%, #22C55E 70%, #EAB308 86%, #EF4444 97%)',
              }}
            />
            {peakPctR > 1 && (
              <div
                className="absolute inset-x-[10%] h-[2px] pointer-events-none transition-[bottom] duration-75"
                style={{
                  bottom: `calc(${Math.min(99, peakPctR)}% - 1px)`,
                  backgroundColor: clipped || peakPctR > 94 ? '#EF4444' : '#86EFAC',
                }}
              />
            )}
          </div>

          {clipped && (
            <span className="absolute -top-[2px] inset-x-0 h-[3px] bg-[#EF4444] shadow-[0_0_5px_rgba(239,68,68,0.9)] pointer-events-none" />
          )}
        </div>
      </div>

      {/* L R labels */}
      <div className="flex items-center justify-around w-full pl-5 mt-1 text-[10px] font-sans text-[#B8BCC4] leading-none">
        <span>L</span>
        <span>R</span>
      </div>
    </div>
  );
};

const ScaleRulerColumn: React.FC = () => (
  <div className="flex flex-col w-5 shrink-0 select-none">
    <div className="relative flex-1 min-h-0 font-mono text-[8px] text-[#9CA3AF] tabular-nums">
      {SCALE_TICKS.map((t) => (
        <span
          key={t.label}
          className="absolute right-0.5 -translate-y-1/2 leading-none"
          style={{ bottom: `${t.bottomPct}%` }}
        >
          {t.label}
        </span>
      ))}
    </div>
    <span className="mt-1 text-[10px] leading-none opacity-0">0</span>
  </div>
);

export const MeterBridgeView: React.FC<MeterBridgeViewProps> = ({
  channels,
  selectedChannel,
  master,
  channelMeters,
  masterMeter,
  onSelectChannel,
  onSwitchTab,
  onResetClips,
}) => {
  const inputChannels = channels.filter((c) => c.stripKind === 'input');
  const auxChannel = channels.find((c) => c.stripKind === 'aux');
  const fxChannels = channels.filter((c) => c.stripKind === 'fx');
  const anySolo = channels.some((c) => c.solo) || master.solo;

  return (
    <div className="flex items-stretch gap-3 w-full h-full min-h-0 px-2 py-1 select-none overflow-x-auto mixer-scroll">
      {/* Left 2-Row Meter Grid */}
      <div className="flex-1 min-w-[680px] flex flex-col justify-between gap-2.5 h-full min-h-0">
        {/* ROW 1: Analog Inputs + Effects Sends + Effects Returns + Bus Outputs */}
        <div className="flex-1 min-h-[82px] flex items-stretch gap-3">
          {/* Analog Inputs (1..16 + 17/18) */}
          <div className="flex-[17.5] min-w-0 flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none">
              Analog Inputs
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              <ScaleRulerColumn />
              {inputChannels.map((ch) => {
                const m = channelMeters[ch.id];
                const isAnalog = ch.sourceType !== 'file';
                return (
                  <MeterStripColumn
                    key={ch.id}
                    rms={isAnalog ? (m?.preRms ?? 0) : 0}
                    peak={isAnalog ? (m?.prePeak ?? 0) : 0}
                    label={String(ch.index)}
                    selected={ch.id === selectedChannel.id}
                    clipped={isAnalog && Boolean(m?.clipped)}
                    title={`CH ${String(ch.index).padStart(2, '0')} ${ch.name} (${ch.sourceType === 'mic' ? 'Mic Live' : ch.sourceType === 'synth' ? 'A/D Synth' : 'Sumber USB'})`}
                    onClick={() => onSelectChannel(ch.id)}
                    onDoubleClick={() => onSwitchTab?.('input')}
                  />
                );
              })}
              {auxChannel && (
                <div className="flex-[1.35] flex items-stretch pl-1">
                  <MeterStripColumn
                    rms={auxChannel.sourceType !== 'file' ? (channelMeters[auxChannel.id]?.preRms ?? 0) : 0}
                    peak={auxChannel.sourceType !== 'file' ? (channelMeters[auxChannel.id]?.prePeak ?? 0) : 0}
                    label="17/18"
                    selected={auxChannel.id === selectedChannel.id}
                    clipped={auxChannel.sourceType !== 'file' && Boolean(channelMeters[auxChannel.id]?.clipped)}
                    title={`Aux 17/18 (${auxChannel.sourceType})`}
                    onClick={() => onSelectChannel(auxChannel.id)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Effects Sends (1..4) */}
          <div className="flex-[4] min-w-[78px] flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none whitespace-nowrap">
              Effects Sends
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              {[0, 1, 2, 3].map((i) => (
                <MeterStripColumn
                  key={i}
                  rms={masterMeter.fxSendRms[i] ?? 0}
                  peak={masterMeter.fxSendPeaks[i] ?? 0}
                  label={String(i + 1)}
                  title={`FX ${i + 1} Send Bus (${master.fxTaps[i]}) · Klik ganda: tab FX`}
                  onClick={() => {
                    const fxCh = fxChannels[i];
                    if (fxCh) onSelectChannel(fxCh.id);
                  }}
                  onDoubleClick={() => onSwitchTab?.('fx')}
                />
              ))}
            </div>
          </div>

          {/* Effects Returns (FX1..FX4) */}
          <div className="flex-[4] min-w-[82px] flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none whitespace-nowrap">
              Effects Returns
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              {[0, 1, 2, 3].map((i) => {
                const fxCh = fxChannels[i];
                const m = fxCh ? channelMeters[fxCh.id] : undefined;
                const bypassed = master.fxBypass?.[i] ?? false;
                return (
                  <MeterStripColumn
                    key={i}
                    rms={m?.rms ?? 0}
                    peak={m?.peak ?? 0}
                    label={`FX${i + 1}`}
                    selected={fxCh?.id === selectedChannel.id}
                    clipped={Boolean(m?.clipped)}
                    muted={bypassed || Boolean(fxCh?.mute)}
                    title={`FX ${i + 1} Return${bypassed ? ' (BYPASS)' : ''}`}
                    onClick={() => {
                      if (fxCh) onSelectChannel(fxCh.id);
                    }}
                    onDoubleClick={() => onSwitchTab?.('fx')}
                  />
                );
              })}
            </div>
          </div>

          {/* Bus Outputs (1..6) */}
          <div className="flex-[6] min-w-[116px] flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none whitespace-nowrap">
              Bus Outputs
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <MeterStripColumn
                  key={i}
                  rms={masterMeter.busRms[i] ?? 0}
                  peak={masterMeter.busPeaks[i] ?? 0}
                  label={String(i + 1)}
                  title={`Bus ${i + 1} Output (${master.busTaps[i]}) · Klik ganda: tab Sends`}
                  onDoubleClick={() => onSwitchTab?.('sends')}
                />
              ))}
            </div>
          </div>
        </div>

        {/* ROW 2: USB Returns + Channel Post-Fader (real post-fader output of 1..16) */}
        <div className="flex-1 min-h-[82px] flex items-stretch gap-4">
          {/* USB Returns (1..16 + 17/18) */}
          <div className="flex-[17.5] min-w-0 flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none">
              USB Returns
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              <ScaleRulerColumn />
              {inputChannels.map((ch) => {
                const m = channelMeters[ch.id];
                const isUsb = ch.sourceType === 'file';
                return (
                  <MeterStripColumn
                    key={ch.id}
                    rms={isUsb ? (m?.preRms ?? 0) : 0}
                    peak={isUsb ? (m?.prePeak ?? 0) : 0}
                    label={String(ch.index)}
                    selected={ch.id === selectedChannel.id && isUsb}
                    clipped={isUsb && Boolean(m?.clipped)}
                    title={
                      isUsb
                        ? `USB Return ${String(ch.index).padStart(2, '0')} (${ch.fileName ?? 'Audio File'})`
                        : `CH ${String(ch.index).padStart(2, '0')} tidak memakai sumber USB`
                    }
                    onClick={() => onSelectChannel(ch.id)}
                    onDoubleClick={() => onSwitchTab?.('input')}
                  />
                );
              })}
              {auxChannel && (
                <div className="flex-[1.35] flex items-stretch pl-1">
                  <MeterStripColumn
                    rms={auxChannel.sourceType === 'file' ? (channelMeters[auxChannel.id]?.preRms ?? 0) : 0}
                    peak={auxChannel.sourceType === 'file' ? (channelMeters[auxChannel.id]?.prePeak ?? 0) : 0}
                    label="17/18"
                    selected={auxChannel.id === selectedChannel.id && auxChannel.sourceType === 'file'}
                    title={`USB Aux 17/18 (${auxChannel.sourceType === 'file' ? (auxChannel.fileName ?? 'USB') : 'Nonaktif'})`}
                    onClick={() => onSelectChannel(auxChannel.id)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Channel Post-Fader Outputs (1..16) — Real post-fader / EQ / Comp / Gate outputs */}
          <div className="flex-[16] min-w-0 flex flex-col">
            <div className="text-[11px] font-medium text-[#B8BCC4] text-center mb-1 leading-none">
              Channel Post-Fader
            </div>
            <div className="flex-1 min-h-0 flex items-stretch gap-[3px]">
              {inputChannels.map((ch) => {
                const m = channelMeters[ch.id];
                const grPct = Math.min(100, Math.abs(m?.gainReductionDb ?? 0) * (100 / 18));
                return (
                  <MeterStripColumn
                    key={ch.id}
                    rms={m?.rms ?? 0}
                    peak={m?.peak ?? 0}
                    label={String(ch.index)}
                    selected={ch.id === selectedChannel.id}
                    clipped={Boolean(m?.clipped)}
                    muted={ch.mute}
                    grPct={ch.compEnabled ? grPct : 0}
                    title={`CH ${String(ch.index).padStart(2, '0')} ${ch.name} Post-Fader`}
                    onClick={() => onSelectChannel(ch.id)}
                    onDoubleClick={() => onSwitchTab?.('channel')}
                  />
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Right Full-Height Stereo Columns: Mon/Solo & Main */}
      <div className="flex items-stretch gap-2.5 shrink-0 h-full">
        <StereoMasterColumn
          title="Mon/Solo"
          rmsL={masterMeter.soloRmsL}
          rmsR={masterMeter.soloRmsR}
          peakL={masterMeter.soloPeakL}
          peakR={masterMeter.soloPeakR}
          activeHighlight={anySolo}
        />
        <StereoMasterColumn
          title="Main"
          rmsL={masterMeter.rmsL}
          rmsR={masterMeter.rmsR}
          peakL={masterMeter.peakL}
          peakR={masterMeter.peakR}
          clipped={masterMeter.clipped}
          onResetClip={onResetClips}
        />
      </div>
    </div>
  );
};
