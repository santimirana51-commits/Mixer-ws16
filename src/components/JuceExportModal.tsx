import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { MixerState } from '../types/mixer';
import { generateJuceProject } from '../utils/juceCodeGenerator';

interface JuceExportModalProps {
  open: boolean;
  state: MixerState;
  onClose: () => void;
}

export const JuceExportModal: React.FC<JuceExportModalProps> = ({ open, state, onClose }) => {
  const files = useMemo(() => generateJuceProject(state), [state]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const currentFile = files[activeIdx] ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(currentFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownload = () => {
    const blob = new Blob([currentFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = currentFile.filename.split('/').pop() ?? 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[960px] h-[600px] max-h-[90vh] flex flex-col bg-[#16191F] border border-[#323846] rounded-[4px] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#111318] border-b border-[#252A33] shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[#F0F2F5]">Ekspor Proyek JUCE C++ (Windows)</h2>
            <p className="text-[11px] text-[#7D8596]">
              Otomatis mengikuti nama kanal, warna tape, level fader, EQ, dan FX Anda saat ini.
            </p>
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

        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[#14171D] border-b border-[#252A33] overflow-x-auto shrink-0">
          <div className="flex items-center gap-1">
            {files.map((f, idx) => (
              <button
                key={f.filename}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`px-2.5 py-1 text-[11px] font-mono rounded-[3px] border whitespace-nowrap ${
                  idx === activeIdx
                    ? 'bg-[#262B35] border-[#E59534] text-[#FDBA74]'
                    : 'bg-transparent border-transparent text-[#8E96A4] hover:text-white hover:bg-[#1E222A]'
                }`}
              >
                {f.filename}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium bg-[#20242C] border border-[#353C4A] hover:border-[#E59534] text-[#E6E9EE] rounded-[3px] whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Tersalin' : 'Salin Kode'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold bg-[#E59534] hover:bg-[#F0A448] text-[#111318] rounded-[3px] whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Unduh File
            </button>
          </div>
        </div>

        <pre className="flex-1 overflow-auto p-4 bg-[#0B0D10] font-mono text-[12px] leading-relaxed text-[#D8DEE9] select-text">
          {currentFile.content}
        </pre>

        <div className="px-4 py-2 bg-[#111318] border-t border-[#252A33] flex items-center justify-between text-[11px] text-[#8E96A4] shrink-0">
          <span className="font-mono">
            cmake -B build -G "Visual Studio 17 2022" &amp;&amp; cmake --build build --config Release
          </span>
          <span>JUCE 8 · C++20</span>
        </div>
      </div>
    </div>
  );
};
