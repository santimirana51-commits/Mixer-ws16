import React from 'react';
import { X } from 'lucide-react';
import { XAIR_UTIL_ICONS } from '../data/assets';
import type { ChannelSourceType, ChannelState } from '../types/mixer';

interface RoutingModalProps {
  open: boolean;
  channels: ChannelState[];
  onChangeSource: (channelId: string, source: ChannelSourceType) => void;
  onUpdateChannel: (channelId: string, patch: Partial<ChannelState>) => void;
  onClose: () => void;
}

export const RoutingModal: React.FC<RoutingModalProps> = ({
  open,
  channels,
  onChangeSource,
  onUpdateChannel,
  onClose,
}) => {
  if (!open) return null;

  const inputChannels = channels.filter((c) => c.stripKind === 'input' || c.stripKind === 'aux');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[780px] max-h-[85vh] flex flex-col bg-[#222427] border border-[#44474D] rounded-[2px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#18191B] border-b border-[#32353A]">
          <div className="flex items-center gap-2.5">
            <img src={XAIR_UTIL_ICONS.routing.on} alt="" draggable={false} className="w-6 h-6 object-contain pointer-events-none shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-white">In/Out Routing Matrix</h2>
              <p className="text-[11px] text-[#9CA3AF]">
                Pilih sumber sinyal per kanal (A/D Synth, USB File WAV/MP3, atau Mic Live) dan penugasan Main LR.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-[#9CA3AF] hover:text-white" aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
            {inputChannels.map((ch) => (
              <div
                key={ch.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-[#181A1D] border border-[#2C2F34] text-[11px]"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-6 text-center font-mono text-[10px] py-0.5 rounded-[1px] shrink-0 ${
                      ch.stripKind === 'aux'
                        ? 'bg-[#D92626] text-white'
                        : 'bg-[#0B0C0E] text-[#24E0E8]'
                    }`}
                  >
                    {ch.stripKind === 'aux' ? 'AUX' : String(ch.index).padStart(2, '0')}
                  </span>
                  <span className="text-[#E5E7EB] font-medium truncate">{ch.name}</span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(['synth', 'file', 'mic'] as ChannelSourceType[]).map((src) => {
                    const disabled = src === 'synth' && !ch.instrument;
                    const active = ch.sourceType === src;
                    return (
                      <button
                        key={src}
                        type="button"
                        disabled={disabled}
                        onClick={() => onChangeSource(ch.id, src)}
                        className={`px-2 py-0.5 text-[10px] border rounded-[1px] ${
                          disabled
                            ? 'opacity-30 cursor-not-allowed bg-[#1F2124] border-[#333] text-[#777]'
                            : active
                              ? 'bg-[#24E0E8] border-[#67E8F9] text-black font-semibold'
                              : 'bg-[#2A2C30] border-[#404349] text-[#CBD5E1] hover:text-white'
                        }`}
                      >
                        {src === 'synth' ? 'SYN' : src === 'file' ? 'USB' : 'MIC'}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => onUpdateChannel(ch.id, { mainAssign: !ch.mainAssign })}
                    className={`ml-1 px-1.5 py-0.5 text-[10px] font-mono border rounded-[1px] ${
                      ch.mainAssign
                        ? 'bg-[#E67E22] border-[#F5B041] text-black font-semibold'
                        : 'bg-[#222427] border-[#404349] text-[#777]'
                    }`}
                  >
                    LR
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
