import React from 'react';
import { Code2, Play, RotateCcw, Square } from 'lucide-react';
import { XAIR_ASSETS, XAIR_UTIL_ICONS } from '../data/assets';
import { getFxDef } from '../data/effects';
import { formatDb } from '../data/presets';
import type {
  ChannelMeterData,
  ChannelState,
  MasterMeterData,
  MasterState,
  SofTarget,
  XAirTab,
} from '../types/mixer';
import { XAirFader } from './XAirFader';

interface XAirSidebarProps {
  channels?: ChannelState[];
  channelMeters?: Record<string, ChannelMeterData>;
  selectedChannel: ChannelState;
  isMasterSelected?: boolean;
  master: MasterState;
  masterMeter: MasterMeterData;
  isPlaying: boolean;
  isRecording: boolean;
  recSeconds: number;
  bpm: number;
  sofTarget: SofTarget;
  muteGroupsActive: [boolean, boolean, boolean, boolean];
  dcaActive: [boolean, boolean, boolean, boolean];
  dcaSpill: number | null;
  autoMixX: boolean;
  autoMixY: boolean;
  hasClipboard: boolean;
  onTogglePlay: () => void;
  onOpenRecorder: () => void;
  onChangeBpm: (bpm: number) => void;
  onOpenSetup: () => void;
  onOpenRouting: () => void;
  onOpenExport: () => void;
  onOpenSnapshots: () => void;
  onSwitchTab?: (tab: XAirTab) => void;
  onResetClips?: () => void;
  onReset: () => void;
  onCopyChannel: () => void;
  onPasteChannel: () => void;
  onToggleAutoMix: (axis: 'X' | 'Y') => void;
  onToggleDca: (idx: number) => void;
  onSetDcaSpill: (group: number | null) => void;
  onToggleMuteGroup: (idx: number) => void;
  onClearSolo: () => void;
  onSetSofTarget: (target: SofTarget) => void;
  onSelectMaster?: () => void;
  onUpdateMaster: (patch: Partial<MasterState>) => void;
}

const FxMiniFaceplate: React.FC<{ fxId?: string; idx: number; bypassed: boolean }> = ({ fxId, idx, bypassed }) => {
  const fx = getFxDef(fxId, idx);
  return (
    <img
      src={fx.image}
      alt={fx.name}
      draggable={false}
      className={`flex-1 min-w-0 h-[13px] object-cover rounded-[1px] border border-black/70 pointer-events-none ${
        bypassed ? 'opacity-35 grayscale' : ''
      }`}
    />
  );
};

function fmtSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const XAirSidebar: React.FC<XAirSidebarProps> = ({
  channels = [],
  channelMeters = {},
  selectedChannel,
  isMasterSelected = false,
  master,
  masterMeter,
  isPlaying,
  isRecording,
  recSeconds,
  bpm,
  sofTarget,
  muteGroupsActive,
  dcaActive,
  dcaSpill,
  autoMixX,
  autoMixY,
  hasClipboard,
  onTogglePlay,
  onOpenRecorder,
  onChangeBpm,
  onOpenSetup,
  onOpenRouting,
  onOpenExport,
  onOpenSnapshots,
  onSwitchTab,
  onResetClips,
  onReset,
  onCopyChannel,
  onPasteChannel,
  onToggleAutoMix,
  onToggleDca,
  onSetDcaSpill,
  onToggleMuteGroup,
  onClearSolo,
  onSetSofTarget,
  onSelectMaster,
  onUpdateMaster,
}) => {
  const isMainActive = sofTarget === 'main';
  const soloCount = channels.filter((c) => c.solo).length + (master.solo ? 1 : 0);
  const dcaCounts = [1, 2, 3, 4].map((g) => channels.filter((c) => c.dcaGroups.includes(g)).length);
  const muteGroupCounts = [1, 2, 3, 4].map((g) => channels.filter((c) => c.muteGroups.includes(g)).length);
  const fxBypass = master.fxBypass ?? [false, false, false, false];

  const findLastGateChannel = (axis: 'X' | 'Y'): ChannelState | null => {
    let best: ChannelState | null = null;
    let bestPeak = 0.03;
    for (const ch of channels) {
      if (ch.autoMix !== axis || ch.mute) continue;
      const pk = channelMeters[ch.id]?.peak ?? 0;
      if (pk > bestPeak) {
        bestPeak = pk;
        best = ch;
      }
    }
    return best;
  };
  const lastGateX = autoMixX ? findLastGateChannel('X') : null;
  const lastGateY = autoMixY ? findLastGateChannel('Y') : null;

  const utilBtnClass =
    'relative flex flex-col items-center justify-center gap-0.5 h-[38px] bg-gradient-to-b from-[#4E5156] to-[#3B3E42] hover:from-[#5B5F65] border border-[#1E2023] rounded-[2px] text-[#E5E7EB] transition-colors';

  return (
    <aside className="w-[188px] shrink-0 h-full bg-[#3A3C3F] border-l border-[#161719] flex flex-col justify-between p-1.5 select-none overflow-hidden">
      {/* Top Wordmark & 2x4 Utility Grid */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between px-1 py-0.5">
          <img
            src={XAIR_ASSETS.xAirLogo}
            alt="X AIR"
            draggable={false}
            className="h-[22px] w-auto object-contain select-none pointer-events-none"
          />
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onReset}
              title="Reset Konsol"
              className="p-1 text-[#A0A4AB] hover:text-white bg-[#232528] border border-[#18191B] rounded-[2px]"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
            <div className="flex items-center bg-[#232528] border border-[#18191B] rounded-[2px]">
              <button
                type="button"
                onClick={() => onChangeBpm(Math.max(60, bpm - 2))}
                className="px-1 text-[10px] text-[#A0A4AB] hover:text-white"
              >
                -
              </button>
              <span className="px-1 font-mono text-[9px] text-[#24E0E8] tabular-nums">{bpm}</span>
              <button
                type="button"
                onClick={() => onChangeBpm(Math.min(180, bpm + 2))}
                className="px-1 text-[10px] text-[#A0A4AB] hover:text-white"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1">
          <button type="button" onClick={onOpenSetup} className={utilBtnClass} title="Preferensi GUI">
            <img src={XAIR_UTIL_ICONS.setup.off} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <span className="text-[9px] leading-none">Setup</span>
          </button>
          <button type="button" onClick={onOpenRouting} className={utilBtnClass} title="Matriks Routing In/Out">
            <img src={XAIR_UTIL_ICONS.inOut.off} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <span className="text-[9px] leading-none">In/Out</span>
          </button>
          <button type="button" onClick={onOpenExport} className={utilBtnClass} title="Ekspor Kode JUCE C++">
            <Code2 className="w-4 h-4 text-[#24E0E8]" />
            <span className="text-[9px] leading-none">C++</span>
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            className={`flex flex-col items-center justify-center gap-0.5 h-[38px] border rounded-[2px] transition-colors ${
              isPlaying
                ? 'bg-[#B91C1C] border-[#FF5A5A] text-white'
                : 'bg-[#1D4729] border-[#52D638] text-[#B8F7AC] hover:bg-[#245A34]'
            }`}
            title="Putar / Hentikan Mesin Audio"
          >
            {isPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            <span className="text-[9px] font-semibold leading-none">{isPlaying ? 'Stop' : 'Play'}</span>
          </button>

          <button type="button" onClick={onOpenSnapshots} className={utilBtnClass} title="Simpan Snapshot">
            <img src={XAIR_UTIL_ICONS.save.off} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <span className="text-[9px] leading-none">Save</span>
          </button>
          <button type="button" onClick={onOpenSnapshots} className={utilBtnClass} title="Muat Scene JSON">
            <img src={XAIR_UTIL_ICONS.load.off} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <span className="text-[9px] leading-none">Load</span>
          </button>
          <button type="button" onClick={onCopyChannel} className={utilBtnClass} title="Salin Parameter Kanal">
            <img src={XAIR_UTIL_ICONS.copy.off} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <span className="text-[9px] leading-none">Copy</span>
          </button>
          <button
            type="button"
            onClick={onPasteChannel}
            disabled={!hasClipboard}
            className={`${utilBtnClass} ${
              hasClipboard ? 'border-[#24E0E8]/70' : 'opacity-40 cursor-not-allowed'
            }`}
            title={hasClipboard ? 'Tempel Parameter Kanal (clipboard siap)' : 'Tempel Parameter Kanal (kosong)'}
          >
            {hasClipboard && <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#24E0E8]" />}
            <img
              src={hasClipboard ? XAIR_UTIL_ICONS.paste.on : XAIR_UTIL_ICONS.paste.off}
              alt=""
              draggable={false}
              className="w-5 h-5 object-contain pointer-events-none"
            />
            <span className="text-[9px] leading-none">Paste</span>
          </button>
        </div>

        {/* USB Master WAV Recorder Bar */}
        <button
          type="button"
          onClick={onOpenRecorder}
          className={`flex items-center justify-between px-2 h-[24px] rounded-[2px] border text-[10px] font-semibold transition-colors ${
            isRecording
              ? 'bg-[#451414] border-[#FF5A5A] text-[#FECACA]'
              : 'bg-[#232528] hover:bg-[#2F3238] border-[#18191B] text-[#D1D5DB]'
          }`}
          title="Perekam Master Stereo WAV (USB Recorder)"
        >
          <span className="flex items-center gap-1.5">
            <img
              src={isRecording ? XAIR_UTIL_ICONS.recorder.on : XAIR_UTIL_ICONS.recorder.off}
              alt=""
              draggable={false}
              className={`w-4 h-4 object-contain pointer-events-none ${isRecording ? 'animate-pulse' : ''}`}
            />
            {isRecording ? 'REC LR' : 'USB Rec'}
          </span>
          <span className="font-mono text-[9px] tabular-nums text-[#24E0E8]">
            {isRecording ? fmtSec(recSeconds) : 'WAV'}
          </span>
        </button>
      </div>

      {/* Middle-Bottom: AUTO MIX, DCA, SOF Buses/FX + Main LR Fader */}
      <div className="flex flex-col gap-1 mt-1 flex-1 justify-end">
        <div className="flex items-stretch gap-1.5">
          {/* Left control column */}
          <div className="flex-1 flex flex-col gap-1 min-w-0">
            {/* AUTO MIX */}
            <div className="bg-[#18191B] border border-[#101113] p-1 text-center">
              <div className="text-[9px] font-semibold tracking-wide text-[#D1D5DB] mb-1">
                AUTO MIX
              </div>
              <div className="flex items-center justify-between gap-1 px-1">
                <button
                  type="button"
                  onClick={() => onToggleAutoMix('X')}
                  className={`w-6 h-5 text-[10px] font-bold border rounded-[1px] ${
                    autoMixX
                      ? 'bg-[#24E0E8] text-black border-[#24E0E8]'
                      : 'bg-[#D1D5DB] text-black border-[#555]'
                  }`}
                >
                  X
                </button>
                <span className="text-[8px] text-[#9CA3AF]">Active</span>
                <button
                  type="button"
                  onClick={() => onToggleAutoMix('Y')}
                  className={`w-6 h-5 text-[10px] font-bold border rounded-[1px] ${
                    autoMixY
                      ? 'bg-[#24E0E8] text-black border-[#24E0E8]'
                      : 'bg-[#D1D5DB] text-black border-[#555]'
                  }`}
                >
                  Y
                </button>
              </div>
              <div className="flex items-center justify-between px-1.5 mt-1 text-[7px] text-[#9CA3AF]">
                <span
                  title={lastGateX ? `Last Gate X: CH ${String(lastGateX.index).padStart(2, '0')} (${lastGateX.name})` : 'Last Gate X'}
                  className={`w-2.5 h-2.5 border flex items-center justify-center font-mono text-[6px] ${
                    lastGateX
                      ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-bold shadow-[0_0_5px_rgba(36,224,232,0.8)]'
                      : autoMixX
                        ? 'bg-[#143038] border-[#24E0E8]/70 text-[#24E0E8]'
                        : 'border-[#666]'
                  }`}
                >
                  {lastGateX ? String(lastGateX.index).padStart(2, '0') : ''}
                </span>
                <span>Last Gate</span>
                <span
                  title={lastGateY ? `Last Gate Y: CH ${String(lastGateY.index).padStart(2, '0')} (${lastGateY.name})` : 'Last Gate Y'}
                  className={`w-2.5 h-2.5 border flex items-center justify-center font-mono text-[6px] ${
                    lastGateY
                      ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-bold shadow-[0_0_5px_rgba(36,224,232,0.8)]'
                      : autoMixY
                        ? 'bg-[#143038] border-[#24E0E8]/70 text-[#24E0E8]'
                        : 'border-[#666]'
                  }`}
                >
                  {lastGateY ? String(lastGateY.index).padStart(2, '0') : ''}
                </span>
              </div>
            </div>

            {/* DCA GROUPS + Spill */}
            <div>
              <div className="flex items-center justify-between px-0.5 mb-0.5">
                <span className="text-[8px] font-semibold tracking-wider text-[#D1D5DB]">
                  DCA GROUPS
                </span>
                {dcaSpill !== null && (
                  <button
                    type="button"
                    onClick={() => onSetDcaSpill(null)}
                    className="text-[7px] text-[#24E0E8] hover:underline font-semibold"
                  >
                    ALL
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-0.5">
                {[0, 1, 2, 3].map((i) => {
                  const groupNum = i + 1;
                  const spilled = dcaSpill === groupNum;
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => onToggleDca(i)}
                      onDoubleClick={() => onSetDcaSpill(spilled ? null : groupNum)}
                      title={`DCA ${groupNum} (${dcaCounts[i]} kanal) · Klik: Mute · Klik ganda: Spill`}
                      className={`h-[20px] text-[10px] font-semibold border rounded-[1px] ${
                        dcaActive[i]
                          ? 'bg-[#C91D1D] border-[#FF5A5A] text-white'
                          : spilled
                            ? 'bg-[#24E0E8] border-[#67E8F9] text-black'
                            : 'bg-gradient-to-b from-[#55585E] to-[#3B3E42] border-[#1A1B1D] text-white'
                      }`}
                    >
                      {groupNum}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-4 gap-0.5 mt-0.5">
                {[1, 2, 3, 4].map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onSetDcaSpill(dcaSpill === g ? null : g)}
                    title={`Tampilkan hanya kanal DCA ${g} (${dcaCounts[g - 1]} kanal)`}
                    className={`h-[13px] text-[7px] font-semibold border rounded-[1px] tracking-tight ${
                      dcaSpill === g
                        ? 'bg-[#143038] border-[#24E0E8] text-[#24E0E8]'
                        : 'bg-[#232528] border-[#141517] text-[#8C9098] hover:text-white'
                    }`}
                  >
                    Spill
                  </button>
                ))}
              </div>
              {/* Authentic X-AIR Edit Select divider */}
              <div className="flex items-center gap-1 mt-1 px-0.5">
                <span className="flex-1 h-px bg-[#6B7078]/60" />
                <span className="text-[8px] font-semibold text-[#D1D5DB] leading-none">Select</span>
                <span className="flex-1 h-px bg-[#6B7078]/60" />
              </div>
            </div>

            {/* Clr Solo (lights amber when any channel or master is soloed) */}
            <button
              type="button"
              onClick={onClearSolo}
              disabled={soloCount === 0}
              title={soloCount > 0 ? `Matikan semua Solo (${soloCount} aktif)` : 'Tidak ada Solo aktif'}
              className={`h-[22px] text-[10px] font-semibold border rounded-[1px] transition-colors ${
                soloCount > 0
                  ? 'bg-[#D99B16] border-[#FCD34D] text-black hover:bg-[#E5A924]'
                  : 'bg-gradient-to-b from-[#4E5156] to-[#36393D] border-[#1A1B1D] text-[#A0A4AB] cursor-default'
              }`}
            >
              {soloCount > 0 ? `Clr Solo (${soloCount})` : 'Clr Solo'}
            </button>

            {/* Main LR Select */}
            <button
              type="button"
              onClick={() => onSetSofTarget('main')}
              className={`h-[24px] text-[11px] font-semibold rounded-[1px] border ${
                isMainActive
                  ? 'bg-[#1D2528] border-[#24E0E8] text-[#24E0E8]'
                  : 'bg-[#2A2C30] border-[#141517] text-[#CBD5E1] hover:text-white'
              }`}
            >
              Main LR
            </button>

            {/* Bus 1..6 Authentic Outer-Edge Yellow SOF Grid (Odd = left bar, Even = right bar) */}
            <div className="grid grid-cols-2 gap-0.5">
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const target = `bus${n}` as SofTarget;
                const active = sofTarget === target;
                const isOdd = n % 2 === 1;
                const tap = master.busTaps[n - 1];
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSetSofTarget(active ? 'main' : target)}
                    title={`Bus ${n} (${tap}) · Sends on Faders`}
                    className={`h-[20px] text-[10px] font-semibold rounded-[1px] transition-colors border-y border-[#141517] ${
                      isOdd
                        ? 'border-l-[3px] border-r border-r-[#141517] border-l-[#E5D229]'
                        : 'border-r-[3px] border-l border-l-[#141517] border-r-[#E5D229]'
                    } ${
                      active
                        ? 'bg-[#3A3512] text-[#FEF08A]'
                        : 'bg-[#2B2D30] text-[#E5E7EB] hover:bg-[#3A3D42]'
                    }`}
                  >
                    Bus {n}
                  </button>
                );
              })}
            </div>

            {/* FX 1..4 Blue-Edged SOF List with mini rack faceplate graphics */}
            <div className="flex flex-col gap-0.5">
              {[1, 2, 3, 4].map((n) => {
                const target = `fx${n}` as SofTarget;
                const active = sofTarget === target;
                const bypassed = Boolean(fxBypass[n - 1]);
                const tap = master.fxTaps[n - 1];
                const fxId = master.fxTypes?.[n - 1];
                const fxDef = getFxDef(fxId, n - 1);
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onSetSofTarget(active ? 'main' : target)}
                    onDoubleClick={() => onSwitchTab?.('fx')}
                    title={`FX ${n} · ${fxDef.name} (${tap})${bypassed ? ' · BYPASS' : ''} · Klik: SOF · Klik ganda: tab FX`}
                    className={`h-[21px] flex items-center gap-1 px-1 border-l-[3px] rounded-[1px] ${
                      active
                        ? 'bg-[#14304C] border-[#24E0E8] text-[#67E8F9]'
                        : 'bg-[#232528] border-[#2B8CE8] text-[#93C5FD] hover:bg-[#2F3338]'
                    }`}
                  >
                    <span className="text-[9px] font-bold whitespace-nowrap">FX {n}</span>
                    <FxMiniFaceplate fxId={fxId} idx={n - 1} bypassed={bypassed} />
                    {bypassed && <span className="text-[6px] font-mono text-[#9CA3AF]">OFF</span>}
                  </button>
                );
              })}
            </div>

            {/* Mute Groups 1..4 */}
            <div>
              <div className="grid grid-cols-4 gap-0.5">
                {[0, 1, 2, 3].map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onToggleMuteGroup(i)}
                    title={`Mute Group ${i + 1} (${muteGroupCounts[i]} kanal)`}
                    className={`h-[22px] text-[10px] font-semibold border rounded-[1px] ${
                      muteGroupsActive[i]
                        ? 'bg-[#C91D1D] border-[#FF5A5A] text-white shadow-[0_0_6px_rgba(239,68,68,0.45)]'
                        : 'bg-gradient-to-b from-[#55585E] to-[#3B3E42] border-[#1A1B1D] text-white'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
              <div className="text-[8px] text-center font-semibold tracking-wider text-[#D1D5DB] mt-0.5">
                MUTE GROUPS
              </div>
            </div>
          </div>

          {/* Rightmost Docked Main LR Strip with clickable mini active channel / Master overview */}
          <div
            onMouseDown={() => onSelectMaster?.()}
            className={`w-[46px] shrink-0 flex flex-col gap-1 cursor-pointer ${
              isMasterSelected ? 'outline outline-1 outline-[#24E0E8] -outline-offset-1 z-10' : ''
            }`}
          >
            {/* Iconic X-AIR Edit mini channel EQ/Dyn/Pan thumbnail above LR */}
            {(() => {
              const eqBypass = isMasterSelected ? (master.eqBypass ?? false) : selectedChannel.eqBypass;
              const eqLowDb = isMasterSelected ? (master.eqLowDb ?? 0) : selectedChannel.eqLowDb;
              const eqLowMidDb = isMasterSelected ? (master.eqLowMidDb ?? 0) : selectedChannel.eqLowMidDb;
              const eqHighMidDb = isMasterSelected ? (master.eqHighMidDb ?? 0) : selectedChannel.eqHighMidDb;
              const eqHighDb = isMasterSelected ? (master.eqHighDb ?? 0) : selectedChannel.eqHighDb;
              const compEnabled = isMasterSelected ? (master.compEnabled ?? false) : selectedChannel.compEnabled;
              const compThresholdDb = isMasterSelected ? (master.compThresholdDb ?? -18) : selectedChannel.compThresholdDb;
              const compRatio = isMasterSelected ? (master.compRatio ?? 3) : selectedChannel.compRatio;
              const pan = isMasterSelected ? (master.pan ?? 0) : selectedChannel.pan;
              const thrNorm = Math.max(0, Math.min(1, (compThresholdDb + 60) / 60));
              const kx = thrNorm * 40;
              const ky = (1 - thrNorm) * 16;
              const outTop = compEnabled
                ? compThresholdDb + (0 - compThresholdDb) / Math.max(1, compRatio)
                : 0;
              const endY = (1 - Math.max(0, Math.min(1, (outTop + 60) / 60))) * 16;

              return (
                <button
                  type="button"
                  onClick={() => onSwitchTab?.('channel')}
                  title={
                    isMasterSelected
                      ? 'Master LR · Klik untuk buka tab Channel'
                      : `Kanal aktif: ${selectedChannel.name} · Klik untuk buka tab Channel`
                  }
                  className="bg-[#111214] border border-[#2C2F36] hover:border-[#24E0E8] p-[2px] flex flex-col gap-[2px] text-left transition-colors"
                >
                  <div className="h-[18px] bg-[#07080A] border border-[#24E0E8]/80 relative flex items-center">
                    <svg viewBox="0 0 40 16" className="w-full h-full">
                      <line x1="0" y1="8" x2="40" y2="8" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
                      <polyline
                        fill="none"
                        stroke={eqBypass ? '#6B7280' : '#F28C28'}
                        strokeWidth="1.2"
                        points={`0,${Math.max(2, Math.min(14, 8 - eqLowDb * 0.35))} 13,${Math.max(2, Math.min(14, 8 - eqLowMidDb * 0.35))} 26,${Math.max(2, Math.min(14, 8 - eqHighMidDb * 0.35))} 40,${Math.max(2, Math.min(14, 8 - eqHighDb * 0.35))}`}
                      />
                    </svg>
                  </div>
                  <div className="h-[18px] bg-[#07080A] border border-[#2A2C30] relative">
                    <svg viewBox="0 0 40 16" className="w-full h-full">
                      <line x1="0" y1="16" x2="40" y2="0" stroke="rgba(255,255,255,0.14)" strokeWidth="0.6" />
                      <polyline
                        fill="none"
                        stroke={compEnabled ? '#24E0E8' : '#6B7280'}
                        strokeWidth="1.1"
                        points={`0,16 ${kx.toFixed(1)},${ky.toFixed(1)} 40,${endY.toFixed(1)}`}
                      />
                    </svg>
                  </div>
                  <div className="h-[10px] bg-[#07080A] border border-[#2A2C30] relative overflow-hidden">
                    <svg viewBox="0 0 40 10" preserveAspectRatio="none" className="w-full h-full opacity-35">
                      <polygon points="0,0 20,5 0,10" fill="#9CA3AF" />
                      <polygon points="40,0 20,5 40,10" fill="#9CA3AF" />
                    </svg>
                    <div
                      className="absolute top-0 bottom-0 w-[2px] -translate-x-1/2 bg-[#E5E7EB]"
                      style={{ left: `calc(1px + ${((pan + 1) / 2).toFixed(4)} * (100% - 2px))` }}
                    />
                  </div>
                </button>
              );
            })()}

            <div className="flex-1 flex flex-col bg-[#222427] border border-[#111214]">
              <div className="bg-[#24E0E8] text-black text-[10px] font-bold text-center py-0.5">
                LR
              </div>
              <button
                type="button"
                onClick={() => onUpdateMaster({ solo: !master.solo })}
                className={`mx-[2px] mt-[2px] h-[20px] text-[9px] font-semibold border rounded-[1px] ${
                  master.solo
                    ? 'bg-[#D99B16] border-[#FCD34D] text-black'
                    : 'bg-[#3A3D42] border-[#111] text-[#E5E7EB]'
                }`}
              >
                Solo
              </button>
              <button
                type="button"
                onClick={() => onResetClips?.()}
                title={masterMeter.clipped ? 'CLIP terdeteksi · Klik untuk reset' : 'Level Master LR'}
                className={`mx-[2px] mt-[2px] h-[16px] flex items-center justify-center font-mono text-[9px] tabular-nums ${
                  masterMeter.clipped
                    ? 'bg-[#B91C1C] text-white font-bold'
                    : 'bg-[#141517] text-[#24E0E8]'
                }`}
              >
                {formatDb(master.faderDb)}
              </button>
              <div className="flex-1 flex items-stretch py-0.5 min-h-[120px]">
                <XAirFader
                  valueDb={master.faderDb}
                  onChange={(db) => onUpdateMaster({ faderDb: db })}
                  label="Main LR Fader"
                  stripeColor="#24E0E8"
                  fillHeight
                  meterRms={Math.max(masterMeter.rmsL, masterMeter.rmsR)}
                  meterPeak={Math.max(masterMeter.peakL, masterMeter.peakR)}
                />
              </div>
              <button
                type="button"
                onClick={() => onUpdateMaster({ mute: !master.mute })}
                className={`mx-[2px] mb-[2px] h-[20px] shrink-0 text-[9px] font-semibold border rounded-[1px] ${
                  master.mute
                    ? 'bg-[#C91D1D] border-[#FF5A5A] text-white'
                    : 'bg-[#3A3D42] border-[#111] text-[#E5E7EB]'
                }`}
              >
                Mute
              </button>
              <div
                className={`text-[9px] leading-tight text-center font-semibold pb-0.5 shrink-0 ${
                  isMasterSelected ? 'text-[#24E0E8]' : 'text-[#D1D5DB]'
                }`}
              >
                LR
              </div>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
