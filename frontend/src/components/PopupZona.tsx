import React from 'react';
import { CATEGORIA_LABEL } from '../constants/capas';
import type { PropiedadesZona } from '../schemas/geojson.schema';

interface PopupZonaProps {
  propiedades: PropiedadesZona;
}

/**
 * Contenido React del popup de una zona. El código oficial viaja siempre como
 * texto (nunca solo por color), según FRONTEND_GUIDELINES §5.
 */
export const PopupZona: React.FC<PopupZonaProps> = ({ propiedades }) => {
  const { codigo, nombre, categoria, descripcion, color, aptoLogistica } = propiedades;

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span className="text-sm font-bold text-municipal-800">{codigo}</span>
        <span className="rounded-full bg-municipal-50 px-2 py-0.5 text-[10px] font-semibold text-municipal-700">
          {CATEGORIA_LABEL[categoria]}
        </span>
      </div>

      <p className="text-sm font-semibold leading-snug text-slate-900">{nombre}</p>
      <p className="text-xs leading-relaxed text-slate-600">{descripcion}</p>

      {aptoLogistica && (
        <p className="rounded-md border border-marca-naranja/60 bg-amber-50 px-2 py-1 text-[11px] font-semibold leading-snug text-municipal-900">
          Apto para logística e industria pesada
        </p>
      )}
    </div>
  );
};
