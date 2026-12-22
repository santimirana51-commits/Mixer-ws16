import React, { useRef, useState } from 'react';
import { Download, Save, Trash2, Upload, X } from 'lucide-react';
import { XAIR_UTIL_ICONS } from '../data/assets';
import type { MixerScene, MixerState } from '../types/mixer';

interface SnapshotModalProps {
  open: boolean;
  scenes: MixerScene[];
  activeSceneId: string | null;
  currentState: MixerState;
  onLoadScene: (scene: MixerScene) => void;
  onSaveScene: (name: string) => void;
  onDeleteScene: (id: string) => void;
  onImportSceneJson: (state: MixerState, name: string) => void;
  onClose: () => void;
}

export const SnapshotModal: React.FC<SnapshotModalProps> = ({
  open,
  scenes,
  activeSceneId,
  currentState,
  onLoadScene,
  onSaveScene,
  onDeleteScene,
  onImportSceneJson,
  onClose,
}) => {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const handleExportFile = () => {
    const payload = JSON.stringify({ name: name.trim() || 'Konsol JUCE Scene', state: currentState }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name.trim() || 'konsol-juce-scene').toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { name?: string; state?: MixerState };
      if (!parsed.state || !Array.isArray(parsed.state.channels)) {
        setError('Format file scene tidak valid.');
        return;
      }
      setError(null);
      onImportSceneJson(parsed.state, parsed.name || file.name.replace(/\.json$/i, ''));
      onClose();
    } catch {
      setError('Gagal membaca file JSON scene.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] bg-[#16191F] border border-[#323846] rounded-[4px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#111318] border-b border-[#252A33]">
          <div className="flex items-center gap-2">
            <img src={XAIR_UTIL_ICONS.snapshots.on} alt="" draggable={false} className="w-5 h-5 object-contain pointer-events-none" />
            <h2 className="text-sm font-semibold text-[#F0F2F5]">Snapshot &amp; File Scene</h2>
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

        <div className="p-4 flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nama snapshot baru..."
              className="flex-1 px-3 py-1.5 text-xs bg-[#0E1014] border border-[#2D3340] focus:border-[#E59534] rounded-[3px] text-white outline-none"
            />
            <button
              type="button"
              onClick={() => {
                const trimmed = name.trim();
                if (!trimmed) return;
                onSaveScene(trimmed);
                setName('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#E59534] hover:bg-[#F0A448] text-[#111318] rounded-[3px] whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              Simpan
            </button>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImport(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] bg-[#20242C] border border-[#323846] hover:border-[#2CB6C9] text-[#CBD1DC] rounded-[3px]"
            >
              <Upload className="w-3.5 h-3.5" />
              Muat File .json
            </button>
            <button
              type="button"
              onClick={handleExportFile}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] bg-[#20242C] border border-[#323846] hover:border-[#E59534] text-[#CBD1DC] rounded-[3px]"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh Scene .json
            </button>
          </div>

          {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

          <div className="max-h-[260px] overflow-y-auto divide-y divide-[#222731] border border-[#262B35] rounded-[3px] bg-[#111318]">
            {scenes.map((scene, idx) => {
              const active = scene.id === activeSceneId;
              return (
                <div
                  key={scene.id}
                  className={`flex items-center justify-between px-3 py-2 text-xs ${
                    active ? 'bg-[#221E18]' : 'hover:bg-[#191D24]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onLoadScene(scene);
                      onClose();
                    }}
                    className="flex-1 text-left flex items-center gap-3"
                  >
                    <span className="font-mono text-[10px] text-[#7D8596] tabular-nums w-5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className={active ? 'text-[#FDBA74] font-semibold' : 'text-[#E6E9EE]'}>
                      {scene.name}
                    </span>
                    <span className="text-[10px] text-[#666E7C]">
                      {scene.builtIn ? 'Preset' : 'Kustom'}
                    </span>
                  </button>
                  {!scene.builtIn && (
                    <button
                      type="button"
                      onClick={() => onDeleteScene(scene.id)}
                      className="p-1 text-[#7D8596] hover:text-[#EF4444]"
                      aria-label={`Hapus ${scene.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
