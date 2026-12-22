import React, { useState } from 'react';
import { dbToPosition, formatDb, positionToDb } from '../data/presets';
import type { ChannelMeterData, ChannelState, GuiPreferences, SofTarget } from '../types/mixer';
import { SCRIBBLE_COLORS } from '../types/mixer';
import { XAirFader } from './XAirFader';

interface XAirStripProps {
  channel: ChannelState;
  selected: boolean;
  meter?: ChannelMeterData;
  sofTarget: SofTarget;
  prefs: GuiPreferences;
  muteGroupForced: boolean;
  muteGroupsActive?: [boolean, boolean, boolean, boolean];
  dcaActive?: [boolean, boolean, boolean, boolean];
  seamlessTopBorder?: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<ChannelState>) => void;
  onResetClip?: () => void;
}

export const XAirStrip: React.FC<XAirStripProps> = ({
  channel,
  selected,
  meter,
  sofTarget,
  prefs,
  muteGroupForced,
  muteGroupsActive = [false, false, false, false],
  dcaActive = [false, false, false, false],
  seamlessTopBorder = false,
  onSelect,
  onUpdate,
  onResetClip,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(channel.name);
  const [showColors, setShowColors] = useState(false);

  const isSof = sofTarget !== 'main';
  const isAux = channel.stripKind === 'aux';
  const isFx = channel.stripKind === 'fx';

  const activeDb = (() => {
    if (!isSof) return channel.faderDb;
    if (channel.stripKind !== 'input') return channel.faderDb;
    let send = 0;
    if (sofTarget.startsWith('bus')) {
      const idx = Number(sofTarget.replace('bus', '')) - 1;
      send = channel.busSends[idx] ?? 0;
    } else if (sofTarget.startsWith('fx')) {
      const idx = Number(sofTarget.replace('fx', '')) - 1;
      send = channel.fxSends[idx] ?? 0;
    }
    return send <= 0.001 ? -60 : positionToDb(send);
  })();

  const handleFaderChange = (db: number) => {
    if (!isSof || channel.stripKind !== 'input') {
      onUpdate({ faderDb: db });
      return;
    }
    const val = db <= -60 ? 0 : Math.max(0, Math.min(1, dbToPosition(db)));
    if (sofTarget.startsWith('bus')) {
      const idx = Number(sofTarget.replace('bus', '')) - 1;
      const next = [...channel.busSends] as [number, number, number, number, number, number];
      next[idx] = Number(val.toFixed(3));
      onUpdate({ busSends: next });
    } else if (sofTarget.startsWith('fx')) {
      const idx = Number(sofTarget.replace('fx', '')) - 1;
      const next = [...channel.fxSends] as [number, number, number, number];
      next[idx] = Number(val.toFixed(3));
      onUpdate({ fxSends: next });
    }
  };

  const stripeColor = isAux
    ? '#E02828'
    : isFx
      ? '#52E038'
      : isSof
        ? '#E5D229'
        : '#24E0E8';

  const headerBg = isAux
    ? '#D92626'
    : isFx
      ? '#52D638'
      : channel.color !== '#222427'
        ? channel.color
        : '#0A0B0D';

  const headerText = isFx ? 'text-black font-bold' : 'text-[#F0F2F5] font-semibold';

  const dcaMuted = channel.dcaGroups.some((d) => dcaActive[d - 1]);
  const effectivelyMuted = channel.mute || muteGroupForced || dcaMuted;
  const mutedVisual = prefs.invertMuteButtons ? !effectivelyMuted : effectivelyMuted;

  const commitName = () => {
    const trimmed = draft.trim();
    if (trimmed) onUpdate({ name: trimmed.slice(0, 10) });
    else setDraft(channel.name);
    setEditing(false);
  };

  const bottomCode =
    channel.stripKind === 'input'
      ? String(channel.index).padStart(2, '0')
      : channel.name;

  return (
    <div
      data-channel-id={channel.id}
      onMouseDown={onSelect}
      className={`relative flex flex-col flex-1 min-w-[44px] h-full bg-[#222427] border-r border-[#101113] select-none ${
        selected
          ? seamlessTopBorder
            ? 'shadow-[inset_1px_0_0_#24E0E8,inset_-1px_0_0_#24E0E8,inset_0_-1px_0_#24E0E8] z-10'
            : 'outline outline-1 outline-[#24E0E8] -outline-offset-1 z-10'
          : ''
      }`}
    >
      {/* Top Header / Scribble Strip (matches Aux Red, FX Green, Dark Input) */}
      <div className="relative px-[3px] pt-[3px] pb-[2px] border-b border-[#111214]">
        {editing ? (
          <input
            type="text"
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraft(channel.name);
                setEditing(false);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-[22px] text-[10px] text-center bg-black text-white border border-[#24E0E8] outline-none"
          />
        ) : (
          <button
            type="button"
            onDoubleClick={(e) => {
              if (channel.stripKind !== 'input') return;
              e.stopPropagation();
              setDraft(channel.name);
              setEditing(true);
            }}
            onContextMenu={(e) => {
              if (channel.stripKind !== 'input') return;
              e.preventDefault();
              setShowColors((v) => !v);
            }}
            title={channel.stripKind === 'input' ? 'Klik ganda: ganti nama · Klik kanan: warna' : channel.name}
            className={`w-full h-[22px] text-[11px] flex items-center justify-center rounded-[1px] truncate ${headerText}`}
            style={{ backgroundColor: headerBg }}
          >
            {channel.stripKind === 'input' ? String(channel.index).padStart(2, '0') : channel.name}
          </button>
        )}

        {showColors && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-full left-0.5 z-40 p-1 bg-[#2A2C2F] border border-[#555] grid grid-cols-4 gap-0.5 shadow-xl"
          >
            {SCRIBBLE_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => {
                  onUpdate({ color: hex });
                  setShowColors(false);
                }}
                className="w-4 h-4 border border-black/50"
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Solo Button */}
      <div className="px-[3px] pt-[3px]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onUpdate({ solo: !channel.solo });
          }}
          className={`w-full h-[20px] text-[10px] font-semibold rounded-[2px] border transition-colors ${
            channel.solo
              ? 'bg-[#D99B16] border-[#FCD34D] text-black'
              : 'bg-gradient-to-b from-[#45474B] to-[#323438] border-[#111] text-[#E5E7EB] hover:from-[#52555A]'
          }`}
        >
          Solo
        </button>
      </div>

      {/* dB Digital Readout Box (Merah saat clip · Klik reset clip · Alt+Klik: 0.0 dB) */}
      <div className="px-[3px] pt-[3px]">
        <button
          type="button"
          onClick={(e) => {
            if (e.altKey) {
              e.stopPropagation();
              handleFaderChange(0);
              return;
            }
            if (meter?.clipped) {
              e.stopPropagation();
              onResetClip?.();
            }
          }}
          title={
            meter?.clipped
              ? 'CLIP terdeteksi · Klik untuk reset · Alt+Klik: 0.0 dB'
              : isSof
                ? `Send ${sofTarget.toUpperCase()}: ${formatDb(activeDb)} dB · Alt+Klik: 0.0 dB`
                : `Fader: ${formatDb(activeDb)} dB · Alt+Klik: 0.0 dB`
          }
          className={`w-full h-[17px] border border-[#0B0C0E] flex items-center justify-center font-mono text-[10px] tabular-nums cursor-pointer transition-colors ${
            meter?.clipped
              ? 'bg-[#B91C1C] text-white font-bold'
              : selected
                ? 'bg-[#161719] text-[#24E0E8]'
                : isSof
                  ? 'bg-[#161719] text-[#E5D229]'
                  : 'bg-[#161719] text-[#D1D5DB]'
          }`}
        >
          {formatDb(activeDb)}
        </button>
      </div>

      {/* Circular DCA Group Indicators (1..4) matching Main tab circles */}
      <div className="flex items-center justify-center gap-[2px] py-[2px]">
        {[1, 2, 3, 4].map((d) => {
          const isMember = channel.dcaGroups.includes(d);
          const groupMuted = Boolean(dcaActive[d - 1]);
          return (
            <button
              key={d}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({
                  dcaGroups: isMember
                    ? channel.dcaGroups.filter((x) => x !== d)
                    : [...channel.dcaGroups, d].sort((a, b) => a - b),
                });
              }}
              title={`DCA ${d}${isMember ? (groupMuted ? ' (tergabung · MUTED)' : ' (tergabung)') : ' (klik untuk gabung)'}`}
              className={`w-[9px] h-[9px] rounded-full border flex items-center justify-center font-mono text-[5.5px] leading-none transition-colors ${
                isMember
                  ? groupMuted
                    ? 'bg-[#C91D1D] border-[#FF5A5A] text-white font-bold shadow-[0_0_4px_rgba(239,68,68,0.65)]'
                    : 'bg-[#24E0E8] border-[#67E8F9] text-black font-bold shadow-[0_0_4px_rgba(36,224,232,0.55)]'
                  : 'bg-[#181A1C] border-[#3E4146] text-[#5B6068] hover:border-[#9CA3AF] hover:text-[#CBD5E1]'
              }`}
            >
              {d}
            </button>
          );
        })}
      </div>

      {/* Metallic Fader Deck */}
      <div className="flex-1 min-h-[120px] px-0.5 py-1 flex items-stretch">
        <XAirFader
          valueDb={activeDb}
          onChange={handleFaderChange}
          label={`Fader ${channel.name}`}
          stripeColor={stripeColor}
          fillHeight
          onInteract={onSelect}
          meterRms={meter?.rms ?? 0}
          meterPeak={meter?.peak ?? 0}
        />
      </div>

      {/* Mute Group interactive square indicators (1..4) matching Main tab squares */}
      <div className="flex items-center justify-center gap-[2px] pb-[2px] pt-[1px]">
        {[1, 2, 3, 4].map((g) => {
          const isMember = channel.muteGroups.includes(g);
          const groupOn = Boolean(muteGroupsActive[g - 1]);
          return (
            <button
              key={g}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onUpdate({
                  muteGroups: isMember
                    ? channel.muteGroups.filter((x) => x !== g)
                    : [...channel.muteGroups, g].sort((a, b) => a - b),
                });
              }}
              title={`Mute Group ${g}${isMember ? (groupOn ? ' (tergabung · MUTED)' : ' (tergabung)') : ' (klik untuk gabung)'}`}
              className={`w-[8px] h-[8px] rounded-[1px] border flex items-center justify-center font-mono text-[5.5px] leading-none transition-colors ${
                isMember
                  ? groupOn
                    ? 'bg-[#C91D1D] border-[#FF5A5A] text-white font-bold shadow-[0_0_4px_rgba(239,68,68,0.7)]'
                    : 'bg-[#B8BCC4] border-[#E5E7EB] text-black font-bold'
                  : 'bg-[#181A1C] border-[#3E4146] text-[#5B6068] hover:border-[#9CA3AF] hover:text-[#CBD5E1]'
              }`}
            >
              {g}
            </button>
          );
        })}
      </div>

      {/* Mute Button */}
      <div className="px-[3px] pb-[2px]">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onUpdate({ mute: !channel.mute });
          }}
          className={`w-full h-[20px] text-[10px] font-semibold rounded-[2px] border transition-colors ${
            prefs.invertMuteButtons
              ? mutedVisual
                ? 'bg-[#2C7A3F] border-[#52D638] text-white'
                : 'bg-[#A11B1B] border-[#EF4444] text-white'
              : effectivelyMuted
                ? 'bg-[#C91D1D] border-[#FF5A5A] text-white'
                : 'bg-gradient-to-b from-[#45474B] to-[#323438] border-[#111] text-[#E5E7EB] hover:from-[#52555A]'
          }`}
        >
          {prefs.invertMuteButtons ? 'On' : 'Mute'}
        </button>
      </div>

      {/* Bottom Name / Index Label */}
      <div
        title={`${channel.name}${channel.dcaGroups.length > 0 ? ` · DCA ${channel.dcaGroups.join(',')}` : ''}${channel.linkedToNext ? ' · Stereo Linked' : ''}`}
        className={`h-[15px] text-[9px] font-medium text-center leading-[15px] truncate px-0.5 ${
          selected ? 'text-[#24E0E8]' : 'text-[#C5C8CE]'
        }`}
      >
        {channel.stripKind === 'input' ? `${String(channel.index).padStart(2, '0')} ${channel.name}` : bottomCode}
      </div>
    </div>
  );
};
