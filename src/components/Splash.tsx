/** Splash de apertura de Taller LP: escudo con zoom, destello dorado y martillazo. */
export function Splash() {
  return (
    <div
      className="relative flex min-h-screen flex-col items-center justify-center gap-6 overflow-hidden bg-gradient-to-br from-wood-50 via-amber-50 to-slate-900 px-6 text-center dark:from-slate-950 dark:via-slate-900 dark:to-wood-950"
      role="status"
      aria-live="polite"
    >
      <div
        className="splash-brillo pointer-events-none absolute h-72 w-72 rounded-full blur-2xl sm:h-96 sm:w-96"
        style={{ background: 'conic-gradient(from 0deg, transparent 0deg, rgba(245,158,11,.85) 35deg, transparent 70deg, rgba(251,191,36,.7) 150deg, transparent 190deg, rgba(217,119,6,.75) 285deg, transparent 330deg)' }}
        aria-hidden="true"
      />
      <div className="relative">
        <img
          src="/logo-clean.png"
          alt="Logo de Taller LP"
          className="splash-logo h-40 w-40 rounded-[2rem] border-4 border-white/80 object-cover shadow-2xl shadow-wood-900/40 sm:h-52 sm:w-52 dark:border-white/20"
        />
        <svg className="splash-impacto absolute -bottom-4 -right-4 h-20 w-20 drop-shadow-lg sm:h-24 sm:w-24" viewBox="0 0 100 100" aria-hidden="true">
          <g stroke="#f59e0b" strokeWidth="5" strokeLinecap="round">
            <path d="M50 8v16M50 76v16M8 50h16M76 50h16M20 20l12 12M68 68l12 12M80 20L68 32M32 68L20 80" />
          </g>
          <g transform="rotate(-32 50 50)">
            <rect x="45" y="18" width="12" height="42" rx="3" fill="#d97706" />
            <rect x="22" y="16" width="56" height="20" rx="6" fill="#92400e" stroke="#fbbf24" strokeWidth="3" />
          </g>
        </svg>
      </div>
      <div className="relative">
        <p className="text-xl font-extrabold tracking-tight text-wood-900 dark:text-amber-100">Taller LP</p>
        <p className="mt-1 text-sm font-semibold text-slate-600 dark:text-slate-300">Cargando Taller LP...</p>
      </div>
    </div>
  );
}
