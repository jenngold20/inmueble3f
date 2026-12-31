import React from 'react';

interface BotonFavoritoProps {
  direccion: string;
  activo: boolean;
  onAlternar: () => void;
  className?: string;
  /** Botón con texto visible (barra de acciones de la ficha). Sin esto, solo el ícono. */
  conEtiqueta?: boolean;
}

/** Estrella para guardar o quitar un inmueble de "Mi Cartera". El estado se comunica con aria-pressed. */
export const BotonFavorito: React.FC<BotonFavoritoProps> = ({
  direccion,
  activo,
  onAlternar,
  className = '',
  conEtiqueta = false,
}) => (
  <button
    type="button"
    onClick={onAlternar}
    aria-pressed={activo}
    aria-label={`${conEtiqueta && activo ? 'Guardado' : 'Guardar'} ${direccion} en Mi Cartera`}
    title={activo ? 'Quitar de Mi Cartera' : 'Guardar en Mi Cartera'}
    className={`flex min-h-11 cursor-pointer touch-manipulation items-center justify-center rounded-md transition-colors hover:bg-municipal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 active:bg-municipal-100 motion-reduce:transition-none ${
      conEtiqueta
        ? 'flex-1 gap-2 border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:text-municipal-700'
        : 'min-w-11 shrink-0'
    } ${className}`}
  >
    <svg
      className={`h-6 w-6 shrink-0 ${activo ? 'fill-marca-amarillo stroke-municipal-800' : 'fill-none stroke-slate-500'}`}
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 3.5l2.63 5.33 5.87.85-4.25 4.15 1 5.86L12 16.93l-5.25 2.76 1-5.86L3.5 9.68l5.87-.85L12 3.5z" />
    </svg>
    {conEtiqueta && (activo ? 'Guardado' : 'Guardar')}
  </button>
);
