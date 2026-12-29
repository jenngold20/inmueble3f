import React, { useCallback, useRef, useState } from 'react';
import type { ErroresRangoFiltros, FiltrosInmuebles } from '../schemas/filtros.schema';
import type { Inmueble } from '../schemas/inmueble.schema';
import type { Favoritos } from '../schemas/favoritos.schema';
import { ConfirmDialog } from './ConfirmDialog';
import { FiltersPanel } from './FiltersPanel';
import { InmuebleCard, InmuebleCardSkeleton } from './InmuebleCard';

interface SidebarProps {
  /** Inmuebles de la vista activa: filtrados o la cartera completa. */
  inmuebles: Inmueble[];
  favoritos: Favoritos;
  cantidadCartera: number;
  vistaCartera: boolean;
  onCambiarVista: (verCartera: boolean) => void;
  onAlternarFavorito: (id: string) => void;
  onVaciarCartera: () => void;
  totalInmuebles: number;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  seleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  filtros: FiltrosInmuebles;
  resetVersion: number;
  localidadesDisponibles: string[];
  cantidadFiltrosActivos: number;
  hayFiltrosActivos: boolean;
  erroresRango: ErroresRangoFiltros;
  onActualizarFiltros: (parcial: Partial<FiltrosInmuebles>) => void;
  onLimpiarFiltros: () => void;
  abierto?: boolean;
  onCerrar?: () => void;
}

const CANTIDAD_SKELETONS = 4;
const SKELETON_IDS = Array.from({ length: CANTIDAD_SKELETONS }, (_, i) => `skeleton-${i}`);

const BOTON_REINTENTAR =
  'mt-3 min-h-11 cursor-pointer rounded-md bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2';

const BOTON_RESTABLECER =
  'mt-3 min-h-11 cursor-pointer rounded-md bg-municipal-600 px-4 text-sm font-semibold text-white hover:bg-municipal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-2';

const BOTON_VISTA =
  'min-h-11 flex-1 cursor-pointer rounded-md px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1 motion-reduce:transition-none';

const claseBotonVista = (activa: boolean): string =>
  `${BOTON_VISTA} ${activa ? 'bg-municipal-600 text-white' : 'text-slate-700 hover:bg-municipal-50'}`;

export const Sidebar: React.FC<SidebarProps> = ({
  inmuebles,
  favoritos,
  cantidadCartera,
  vistaCartera,
  onCambiarVista,
  onAlternarFavorito,
  onVaciarCartera,
  totalInmuebles,
  loading,
  error,
  onRetry,
  seleccionadoId,
  onSeleccionar,
  filtros,
  resetVersion,
  localidadesDisponibles,
  cantidadFiltrosActivos,
  hayFiltrosActivos,
  erroresRango,
  onActualizarFiltros,
  onLimpiarFiltros,
  abierto = true,
  onCerrar,
}) => {
  const listaRef = useRef<HTMLDivElement>(null);
  const [confirmandoVaciado, setConfirmandoVaciado] = useState(false);

  const alternarFavorito = useCallback(
    (id: string) => {
      onAlternarFavorito(id);
      // En la cartera la tarjeta desaparece al quitarla: el foco pasa al listado para no perderse.
      if (vistaCartera) listaRef.current?.focus();
    },
    [onAlternarFavorito, vistaCartera],
  );

  const seleccionarInmueble = useCallback(
    (id: string) => {
      onSeleccionar(id);
      onCerrar?.();
    },
    [onSeleccionar, onCerrar],
  );

  const vaciarCartera = useCallback(() => {
    onVaciarCartera();
    setConfirmandoVaciado(false);
    // Espera al desmontaje del ConfirmDialog para ubicar el foco sin colisión.
    requestAnimationFrame(() => listaRef.current?.focus());
  }, [onVaciarCartera]);

  const hayResultados = !loading && !error && inmuebles.length > 0;
  const carteraVacia = vistaCartera && !loading && !error && inmuebles.length === 0;
  const sinResultados = !vistaCartera && !loading && !error && inmuebles.length === 0;
  const hayErrorRango = erroresRango.superficie !== null || erroresRango.precio !== null;
  const sinResultadosPorFiltros = sinResultados && hayFiltrosActivos && totalInmuebles > 0;

  const textoContador = loading
    ? 'Cargando…'
    : error
      ? ''
      : hayFiltrosActivos && !vistaCartera
        ? `Mostrando ${inmuebles.length} de ${totalInmuebles}`
        : `${inmuebles.length} ${inmuebles.length === 1 ? 'inmueble' : 'inmuebles'}`;

  return (
    <aside className={`fixed left-0 top-16 bottom-0 z-[460] w-80 flex flex-shrink-0 flex-col border-r border-slate-200 bg-white shadow-lg transition-transform duration-200 motion-reduce:transition-none md:static md:top-auto md:bottom-auto md:z-10 md:w-96 md:shadow-sm ${
      !abierto ? '-translate-x-full md:translate-x-0' : ''
    }`}>
      <details className="group shrink-0 border-b border-slate-200 bg-slate-50">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between px-4 py-2 font-display text-sm font-black uppercase tracking-wider text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-municipal-500 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <svg
              className="h-4 w-4 text-municipal-600"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              />
            </svg>
            <span>Filtros de Radicación</span>
            {hayFiltrosActivos && (
              <span className="rounded-full bg-municipal-500 px-2 py-0.5 font-sans text-xs font-semibold normal-case tracking-normal text-white">
                {cantidadFiltrosActivos}
              </span>
            )}
          </span>
          <svg
            className="h-4 w-4 text-slate-500 motion-safe:transition-transform group-open:rotate-180"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </summary>
        <div className="max-h-[45vh] overflow-y-auto bg-white md:max-h-[50vh]">
          {vistaCartera && (
            <div className="flex items-center justify-between gap-2 border-b border-municipal-200 bg-municipal-50 px-3.5 py-2 text-xs text-municipal-800">
              <span>Los filtros solo aplican en la vista «Todos».</span>
              <button
                type="button"
                onClick={() => onCambiarVista(false)}
                className="shrink-0 cursor-pointer rounded px-2 py-1 font-semibold underline hover:bg-municipal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500"
              >
                Ver todos
              </button>
            </div>
          )}
          <FiltersPanel
            filtros={filtros}
            resetVersion={resetVersion}
            localidadesDisponibles={localidadesDisponibles}
            erroresRango={erroresRango}
            hayFiltrosActivos={hayFiltrosActivos}
            onActualizarFiltros={onActualizarFiltros}
            onLimpiarFiltros={onLimpiarFiltros}
          />
        </div>
      </details>

      {/* Listado de inmuebles */}
      <section aria-labelledby="listado-titulo" className="flex min-h-0 flex-1 flex-col">
        <div className="border-b border-slate-200 bg-white px-4 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 id="listado-titulo" className="text-sm font-bold uppercase tracking-wider text-slate-800">
              {vistaCartera ? 'Mi Cartera' : 'Inmuebles disponibles'}
            </h2>
            <p className="text-xs font-medium text-slate-600" aria-live="polite">
              {textoContador}
            </p>
          </div>
          <div role="group" aria-label="Vista del listado" className="mt-2 flex gap-1 rounded-lg border border-slate-200 p-1">
            <button
              type="button"
              aria-pressed={!vistaCartera}
              onClick={() => onCambiarVista(false)}
              className={claseBotonVista(!vistaCartera)}
            >
              Todos
            </button>
            <button
              type="button"
              aria-pressed={vistaCartera}
              onClick={() => onCambiarVista(true)}
              className={claseBotonVista(vistaCartera)}
            >
              Mi Cartera ({cantidadCartera})
            </button>
          </div>
          {vistaCartera && (cantidadCartera > 0 || hayFiltrosActivos) && (
            <div className="mt-1 flex items-center justify-between gap-2">
              <p className="text-xs text-slate-600">
                {hayFiltrosActivos ? 'Los filtros no se aplican a la cartera.' : ''}
              </p>
              {cantidadCartera > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmandoVaciado(true)}
                  className="min-h-11 shrink-0 cursor-pointer rounded-md px-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-700"
                >
                  Vaciar selección
                </button>
              )}
            </div>
          )}
        </div>

        <div
          ref={listaRef}
          className="flex-1 overflow-y-auto overscroll-contain bg-slate-50 p-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-municipal-500"
          tabIndex={0}
          aria-label="Listado de inmuebles"
          aria-busy={loading}
        >
          {loading && (
            <div role="status">
              <span className="sr-only">Cargando inmuebles…</span>
              <div className="space-y-3">
                {SKELETON_IDS.map((id) => (
                  <InmuebleCardSkeleton key={id} />
                ))}
              </div>
            </div>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-rose-900">
              <p className="text-sm font-semibold">No se pudo cargar el listado</p>
              <p className="mt-1 text-xs">{error}</p>
              <button type="button" onClick={onRetry} className={BOTON_REINTENTAR}>
                Reintentar
              </button>
            </div>
          )}

          {sinResultadosPorFiltros && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-slate-700">
              <p className="text-sm font-semibold">
                {hayErrorRango
                  ? 'Rango de filtros inválido'
                  : 'No se encontraron inmuebles con estos criterios'}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {hayErrorRango
                  ? 'Corregí los valores mínimos y máximos en el panel de filtros para ver resultados.'
                  : 'Probá ajustar o restablecer los filtros aplicados.'}
              </p>
              <button type="button" onClick={onLimpiarFiltros} className={BOTON_RESTABLECER}>
                Restablecer filtros
              </button>
            </div>
          )}

          {sinResultados && !sinResultadosPorFiltros && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-slate-700">
              <p className="text-sm font-semibold">No se encontraron inmuebles disponibles</p>
              <p className="mt-1 text-xs text-slate-600">Probá volver a cargar el listado.</p>
              <button type="button" onClick={onRetry} className={BOTON_REINTENTAR}>
                Volver a cargar
              </button>
            </div>
          )}

          {carteraVacia && (
            <div className="rounded-lg border border-dashed border-slate-300 bg-white p-4 text-center text-slate-700">
              <p className="text-sm font-semibold">Todavía no guardaste inmuebles</p>
              <p className="mt-1 text-xs text-slate-600">
                Tocá la estrella de un inmueble para sumarlo a Mi Cartera.
              </p>
              <button type="button" onClick={() => onCambiarVista(false)} className={BOTON_RESTABLECER}>
                Ver todos los inmuebles
              </button>
            </div>
          )}

          {hayResultados && (
            <ul className="space-y-3">
              {inmuebles.map((inmueble) => (
                <li key={inmueble.id}>
                  <InmuebleCard
                    inmueble={inmueble}
                    seleccionado={inmueble.id === seleccionadoId}
                    esFavorito={favoritos.includes(inmueble.id)}
                    onAlternarFavorito={alternarFavorito}
                    onSeleccionar={seleccionarInmueble}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {confirmandoVaciado && (
        <ConfirmDialog
          titulo="¿Vaciar Mi Cartera?"
          mensaje={`Se ${cantidadCartera === 1 ? 'quitará 1 inmueble' : `quitarán ${cantidadCartera} inmuebles`} de tu selección. Esta acción no se puede deshacer.`}
          textoConfirmar="Vaciar selección"
          onConfirmar={vaciarCartera}
          onCancelar={() => setConfirmandoVaciado(false)}
        />
      )}
    </aside>
  );
};
