import { useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Truck, X } from 'lucide-react';
import { fmtAudit } from '../lib/dates';
import { normalizarNumero } from '../lib/measures';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function SectionTitle({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
};

export function Button({ variant = 'primary', size = 'md', className = '', children, ...props }: BtnProps) {
  const v = { primary: 'btn-primary', secondary: 'btn-secondary', ghost: 'btn-ghost', danger: 'btn-danger' }[variant];
  return (
    <button className={`${v} ${size === 'sm' ? 'min-h-[40px] px-3 text-xs' : ''} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function Input({ label, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      <input className={`input ${className}`} {...props} />
    </label>
  );
}

/**
 * Campo numérico de texto: permite vaciar el input, acepta "4.80" sin dejar un
 * cero pegado y sincroniza cambios externos sin reescribir lo que se está tecleando.
 */
export function NumberField({
  value,
  onValueChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number;
  onValueChange: (valor: number) => void;
  label?: string;
}) {
  const [texto, setTexto] = useState(() => String(value ?? 0));
  const ultimo = useRef(value);

  useEffect(() => {
    if (value !== ultimo.current) {
      ultimo.current = value;
      setTexto(String(value ?? 0));
    }
  }, [value]);

  function escribir(raw: string) {
    const limpio = normalizarNumero(raw);
    setTexto(limpio);
    const vacio = limpio === '' || limpio === '.' || limpio === ',' || limpio === '-' || limpio === '-.';
    const numero = vacio ? 0 : Number(limpio);
    const seguro = Number.isFinite(numero) ? numero : 0;
    ultimo.current = seguro;
    onValueChange(seguro);
  }

  return (
    <Input
      {...props}
      type="text"
      inputMode="decimal"
      value={texto}
      onChange={(e) => escribir(e.target.value)}
      onBlur={() => {
        if (texto === '' || texto === '.' || texto === ',' || texto === '-' || texto === '-.') {
          setTexto('0');
          ultimo.current = 0;
          onValueChange(0);
        }
      }}
    />
  );
}

export function Select({ label, children, className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label?: string; children: ReactNode }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      <select className={`input ${className}`} {...props}>{children}</select>
    </label>
  );
}

export function Textarea({ label, className = '', ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="label">{label}</span>}
      <textarea className={`input min-h-[88px] py-2.5 ${className}`} {...props} />
    </label>
  );
}

export function Badge({ children, color = 'slate' }: { children: ReactNode; color?: 'slate' | 'green' | 'amber' | 'red' | 'blue' | 'wood' | 'violet' }) {
  const colors = {
    slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
    green: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
    amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
    red: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
    blue: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300',
    wood: 'bg-wood-100 text-wood-800 dark:bg-wood-900/60 dark:text-wood-200',
    violet: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
  };
  return <span className={`chip ${colors[color]}`}>{children}</span>;
}

export function Modal({ open, onClose, title, children, ancho = 'max-w-lg' }: { open: boolean; onClose: () => void; title: string; children: ReactNode; ancho?: string }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        className={`animate-sube max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl dark:bg-slate-900 sm:rounded-2xl ${ancho}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-4">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ icono, titulo, texto }: { icono?: ReactNode; titulo: string; texto?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">{icono}</div>
      <p className="font-bold text-slate-700 dark:text-slate-200">{titulo}</p>
      {texto && <p className="mt-1 max-w-xs text-xs text-slate-500 dark:text-slate-400">{texto}</p>}
    </div>
  );
}

export function Stat({ label, value, tono = 'slate' }: { label: string; value: string; tono?: 'slate' | 'green' | 'amber' | 'red' | 'blue' }) {
  const tonos = {
    slate: 'text-slate-900 dark:text-white',
    green: 'text-emerald-600 dark:text-emerald-400',
    amber: 'text-wood-600 dark:text-wood-400',
    red: 'text-red-600 dark:text-red-400',
    blue: 'text-sky-600 dark:text-sky-400',
  };
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">{label}</p>
      <p className={`tabular mt-0.5 text-xl font-extrabold ${tonos[tono]}`}>{value}</p>
    </div>
  );
}

export function Tabs({ opciones, activa, onChange }: { opciones: Array<{ id: string; label: string }>; activa: string; onChange: (id: string) => void }) {
  return (
    <div className="no-scrollbar -mx-1 mb-4 flex gap-1 overflow-x-auto px-1">
      {opciones.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`min-h-[44px] whitespace-nowrap rounded-xl px-3.5 text-sm font-bold transition ${
            activa === o.id
              ? 'bg-wood-600 text-white shadow-sm dark:bg-wood-500 dark:text-slate-950'
              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function AuditStamp({ fecha, autor }: { fecha?: string; autor?: string }) {
  return (
    <span className="text-[11px] text-slate-500 dark:text-slate-400">
      {fmtAudit(fecha)}{autor ? ` · ${autor}` : ''}
    </span>
  );
}

/** Camión en ruta: avance continuo, vibración de motor y estela de velocidad. */
export function TruckEnCamino({ size = 20, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`camion-ruta relative inline-flex items-center justify-center ${className}`} aria-hidden="true">
      <span className="camion-estela absolute right-full mr-0.5 flex items-center gap-0.5">
        <i className="camion-linea block h-px w-2 bg-current opacity-60" />
        <i className="camion-linea block h-px w-3 bg-current opacity-80" />
      </span>
      <Truck size={size} strokeWidth={2.4} />
    </span>
  );
}
