import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { HealthResponse } from '../services/health.service';
import type { ScrapersStatusResponse, ScraperFuenteStatus, SemaforoSalud } from '../schemas/scrapers.schema';

interface ScraperHealthBadgeProps {
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  statusData: ScrapersStatusResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

interface PopoverStyle {
  top: number;
  right?: number;
  left?: number;
}

const NAVBAR_CLEARANCE_PX = 68;
const DESKTOP_BREAKPOINT_PX = 768;

const COLOR_CONFIG: Record<
  SemaforoSalud,
  {
    bgBadge: string;
    textBadge: string;
    borderBadge: string;
    dotColor: string;
  }
> = {
  VERDE: {
    bgBadge: 'bg-emerald-950/70',
    textBadge: 'text-emerald-300',
    borderBadge: 'border-emerald-800',
    dotColor: 'bg-emerald-400',
  },
  AMARILLO: {
    bgBadge: 'bg-amber-950/70',
    textBadge: 'text-amber-300',
    borderBadge: 'border-amber-800',
    dotColor: 'bg-amber-400',
  },
  ROJO: {
    bgBadge: 'bg-rose-950/70',
    textBadge: 'text-rose-300',
    borderBadge: 'border-rose-800',
    dotColor: 'bg-rose-400',
  },
};

function formatFechaRelativa(isoString: string | null): string {
  if (!isoString) return 'Sin corridas';
  const fecha = new Date(isoString);
  return fecha.toLocaleDateString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Indicador unificado de salud del sistema (Backend/DB + Fuentes Inmobiliarias).
 * En móvil muestra una píldora clara con la etiqueta "Estado" dentro de un target táctil de 44px;
 * en escritorio exhibe el resumen textual. Al abrirse despliega el detalle completo y el botón Actualizar.
 */
export const ScraperHealthBadge: React.FC<ScraperHealthBadgeProps> = ({
  health,
  healthLoading,
  healthError,
  statusData,
  loading,
  error,
  onRefresh,
}) => {
  const [open, setOpen] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<PopoverStyle | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const actualizarPosicion = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const viewportWidth = window.innerWidth;
    if (viewportWidth < DESKTOP_BREAKPOINT_PX) {
      setPopoverStyle({ top: NAVBAR_CLEARANCE_PX, left: 12, right: 12 });
      return;
    }

    const rect = trigger.getBoundingClientRect();
    setPopoverStyle({
      top: Math.max(Math.round(rect.bottom + 4), NAVBAR_CLEARANCE_PX),
      right: Math.max(12, Math.round(viewportWidth - rect.right)),
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPopoverStyle(null);
      return;
    }

    actualizarPosicion();
    window.addEventListener('resize', actualizarPosicion);
    return () => window.removeEventListener('resize', actualizarPosicion);
  }, [open, actualizarPosicion]);

  // Cerrar al clickear afuera o presionar Escape (sin cerrar drawers subyacentes)
  useEffect(() => {
    if (!open) return;

    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const dentroDelTrigger = containerRef.current?.contains(target) ?? false;
      const dentroDelPopover = popoverRef.current?.contains(target) ?? false;
      if (!dentroDelTrigger && !dentroDelPopover) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  const verificando = loading || healthLoading;
  const backendConectado =
    !healthLoading && !healthError && health?.status === 'ok' && health.db === 'connected';
  const backendCaido = !healthLoading && !backendConectado;
  const estadoScrapers: SemaforoSalud = statusData?.estadoGlobal ?? 'AMARILLO';

  // Prioridad global: Verificando (ámbar) -> Servidor caído o Scrapers ROJO -> Scrapers AMARILLO -> Todo VERDE
  const estadoGlobal: SemaforoSalud = verificando
    ? 'AMARILLO'
    : backendCaido || estadoScrapers === 'ROJO'
    ? 'ROJO'
    : estadoScrapers === 'AMARILLO'
    ? 'AMARILLO'
    : 'VERDE';

  const etiquetaDesktop = verificando
    ? 'Verificando estado...'
    : backendCaido
    ? 'Servidor desconectado'
    : estadoScrapers === 'ROJO'
    ? 'Alerta: Scrapers detenidos'
    : estadoScrapers === 'AMARILLO'
    ? 'Atención: Datos > 24h'
    : 'Sistema al día';

  const config = COLOR_CONFIG[estadoGlobal];

  return (
    <div className="relative" ref={containerRef}>
      {/* Target táctil completo de 44px que envuelve una píldora estilizada proporcionada */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="group inline-flex min-h-11 items-center cursor-pointer focus-visible:outline-none"
        title={`Estado del sistema: ${etiquetaDesktop}`}
        aria-label={`Estado del sistema: ${etiquetaDesktop}`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 md:px-3 py-1.5 rounded-full text-xs font-medium border shadow-sm transition-all motion-reduce:transition-none group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-municipal-800 group-focus-visible:ring-marca-amarillo ${
            config.bgBadge
          } ${config.textBadge} ${config.borderBadge}`}
        >
          <span
            className={`w-2 h-2 shrink-0 rounded-full ${config.dotColor} ${
              verificando ? 'motion-safe:animate-pulse' : estadoGlobal === 'ROJO' ? 'motion-safe:animate-ping' : ''
            }`}
            aria-hidden="true"
          />
          <span className="md:hidden">Estado</span>
          <span className="hidden md:inline">{etiquetaDesktop}</span>
          <svg
            className={`w-3.5 h-3.5 shrink-0 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </span>
      </button>

      {/* Popover unificado portaled en <body> por encima de InmuebleDrawer y bajo la línea naranja del Navbar */}
      {open &&
        popoverStyle &&
        createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Estado del sistema y fuentes inmobiliarias"
            style={{
              top: popoverStyle.top,
              right: popoverStyle.right,
              left: popoverStyle.left,
            }}
            className="fixed z-[1050] max-h-[calc(100dvh-84px)] overflow-y-auto md:w-80 bg-white rounded-lg shadow-xl border border-slate-200 text-slate-800 p-4 font-sans"
          >
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-slate-100">
              <h3 className="font-bold text-xs uppercase tracking-wider text-slate-800">
                Estado del Sistema
              </h3>
              <button
                type="button"
                onClick={onRefresh}
                disabled={verificando}
                className="inline-flex min-h-11 items-center gap-1 rounded-md px-2.5 text-xs font-medium text-municipal-600 hover:bg-municipal-50 hover:text-municipal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg
                  className={`w-3.5 h-3.5 ${verificando ? 'motion-safe:animate-spin' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                Actualizar
              </button>
            </div>

            {/* Sección 1: Servidor y Base de Datos */}
            <div className="mb-3">
              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Servidor y Base de Datos
              </h4>
              <div className="p-2.5 rounded-md bg-slate-50 border border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-xs text-slate-900">API &amp; PostgreSQL</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                      healthLoading
                        ? 'bg-amber-100 text-amber-900'
                        : backendConectado
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {healthLoading ? 'Verificando' : backendConectado ? 'Conectados' : 'Desconectados'}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-600">
                  {healthLoading ? (
                    <span>Consultando estado del servidor…</span>
                  ) : backendConectado && health ? (
                    <div className="flex justify-between">
                      <span>Último chequeo:</span>
                      <span className="font-medium text-slate-800">
                        {new Date(health.timestamp).toLocaleTimeString('es-AR')}
                      </span>
                    </div>
                  ) : (
                    <p className="text-rose-800">{healthError ?? 'No se pudo conectar con la API.'}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Sección 2: Fuentes Inmobiliarias */}
            <div>
              <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Fuentes Inmobiliarias
              </h4>

              {error && (
                <div className="p-2 mb-2 bg-rose-50 border border-rose-200 rounded text-rose-800 text-xs">
                  No se pudo obtener el estado: {error}
                </div>
              )}

              {statusData?.fuentes && statusData.fuentes.length > 0 ? (
                <ul className="space-y-2.5">
                  {statusData.fuentes.map((f: ScraperFuenteStatus) => {
                    return (
                      <li
                        key={f.fuente}
                        className="p-2.5 rounded-md bg-slate-50 border border-slate-100 hover:border-slate-200 transition-colors motion-reduce:transition-none"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-xs text-slate-900">{f.nombreDisplay}</span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider ${
                              f.estadoSalud === 'VERDE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : f.estadoSalud === 'AMARILLO'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {f.estadoSalud === 'VERDE'
                              ? 'Operativo'
                              : f.estadoSalud === 'AMARILLO'
                              ? 'Atención'
                              : 'Alerta'}
                          </span>
                        </div>

                        <div className="mt-1.5 text-[11px] text-slate-600 space-y-0.5">
                          <div className="flex justify-between">
                            <span>Última ingesta:</span>
                            <span className="font-medium text-slate-800">
                              {formatFechaRelativa(f.ultimaCorridaAt)}
                            </span>
                          </div>

                          {f.horasDesdeUltimaCorrida !== null && (
                            <div className="flex justify-between text-slate-500">
                              <span>Antigüedad:</span>
                              <span>hace {Math.round(f.horasDesdeUltimaCorrida)} hs</span>
                            </div>
                          )}

                          {f.metricasUltimaCorrida && (
                            <div className="flex justify-between text-slate-500 pt-1 border-t border-slate-200/60 mt-1">
                              <span>Avisos procesados:</span>
                              <span className="font-medium text-slate-700">
                                {f.metricasUltimaCorrida.totalLeidos} ({f.metricasUltimaCorrida.nuevos} nuevos,{' '}
                                {f.metricasUltimaCorrida.actualizados} act)
                              </span>
                            </div>
                          )}

                          {f.detalleAlerta && (
                            <p className="mt-1 text-[10px] text-amber-800 bg-amber-50/80 p-1 rounded font-medium">
                              ⚠️ {f.detalleAlerta}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-xs text-slate-500 italic py-2 text-center">
                  No hay fuentes de scraping registradas todavía.
                </p>
              )}
            </div>

            <div className="mt-3 pt-2 border-t border-slate-100 text-[10px] text-slate-500 flex justify-between">
              <span>SLA: 24h fresco / 48h crítico</span>
              <span className="font-semibold text-slate-600">Anti Silent-Fail</span>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
