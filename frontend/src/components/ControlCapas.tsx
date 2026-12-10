import React, { useMemo, useState } from 'react';
import {
  CAPAS_WMS,
  COLOR_LIMITE_PARTIDO,
  COLOR_LOCALIDADES,
  CREDITOS_MAPA,
  OPACIDAD_WMS_MAX,
  OPACIDAD_WMS_MIN,
  type CapaWmsId,
  type EstadoCapaWms,
  type MapaBaseId,
} from '../constants/mapa-base';
import {
  GRUPOS_CAPA,
  codigosDeGrupo,
  esCategoriaZona,
  type GrupoCapaId,
  type VisibilidadCapas,
} from '../constants/capas';
import { ZONA_INFO } from '../constants/zonas';
import type { CategoriaZona, FeatureZona } from '../schemas/geojson.schema';
import type { ZonaCodigo } from '../schemas/inmueble.schema';
import { SelectorMapaBase } from './SelectorMapaBase';

interface ControlCapasProps {
  visibles: VisibilidadCapas;
  onToggleGrupo: (id: GrupoCapaId) => void;
  onToggleCodigo: (codigo: ZonaCodigo) => void;
  disponible: boolean;
  zonas: FeatureZona[];
  mapaBaseId: MapaBaseId;
  onCambiarMapaBase: (id: MapaBaseId) => void;
  capasWms: Record<CapaWmsId, EstadoCapaWms>;
  onToggleCapaWms: (id: CapaWmsId) => void;
  onCambiarOpacidadWms: (id: CapaWmsId, opacidad: number) => void;
}

const CLASE_TITULO_SECCION =
  'px-1 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500';

const CLASE_CHECKBOX =
  'mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1';

function obtenerColorGrupo(id: GrupoCapaId, zonas: FeatureZona[]): string | null {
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
 * Panel de capas accesible (CARD-GEO-10). En pantallas chicas arranca
 * colapsado; en escritorio arranca abierto. Reúne zonificación con desglose
 * por código, mapa base, capas WMS oficiales y créditos.
 */
export const ControlCapas: React.FC<ControlCapasProps> = React.memo(
  ({
    visibles,
    onToggleGrupo,
    onToggleCodigo,
    disponible,
    zonas,
    mapaBaseId,
    onCambiarMapaBase,
    capasWms,
    onToggleCapaWms,
    onCambiarOpacidadWms,
  }) => {
    const [expandido, setExpandido] = useState<boolean>(
      () => typeof window === 'undefined' || window.matchMedia('(min-width: 640px)').matches
    );

    const [desglosesAbiertos, setDesglosesAbiertos] = useState<Record<CategoriaZona, boolean>>({
      industrial: true,
      comercial: true,
      logistica_pesada: true,
      residencial: true,
    });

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

    const alternarDesglose = (categoria: CategoriaZona) =>
      setDesglosesAbiertos((previos) => ({ ...previos, [categoria]: !previos[categoria] }));

    return (
      <div className="absolute top-4 right-4 z-[400] w-64 max-w-[calc(100vw-2rem)] overflow-hidden rounded-lg border border-slate-200 bg-white/95 shadow-sm backdrop-blur-sm">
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
            className="max-h-[70vh] w-full min-w-0 space-y-2 overflow-y-auto overflow-x-hidden border-t border-slate-200 px-2 py-2"
          >
            <legend className="sr-only">Capas y opciones del mapa</legend>

            {disponible ? (
              <>
                <section aria-labelledby="seccion-zonificacion">
                  <h3 id="seccion-zonificacion" className={CLASE_TITULO_SECCION}>
                    Zonificación (Áreas)
                  </h3>

                  {GRUPOS_CAPA.filter((grupo) => grupo.tipoVisual === 'area').map((grupo) => {
                    if (!esCategoriaZona(grupo.id)) {
                      return null;
                    }

                    const categoria = grupo.id;
                    const codigos = codigosDeGrupo(categoria);
                    const codigosActivos = codigos.filter(
                      (codigo) => visibles.codigos[codigo]
                    ).length;
                    const indeterminado =
                      codigosActivos > 0 && codigosActivos < codigos.length;
                    const desgloseAbierto = desglosesAbiertos[categoria];
                    const color = colores[categoria];
                    const idDesglose = `desglose-${categoria}`;

                    return (
                      <div key={categoria} className="space-y-0.5">
                        <div className="flex items-start gap-2 rounded-md px-1 py-1.5 hover:bg-municipal-50/70">
                          <input
                            id={`capa-${categoria}`}
                            type="checkbox"
                            checked={visibles.grupos[categoria]}
                            ref={(elemento) => {
                              if (elemento) {
                                elemento.indeterminate = indeterminado;
                              }
                            }}
                            onChange={() => onToggleGrupo(categoria)}
                            className={CLASE_CHECKBOX}
                          />
                          <span
                            className={`mt-1 h-3 w-3 shrink-0 rounded-sm border ${
                              color ? '' : 'border-slate-400 bg-slate-300'
                            }`}
                            style={
                              color
                                ? { backgroundColor: `${color}66`, borderColor: color }
                                : undefined
                            }
                            aria-hidden="true"
                          />
                          <label
                            htmlFor={`capa-${categoria}`}
                            className="min-w-0 flex-1 cursor-pointer"
                          >
                            <span className="block text-xs font-semibold leading-snug text-slate-900">
                              {grupo.titulo}
                            </span>
                            <span className="block text-[11px] leading-snug text-slate-500">
                              {grupo.detalle}
                            </span>
                          </label>
                          <button
                            type="button"
                            aria-expanded={desgloseAbierto}
                            aria-controls={idDesglose}
                            aria-label={`${desgloseAbierto ? 'Ocultar' : 'Mostrar'} códigos de ${
                              grupo.titulo
                            }`}
                            onClick={() => alternarDesglose(categoria)}
                            className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors duration-200 hover:bg-municipal-50 hover:text-municipal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 motion-reduce:transition-none"
                          >
                            <svg
                              viewBox="0 0 20 20"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              className={`h-3.5 w-3.5 transition-transform duration-200 motion-reduce:transition-none ${
                                desgloseAbierto ? 'rotate-180' : ''
                              }`}
                              aria-hidden="true"
                            >
                              <path
                                d="M5 7.5 10 12.5 15 7.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                        </div>

                        {desgloseAbierto && (
                          <ul
                            id={idDesglose}
                            className="ml-4 space-y-0.5 border-l border-slate-200 pl-3"
                          >
                            {codigos.map((codigo) => (
                              <li key={codigo}>
                                <label
                                  htmlFor={`capa-${codigo}`}
                                  className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 hover:bg-municipal-50/70"
                                >
                                  <input
                                    id={`capa-${codigo}`}
                                    type="checkbox"
                                    checked={visibles.codigos[codigo]}
                                    onChange={() => onToggleCodigo(codigo)}
                                    className="h-3.5 w-3.5 shrink-0 cursor-pointer accent-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1"
                                  />
                                  <span
                                    className="h-2.5 w-2.5 shrink-0 rounded-sm border"
                                    style={{
                                      backgroundColor: `${ZONA_INFO[codigo].color}66`,
                                      borderColor: ZONA_INFO[codigo].color,
                                    }}
                                    aria-hidden="true"
                                  />
                                  <span className="min-w-0">
                                    <span className="block text-[11px] font-semibold leading-snug text-slate-900">
                                      {codigo}
                                    </span>
                                    <span className="block truncate text-[10px] leading-snug text-slate-500">
                                      {ZONA_INFO[codigo].etiqueta}
                                    </span>
                                  </span>
                                </label>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </section>

                <section aria-labelledby="seccion-referencias">
                  <h3 id="seccion-referencias" className={CLASE_TITULO_SECCION}>
                    Referencias territoriales (Límites)
                  </h3>

                  {GRUPOS_CAPA.filter((grupo) => grupo.tipoVisual === 'linea').map((grupo) => {
                    const color = colores[grupo.id];

                    return (
                      <label
                        key={grupo.id}
                        htmlFor={`capa-${grupo.id}`}
                        className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1.5 hover:bg-municipal-50/70"
                      >
                        <input
                          id={`capa-${grupo.id}`}
                          type="checkbox"
                          checked={visibles.grupos[grupo.id]}
                          onChange={() => onToggleGrupo(grupo.id)}
                          className={CLASE_CHECKBOX}
                        />
                        <span
                          className="mt-2 h-0 w-3.5 shrink-0 border-t-2 border-dashed"
                          style={{ borderColor: color ?? '#334155' }}
                          aria-hidden="true"
                        />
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
                </section>
              </>
            ) : (
              <p className="px-1 py-1 text-[11px] leading-snug text-slate-600">
                Las capas de zonificación no están disponibles.
              </p>
            )}

            <section aria-labelledby="seccion-mapa-base" className="space-y-0.5">
              <h3 id="seccion-mapa-base" className={CLASE_TITULO_SECCION}>
                Mapa base
              </h3>
              <SelectorMapaBase seleccionado={mapaBaseId} onCambiar={onCambiarMapaBase} />
            </section>

            <section aria-labelledby="seccion-capas-oficiales" className="space-y-1">
              <h3 id="seccion-capas-oficiales" className={CLASE_TITULO_SECCION}>
                Capas oficiales
              </h3>

              {CAPAS_WMS.map((capa) => {
                const estado = capasWms[capa.id];
                const inputId = `wms-${capa.id}`;
                const opacidadId = `wms-opacidad-${capa.id}`;

                return (
                  <div key={capa.id} className="space-y-1">
                    <label
                      htmlFor={inputId}
                      className="flex cursor-pointer items-start gap-2 rounded-md px-1 py-1.5 hover:bg-municipal-50/70"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={estado.activa}
                        onChange={() => onToggleCapaWms(capa.id)}
                        className={CLASE_CHECKBOX}
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold leading-snug text-slate-900">
                          {capa.titulo}
                        </span>
                        <span className="block text-[11px] leading-snug text-slate-500">
                          {capa.descripcion}
                        </span>
                      </span>
                    </label>

                    {estado.activa && (
                      <div className="ml-6 flex items-center gap-2 pr-1">
                        <input
                          id={opacidadId}
                          type="range"
                          min={OPACIDAD_WMS_MIN}
                          max={OPACIDAD_WMS_MAX}
                          step={5}
                          value={estado.opacidad}
                          onChange={(evento) =>
                            onCambiarOpacidadWms(capa.id, Number(evento.target.value))
                          }
                          aria-label={`Opacidad de ${capa.titulo}`}
                          aria-valuetext={`${estado.opacidad}%`}
                          className="h-1.5 w-full cursor-pointer accent-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1"
                        />
                        <span className="w-9 shrink-0 text-right text-[11px] tabular-nums leading-snug text-slate-600">
                          {estado.opacidad}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}

              <details className="rounded-md border border-slate-200 px-2 py-1">
                <summary className="cursor-pointer text-[11px] font-semibold text-municipal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500">
                  Leyenda de capas oficiales
                </summary>
                <ul className="mt-1 space-y-1">
                  {CAPAS_WMS.map((capa) => (
                    <li key={capa.id}>
                      <p className="text-[11px] font-semibold leading-snug text-slate-900">
                        {capa.titulo}
                      </p>
                      <p className="text-[11px] leading-snug text-slate-600">
                        {capa.descripcion}
                      </p>
                    </li>
                  ))}
                </ul>
                <p className="mt-1 text-[10px] leading-snug text-slate-500">
                  Teselas servidas por el Geoportal municipal.
                </p>
              </details>
            </section>

            <details className="rounded-md border border-slate-200 px-2 py-1">
              <summary className="cursor-pointer text-[11px] font-semibold text-municipal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500">
                Créditos
              </summary>
              <ul className="mt-1 space-y-0.5">
                {CREDITOS_MAPA.map((credito) => (
                  <li key={credito.url}>
                    <a
                      href={credito.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[11px] leading-snug text-municipal-800 underline decoration-slate-300 underline-offset-2 hover:text-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500"
                    >
                      {credito.texto}
                    </a>
                  </li>
                ))}
              </ul>
            </details>

            <p className="border-t border-slate-200 px-1 pt-2 text-[11px] leading-snug text-slate-600">
              Capas de carácter orientativo. Verificar factibilidad y habilitación ante el Municipio.
            </p>
          </fieldset>
        )}
      </div>
    );
  }
);

ControlCapas.displayName = 'ControlCapas';
