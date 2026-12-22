import React from 'react';
import { X } from 'lucide-react';
import { XAIR_UTIL_ICONS } from '../data/assets';
import type { GuiPreferences } from '../types/mixer';

interface GuiPrefsModalProps {
  open: boolean;
  prefs: GuiPreferences;
  onChange: (patch: Partial<GuiPreferences>) => void;
  onClose: () => void;
}

export const GuiPrefsModal: React.FC<GuiPrefsModalProps> = ({
  open,
  prefs,
  onChange,
  onClose,
}) => {
  if (!open) return null;

  const items: { key: keyof GuiPreferences; title: string; desc: string }[] = [
    {
      key: 'invertMuteButtons',
      title: 'Tombol Mute Terbalik (ON/OFF)',
      desc: 'Menampilkan tombol kanal menyala hijau saat aktif dan merah gelap saat mute.',
    },
    {
      key: 'showBusNames',
      title: 'Nama Bus pada Tombol SOF',
      desc: 'Gunakan label kustom (Mon 1 / Mon 2) pada selector Sends on Fader.',
    },
    {
      key: 'soloExclusive',
      title: 'Prioritas Solo Eksklusif',
      desc: 'Mengaktifkan Solo di satu kanal akan otomatis melepas Solo kanal lain.',
    },
    {
      key: 'confirmPopups',
      title: 'Konfirmasi Pop-Up Reset',
      desc: 'Tampilkan konfirmasi saat mengembalikan seluruh mixer ke pengaturan awal.',
    },
    {
      key: 'rtaOverlayOnEq',
      title: 'Tampilkan RTA di Grafik EQ',
      desc: 'Overlay penganalisis spektrum real-time langsung di belakang kurva EQ 4-band.',
    },
    {
      key: 'disableMouseWheel',
      title: 'Nonaktifkan Scroll Wheel',
      desc: 'Mencegah perubahan parameter tak sengaja saat menggulir mouse.',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[460px] bg-[#16191F] border border-[#323846] rounded-[4px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#111318] border-b border-[#252A33]">
          <div className="flex items-center gap-2">
            <img src={XAIR_UTIL_ICONS.prefs.on} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <h2 className="text-sm font-semibold text-[#F0F2F5]">Preferensi GUI</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#8E96A4] hover:text-white rounded"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-3 max-h-[80vh] overflow-y-auto">
          {/* UI Zoom / Scale Slider */}
          <div className="bg-[#111318] border border-[#252A33] rounded-[3px] p-3">
            <div className="flex items-center justify-between mb-1.5">
              <div>
                <div className="text-xs font-medium text-[#E6E9EE]">Skala Antarmuka (UI Zoom)</div>
                <div className="text-[10px] text-[#7D8596]">Sesuaikan ukuran konsol untuk monitor laptop atau layar lebar.</div>
              </div>
              <span className="font-mono text-xs font-bold text-[#24E0E8] tabular-nums">
                {Math.round((prefs.scaleFactor ?? 1) * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={prefs.scaleFactor ?? 1}
                onChange={(e) => onChange({ scaleFactor: Number(e.target.value) })}
                aria-label="UI Zoom Scale"
                className="flex-1 accent-[#24E0E8] h-1.5 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => onChange({ scaleFactor: 1.0 })}
                className="px-2 py-0.5 text-[10px] bg-[#22262F] hover:bg-[#2F3542] border border-[#343B48] text-[#E5E7EB] rounded-[2px]"
              >
                100%
              </button>
            </div>
          </div>

          <div className="flex flex-col divide-y divide-[#232832]">
            {items.map((item) => {
              const checked = Boolean(prefs[item.key]);
              return (
                <label
                  key={item.key}
                  className="flex items-start justify-between gap-4 py-2.5 cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-medium text-[#E6E9EE]">{item.title}</div>
                    <div className="text-[11px] text-[#7D8596] mt-0.5">{item.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() => onChange({ [item.key]: !checked })}
                    className={`relative w-9 h-5 rounded-full shrink-0 border transition-colors ${
                      checked
                        ? 'bg-[#24E0E8] border-[#67E8F9]'
                        : 'bg-[#12141A] border-[#343B48]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                        checked ? 'left-4' : 'left-0.5'
                      }`}
                    />
                  </button>
                </label>
              );
            })}
          </div>

          {/* Keyboard Shortcut Map */}
          <div className="bg-[#111318] border border-[#252A33] rounded-[3px] p-3">
            <div className="text-xs font-medium text-[#E6E9EE] mb-2">Peta Shortcut Keyboard</div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
              {[
                { key: 'Space', label: 'Play / Stop Audio' },
                { key: '1 – 8', label: 'Pilih Kanal 01–08' },
                { key: 'M', label: 'Mute Kanal Aktif' },
                { key: 'S', label: 'Solo Kanal Aktif' },
                { key: 'Shift + Seret', label: 'Presisi Halus Fader/EQ' },
                { key: 'Klik Ganda', label: 'Reset 0.0 dB / Default' },
                { key: 'Esc', label: 'Tutup Modal / Exit SOF' },
                { key: 'Dbl-Click DCA', label: 'Aktifkan Mode Spill' },
              ].map((sc) => (
                <div key={sc.key} className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] px-1.5 py-0.5 bg-[#1D2129] border border-[#343B48] text-[#24E0E8] rounded-[2px] whitespace-nowrap">
                    {sc.key}
                  </span>
                  <span className="text-[#9CA3AF] truncate">{sc.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
