import React, { useEffect, useRef, useState } from 'react';
import { OPERACION_LABEL, TIPO_LABEL } from '../constants/inmuebles';
import { ZONA_INFO } from '../constants/zonas';
import type { Inmueble } from '../schemas/inmueble.schema';
import { formatearM2, formatearPrecio } from '../utils/format';
import { obtenerAvisoPrincipal } from '../utils/inmueble';
import { BotonCompartir } from './BotonCompartir';
import { BotonFavorito } from './BotonFavorito';
import { ContactoAviso } from './ContactoAviso';
import { DatosCatastralesBox } from './DatosCatastralesBox';
import { GaleriaFotos } from './GaleriaFotos';
import { ZonaBadge } from './ZonaBadge';

interface InmuebleDrawerProps {
  inmueble: Inmueble;
  esFavorito: boolean;
  onAlternarFavorito: (id: string) => void;
  onCerrar: () => void;
}

const SELECTOR_FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const MEDIA_MOVIL = '(max-width: 767px)';

const ESTADO_AVISO_LABEL: Record<'activo' | 'baja' | 'pausado', string> = {
  activo: 'activo',
  baja: 'dado de baja',
  pausado: 'pausado',
};

/** Móvil (< md): la ficha es un diálogo modal con backdrop y scroll lock. En escritorio es un panel no modal. */
function useEsMovil(): boolean {
  const [esMovil, setEsMovil] = useState<boolean>(() => window.matchMedia(MEDIA_MOVIL).matches);

  useEffect(() => {
    const mq = window.matchMedia(MEDIA_MOVIL);
    const cambiar = (evento: MediaQueryListEvent) => setEsMovil(evento.matches);
    mq.addEventListener('change', cambiar);
    return () => mq.removeEventListener('change', cambiar);
  }, []);

  return esMovil;
}

/**
 * Ficha detallada del inmueble.
 * - Escritorio (md+): panel lateral derecho sobre el mapa.
 * - Móvil: hoja inferior con scroll propio.
 * Diálogo accesible: Escape cierra, Tab no sale del panel mientras está abierto, y al cerrar
 * el foco vuelve al elemento que lo tenía antes de abrirse (tarjeta o pin).
 * No se remonta al cambiar de inmueble (la galería se reinicia con su propia key).
 */
export const InmuebleDrawer: React.FC<InmuebleDrawerProps> = ({ inmueble, esFavorito, onAlternarFavorito, onCerrar }) => {
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const botonCerrarRef = useRef<HTMLButtonElement>(null);
  // Elemento al que devolver el foco al cerrar: la tarjeta o pin que abrió la ficha (o el último que cambió el inmueble).
  const origenFocoRef = useRef<HTMLElement | null>(null);
  const idActualRef = useRef<string>(inmueble.id);
  const esMovil = useEsMovil();
  const esMovilRef = useRef<boolean>(esMovil);
  esMovilRef.current = esMovil;

  // Scroll lock de fondo mientras la ficha es modal (móvil).
  useEffect(() => {
    if (!esMovil) return;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflowPrevio;
    };
  }, [esMovil]);

  useEffect(() => {
    if (idActualRef.current === inmueble.id) return;
    // Cambio de inmueble sin cerrar: el foco ya está en la tarjeta/pin nuevo, lo tomamos como origen.
    idActualRef.current = inmueble.id;
    origenFocoRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, [inmueble.id]);

  useEffect(() => {
    origenFocoRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    botonCerrarRef.current?.focus();

    const manejarTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        onCerrar();
        return;
      }

      // Trampa de Tab solo en móvil (diálogo modal); en escritorio el usuario puede seguir usando mapa y listado.
      if (evento.key !== 'Tab' || !panelRef.current || !esMovilRef.current) return;

      const focusables = Array.from(panelRef.current.querySelectorAll<HTMLElement>(SELECTOR_FOCUSABLE));
      if (focusables.length === 0) return;

      const primero = focusables[0];
      const ultimo = focusables[focusables.length - 1];
      const activo = document.activeElement;

      const estaEnPanel = panelRef.current.contains(activo instanceof HTMLElement ? activo : null);

      if (evento.shiftKey && (activo === primero || !estaEnPanel)) {
        evento.preventDefault();
        ultimo.focus();
      } else if (!evento.shiftKey && (activo === ultimo || !estaEnPanel)) {
        evento.preventDefault();
        primero.focus();
      }
    };

    document.addEventListener('keydown', manejarTeclado);

    return () => {
      document.removeEventListener('keydown', manejarTeclado);
      if (origenFocoRef.current?.isConnected) {
        origenFocoRef.current.focus();
      } else {
        document.querySelector<HTMLElement>('[aria-label="Listado de inmuebles"]')?.focus();
      }
    };
  }, [onCerrar]);

  const aviso = obtenerAvisoPrincipal(inmueble);
  const avisosActivos = inmueble.avisos.filter((a) => a.estado === 'activo');
  const sinAvisosActivos = avisosActivos.length === 0;
  const avisosMostrados = sinAvisosActivos ? [aviso] : avisosActivos;

  return (
    <>
      <div
        ref={backdropRef}
        onClick={onCerrar}
        className="fixed inset-0 z-[999] bg-slate-900/50 backdrop-blur-sm md:hidden"
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal={esMovil}
        aria-labelledby="ficha-titulo"
        className="fixed inset-x-0 bottom-0 z-[1000] flex max-h-[85dvh] flex-col overflow-hidden rounded-t-xl border-t border-slate-200 bg-white shadow-2xl md:absolute md:inset-x-auto md:bottom-0 md:right-0 md:top-0 md:max-h-none md:w-[400px] md:rounded-none md:border-l md:border-t-0"
      >
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 p-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-600">
            {TIPO_LABEL[inmueble.tipo]} · {OPERACION_LABEL[aviso.operacion]}
          </p>
          <h2 id="ficha-titulo" className="text-lg font-bold leading-snug text-slate-900">
            {inmueble.direccion}
          </h2>
          <p className="text-sm text-slate-600">{inmueble.localidad}</p>
        </div>
        <div className="flex shrink-0 items-center">
          <BotonCompartir inmueble={inmueble} />
          <BotonFavorito
            direccion={inmueble.direccion}
            activo={esFavorito}
            onAlternar={() => onAlternarFavorito(inmueble.id)}
          />
          <button
            ref={botonCerrarRef}
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar ficha"
            className="flex min-h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto overscroll-contain">
        <GaleriaFotos key={inmueble.id} fotos={aviso.fotos} tipo={inmueble.tipo} descripcion={inmueble.direccion} />

        <div className="space-y-6 p-4">
          <section aria-labelledby="ficha-precio">
            <h3 id="ficha-precio" className="sr-only">
              Precio
            </h3>
            <p className="text-2xl font-bold text-slate-900">{formatearPrecio(aviso.precio, aviso.moneda)}</p>
          </section>

          <section aria-labelledby="ficha-superficie" className="space-y-2 border-t border-slate-200 pt-5">
            <h3 id="ficha-superficie" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Superficie
            </h3>
            {inmueble.superficieCubiertaM2 === null && inmueble.superficieTotalM2 === null ? (
              <p className="text-sm text-slate-700">Superficie sin informar</p>
            ) : (
              <dl className="grid grid-cols-2 gap-2 text-sm">
                {inmueble.superficieCubiertaM2 !== null && (
                  <div className="rounded-md bg-slate-50 p-2">
                    <dt className="text-xs text-slate-600">Cubierta</dt>
                    <dd className="font-semibold text-slate-900">{formatearM2(inmueble.superficieCubiertaM2)}</dd>
                  </div>
                )}
                {inmueble.superficieTotalM2 !== null && (
                  <div className="rounded-md bg-slate-50 p-2">
                    <dt className="text-xs text-slate-600">Total</dt>
                    <dd className="font-semibold text-slate-900">{formatearM2(inmueble.superficieTotalM2)}</dd>
                  </div>
                )}
              </dl>
            )}
          </section>

          <section aria-labelledby="ficha-zona" className="space-y-2 border-t border-slate-200 pt-5">
            <h3 id="ficha-zona" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Zonificación municipal
            </h3>
            <ZonaBadge zona={inmueble.zonaCodigo} />
            <p className="text-sm text-slate-700">
              {inmueble.zonaCodigo
                ? ZONA_INFO[inmueble.zonaCodigo].descripcion
                : 'Sin zona asignada para esta ubicación.'}
            </p>
          </section>

          <section aria-labelledby="ficha-catastro" className="border-t border-slate-200 pt-5">
            <DatosCatastralesBox
              lat={inmueble.lat}
              lng={inmueble.lng}
              zonaInmueble={inmueble.zonaCodigo}
              headingId="ficha-catastro"
            />
          </section>

          <section aria-labelledby="ficha-avisos" className="space-y-2 border-t border-slate-200 pt-5">
            <h3 id="ficha-avisos" className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              {sinAvisosActivos ? 'Avisos' : `Avisos activos (${avisosActivos.length})`}
            </h3>
            {sinAvisosActivos && (
              <p className="text-sm text-slate-700">
                No hay avisos activos para este inmueble. El último aviso está {ESTADO_AVISO_LABEL[aviso.estado]}.
              </p>
            )}
            <ul className="space-y-2">
              {avisosMostrados.map((a) => (
                <li key={a.id}>
                  <ContactoAviso aviso={a} esPrincipal={a.id === aviso.id} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      </div>
    </>
  );
};
