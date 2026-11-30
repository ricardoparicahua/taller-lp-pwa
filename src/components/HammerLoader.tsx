/** Pantalla de carga de ingreso: un martillo clava un clavo mientras se abren los datos del taller. */
export function HammerLoader() {
  return (
    <div className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-5 bg-gradient-to-br from-wood-50 via-slate-50 to-slate-200 px-6 text-center dark:from-slate-950 dark:via-slate-900 dark:to-slate-950" role="status" aria-live="polite">
      <svg viewBox="0 0 200 170" className="h-44 w-44" aria-hidden="true">
        {/* Tablero de trabajo */}
        <rect x="18" y="122" width="164" height="26" rx="5" fill="#92400e" />
        <rect x="18" y="120" width="164" height="8" rx="4" fill="#d97706" />
        <rect x="30" y="148" width="10" height="14" fill="#78350f" />
        <rect x="160" y="148" width="10" height="14" fill="#78350f" />
        {/* Clavo */}
        <rect x="94" y="78" width="11" height="44" rx="2" fill="#94a3b8" />
        <rect x="88" y="71" width="23" height="9" rx="3" fill="#cbd5e1" />
        {/* Destello del impacto */}
        <g className="animate-impact" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round">
          <line x1="99" y1="62" x2="99" y2="48" />
          <line x1="76" y1="69" x2="65" y2="58" />
          <line x1="122" y1="69" x2="133" y2="58" />
        </g>
        {/* Martillo */}
        <g className="animate-hammer">
          <rect x="118" y="42" width="13" height="74" rx="6" fill="#a16207" />
          <rect x="100" y="24" width="50" height="24" rx="5" fill="#64748b" />
          <rect x="100" y="24" width="50" height="7" rx="3" fill="#94a3b8" />
        </g>
      </svg>
      <div>
        <p className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Cargando datos del taller...</p>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Abriendo inventario, pedidos y ventas guardados</p>
      </div>
    </div>
  );
}
