import { useRef, useState } from 'react';
import { Camera, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { comprimirFoto } from '../lib/photos';
import { subirRecibo } from '../lib/sync';

export function PhotoInput({
  value,
  onChange,
  label = 'Foto (opcional)',
  compact = false,
}: {
  value?: string;
  onChange: (dataUrl?: string) => void;
  label?: string;
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [procesando, setProcesando] = useState(false);

  async function handle(file?: File) {
    if (!file) return;
    setProcesando(true);
    try {
      onChange(await subirRecibo(await comprimirFoto(file), label.includes('oleta') ? 'boleta' : 'foto'));
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div>
      <span className="label">{label}</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => void handle(e.target.files?.[0])}
      />
      {value ? (
        <div className={`relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700 ${compact ? 'h-28' : 'h-40'}`}>
          <img src={value} alt="Foto capturada" className="h-full w-full object-cover" />
          <button
            type="button"
            onClick={() => onChange(undefined)}
            className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-xl bg-slate-950/70 text-white"
            aria-label="Quitar foto"
          >
            <Trash2 size={17} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 text-sm font-semibold text-slate-500 hover:border-wood-500 hover:text-wood-600 dark:border-slate-700 dark:text-slate-400"
        >
          {procesando ? <Loader2 size={18} className="animate-spin" /> : <><Camera size={18} /><ImagePlus size={18} /> Capturar / elegir foto</>}
        </button>
      )}
    </div>
  );
}
