import React from 'react';
import { MAPAS_BASE, type MapaBaseId } from '../constants/mapa-base';

interface SelectorMapaBaseProps {
  seleccionado: MapaBaseId;
  onCambiar: (id: MapaBaseId) => void;
}

/**
 * Selector de mapa base como radio-group nativo: las flechas del teclado
 * navegan entre opciones sin lógica extra (CARD-GEO-10, D4).
 */
export const SelectorMapaBase: React.FC<SelectorMapaBaseProps> = React.memo(
  ({ seleccionado, onCambiar }) => (
    <fieldset role="radiogroup" aria-label="Mapa base" className="space-y-0.5">
      {MAPAS_BASE.map((mapa) => {
        const inputId = `mapa-base-${mapa.id}`;

        return (
          <label
            key={mapa.id}
            htmlFor={inputId}
            className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1.5 hover:bg-municipal-50/70"
          >
            <input
              id={inputId}
              type="radio"
              name="mapa-base"
              value={mapa.id}
              checked={mapa.id === seleccionado}
              onChange={() => onCambiar(mapa.id)}
              className="h-4 w-4 shrink-0 cursor-pointer accent-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1"
            />
            <span className="text-xs font-semibold leading-snug text-slate-900">
              {mapa.titulo}
            </span>
          </label>
        );
      })}
    </fieldset>
  )
);

SelectorMapaBase.displayName = 'SelectorMapaBase';
