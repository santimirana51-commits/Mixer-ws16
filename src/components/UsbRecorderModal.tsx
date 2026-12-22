import React from 'react';
import { Download, Play, Square, Trash2, Upload, X } from 'lucide-react';
import { XAIR_ASSETS, XAIR_UTIL_ICONS } from '../data/assets';

export interface RecordedTake {
  id: string;
  name: string;
  url: string;
  blob: Blob;
  durationSec: number;
  createdAt: string;
}

interface UsbRecorderModalProps {
  open: boolean;
  isRecording: boolean;
  elapsedSec: number;
  takes: RecordedTake[];
  onStart: () => void;
  onStop: () => void;
  onLoadToAux: (take: RecordedTake) => void;
  onDeleteTake: (id: string) => void;
  onClose: () => void;
}

export function formatRecTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const UsbRecorderModal: React.FC<UsbRecorderModalProps> = ({
  open,
  isRecording,
  elapsedSec,
  takes,
  onStart,
  onStop,
  onLoadToAux,
  onDeleteTake,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] bg-[#1D1F22] border border-[#3B3E45] rounded-[3px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#141618] border-b border-[#2C2F36]">
          <div className="flex items-center gap-2">
            <img
              src={isRecording ? XAIR_UTIL_ICONS.recorder.on : XAIR_UTIL_ICONS.recorder.off}
              alt=""
              draggable={false}
              className={`w-5 h-5 object-contain pointer-events-none ${isRecording ? 'animate-pulse' : ''}`}
            />
            <h2 className="text-xs font-semibold tracking-wide text-[#F3F4F6]">
              Perekam Master USB (Stereo 16-bit WAV)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#9CA3AF] hover:text-white rounded"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          {/* Transport Deck */}
          <div className="flex items-center justify-between gap-4 bg-[#111315] border border-[#2A2D33] px-4 py-3 rounded-[2px]">
            <div className="flex items-center gap-3">
              <img
                src={XAIR_ASSETS.cassetteDeck}
                alt="USB Deck"
                draggable={false}
                className={`h-[34px] w-auto object-contain rounded-[1px] border border-[#2C2F36] pointer-events-none ${
                  isRecording ? 'opacity-100' : 'opacity-70'
                }`}
              />
              <div className="flex flex-col">
                <span className="text-[10px] text-[#9CA3AF] uppercase tracking-wider">
                  {isRecording ? 'Sedang Merekam Main LR' : 'Siap Merekam'}
                </span>
                <span
                  className={`font-mono text-2xl font-bold tabular-nums leading-tight mt-0.5 ${
                    isRecording ? 'text-[#FF5A5A]' : 'text-[#24E0E8]'
                  }`}
                >
                  {formatRecTime(elapsedSec)}
                </span>
              </div>
            </div>

            {isRecording ? (
              <button
                type="button"
                onClick={onStop}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#C91D1D] hover:bg-[#DC2626] border border-[#FF5A5A] text-white rounded-[2px]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop & Simpan
              </button>
            ) : (
              <button
                type="button"
                onClick={onStart}
                className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#1D4729] hover:bg-[#245A34] border border-[#52D638] text-[#B8F7AC] rounded-[2px]"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Rekam LR
              </button>
            )}
          </div>

          {/* Recorded Takes */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[10px] text-[#9CA3AF] px-0.5">
              <span>Daftar Rekaman Sesi ({takes.length})</span>
              <span>48 kHz / 16-bit PCM</span>
            </div>

            {takes.length === 0 ? (
              <div className="bg-[#15171A] border border-dashed border-[#2F3238] py-6 text-center text-[11px] text-[#7C8088]">
                Belum ada rekaman. Tekan Rekam LR lalu putar musik atau mikrofon.
              </div>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[220px] overflow-y-auto">
                {takes.map((take) => (
                  <div
                    key={take.id}
                    className="flex items-center justify-between gap-2 bg-[#16181B] border border-[#2C2F35] px-2.5 py-2 rounded-[2px]"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-[#E5E7EB] truncate">{take.name}</div>
                      <div className="font-mono text-[9px] text-[#9CA3AF] tabular-nums">
                        {formatRecTime(take.durationSec)} · {(take.blob.size / 1024).toFixed(0)} KB · {take.createdAt}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onLoadToAux(take)}
                        title="Muat ke kanal Aux untuk putar ulang"
                        className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-[#2B2D32] hover:bg-[#383B42] border border-[#454850] text-[#24E0E8] rounded-[2px]"
                      >
                        <Upload className="w-3 h-3" />
                        Ke Aux
                      </button>
                      <a
                        href={take.url}
                        download={`${take.name.replace(/\s+/g, '_')}.wav`}
                        className="p-1.5 bg-[#2B2D32] hover:bg-[#383B42] border border-[#454850] text-[#E5E7EB] rounded-[2px]"
                        title="Unduh file .WAV"
                      >
                        <Download className="w-3 h-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteTake(take.id)}
                        className="p-1.5 bg-[#2B2D32] hover:bg-[#7F1D1D] border border-[#454850] text-[#FCA5A5] rounded-[2px]"
                        title="Hapus rekaman"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
