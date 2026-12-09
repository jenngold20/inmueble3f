import React, { useMemo, useState } from 'react';
import { COLOR_LIMITE_PARTIDO, COLOR_LOCALIDADES } from '../constants/mapa';
import { GRUPOS_CAPA, type GrupoCapaId } from '../constants/capas';
import type { FeatureZona } from '../schemas/geojson.schema';

interface ControlCapasProps {
  visibles: Record<GrupoCapaId, boolean>;
  onToggle: (id: GrupoCapaId) => void;
  disponible: boolean;
  zonas: FeatureZona[];
}

function obtenerColorGrupo(
  id: GrupoCapaId,
  zonas: FeatureZona[]
): string | null {
  if (id === 'limite') {
    return COLOR_LIMITE_PARTIDO;
  }

  if (id === 'localidades') {
    return COLOR_LOCALIDADES;
  }

  const zona = zonas.find((feature) => feature.properties.categoria === id);
  return zona ? zona.properties.color : null;
}

/**
 * Panel de capas accesible. En pantallas chicas arranca colapsado para no
 * tapar el mapa; en escritorio arranca abierto.
 */
export const ControlCapas: React.FC<ControlCapasProps> = React.memo(({
  visibles,
  onToggle,
  disponible,
  zonas,
}) => {
  const [expandido, setExpandido] = useState<boolean>(
    () => typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches
  );

  const colores = useMemo<Record<GrupoCapaId, string | null>>(
    () => ({
      industrial: obtenerColorGrupo('industrial', zonas),
      comercial: obtenerColorGrupo('comercial', zonas),
      logistica_pesada: obtenerColorGrupo('logistica_pesada', zonas),
      residencial: obtenerColorGrupo('residencial', zonas),
      localidades: obtenerColorGrupo('localidades', zonas),
      limite: obtenerColorGrupo('limite', zonas),
    }),
    [zonas]
  );

  return (
    <div className="absolute top-4 right-4 z-[400] w-60 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white/95 shadow-sm backdrop-blur-sm">
      <button
        type="button"
        aria-expanded={expandido}
        aria-controls="panel-capas"
        onClick={() => setExpandido((valor) => !valor)}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-municipal-800 transition-colors duration-200 hover:bg-municipal-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-municipal-500 motion-reduce:transition-none"
      >
        <span>Capas del mapa</span>
        <svg
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
            expandido ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        >
          <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {expandido && (
        <fieldset
          id="panel-capas"
          className="max-h-[70vh] overflow-y-auto border-t border-slate-200 px-2 py-2"
        >
          <legend className="sr-only">Capas de zonificación del mapa</legend>

          {!disponible ? (
            <p className="px-1 py-1 text-[11px] leading-snug text-slate-600">
              Las capas de zonificación no están disponibles.
            </p>
          ) : (
            <div className="space-y-2">
              {(
                [
                  { tituloSeccion: 'Zonificación (Áreas)', tipo: 'area' as const },
                  { tituloSeccion: 'Referencias territoriales (Límites)', tipo: 'linea' as const },
                ] as const
              ).map(({ tituloSeccion, tipo }) => (
                <div key={tipo} className="space-y-0.5">
                  <p className="px-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    {tituloSeccion}
                  </p>
                  {GRUPOS_CAPA.filter((grupo) => grupo.tipoVisual === tipo).map((grupo) => {
                    const color = colores[grupo.id];
                    const inputId = `capa-${grupo.id}`;

                    return (
                      <label
                        key={grupo.id}
                        htmlFor={inputId}
                        className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1.5 hover:bg-municipal-50/70"
                      >
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={visibles[grupo.id]}
                          onChange={() => onToggle(grupo.id)}
                          className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1"
                        />
                        {grupo.tipoVisual === 'area' ? (
                          <span
                            className={`mt-1 h-3 w-3 shrink-0 rounded-sm border ${
                              color ? '' : 'border-slate-400 bg-slate-300'
                            }`}
                            style={
                              color
                                ? {
                                    backgroundColor: `${color}66`,
                                    borderColor: color,
                                  }
                                : undefined
                            }
                            aria-hidden="true"
                          />
                        ) : (
                          <span
                            className="mt-2 h-0 w-3.5 shrink-0 border-t-2 border-dashed"
                            style={{ borderColor: color ?? '#334155' }}
                            aria-hidden="true"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold leading-snug text-slate-900">
                            {grupo.titulo}
                          </span>
                          <span className="block text-[11px] leading-snug text-slate-500">
                            {grupo.detalle}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              ))}
              <p className="border-t border-slate-200 px-1 pt-2 text-[11px] leading-snug text-slate-600">
                Capas de carácter orientativo. Verificar factibilidad y habilitación ante el Municipio.
              </p>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );
});

ControlCapas.displayName = 'ControlCapas';
