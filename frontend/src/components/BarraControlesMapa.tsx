import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { useMap } from 'react-leaflet';

const DURACION_MENSAJE_MS = 4000;

const CLASE_BOTON =
  'flex h-8 w-8 items-center justify-center rounded-md text-slate-700 transition-colors duration-200 hover:bg-municipal-50 hover:text-municipal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-1 motion-reduce:transition-none';

/**
 * Barra compacta inferior derecha (CARD-GEO-10, D5): zoom fraccional,
 * geolocalización y pantalla completa con APIs nativas (sin plugins nuevos).
 */
export const BarraControlesMapa: React.FC = () => {
  const map = useMap();
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [pantallaCompleta, setPantallaCompleta] = useState<boolean>(false);
  const [soportaPantallaCompleta] = useState<boolean>(
    () => typeof document !== 'undefined' && document.fullscreenEnabled
  );
  const contenedorRef = useRef<HTMLDivElement | null>(null);
  const temporizadorRef = useRef<number | null>(null);

  const limpiarTemporizador = useCallback(() => {
    if (temporizadorRef.current !== null) {
      window.clearTimeout(temporizadorRef.current);
      temporizadorRef.current = null;
    }
  }, []);

  const mostrarMensaje = useCallback(
    (texto: string) => {
      limpiarTemporizador();
      setMensaje(texto);
      temporizadorRef.current = window.setTimeout(() => {
        setMensaje(null);
        temporizadorRef.current = null;
      }, DURACION_MENSAJE_MS);
    },
    [limpiarTemporizador]
  );

  const acercar = useCallback(() => {
    map.zoomIn();
  }, [map]);

  const alejar = useCallback(() => {
    map.zoomOut();
  }, [map]);

  const ubicar = useCallback(() => {
    mostrarMensaje('Buscando tu ubicación…');
    map.locate({ setView: true, maxZoom: 16, enableHighAccuracy: true });
  }, [map, mostrarMensaje]);

  const alternarPantallaCompleta = useCallback(() => {
    const ejecutar = async () => {
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        } else {
          await map.getContainer().requestFullscreen();
        }
      } catch {
        mostrarMensaje('El navegador no pudo activar la pantalla completa.');
      }
    };

    void ejecutar();
  }, [map, mostrarMensaje]);

  useEffect(() => {
    const elemento = contenedorRef.current;
    if (!elemento) {
      return;
    }

    // Evita que los clics, el arrastre y la rueda lleguen al mapa.
    L.DomEvent.disableClickPropagation(elemento);
    L.DomEvent.disableScrollPropagation(elemento);
  }, []);

  useEffect(() => {
    const alCambiarPantalla = () => setPantallaCompleta(document.fullscreenElement !== null);
    document.addEventListener('fullscreenchange', alCambiarPantalla);

    return () => {
      document.removeEventListener('fullscreenchange', alCambiarPantalla);
    };
  }, []);

  useEffect(() => {
    const alEncontrar = () => mostrarMensaje('Ubicación encontrada.');
    const alFallar = () =>
      mostrarMensaje('No se pudo obtener tu ubicación. Revisá los permisos del navegador.');

    map.on('locationfound', alEncontrar);
    map.on('locationerror', alFallar);

    return () => {
      map.off('locationfound', alEncontrar);
      map.off('locationerror', alFallar);
      map.stopLocate();
    };
  }, [map, mostrarMensaje]);

  useEffect(() => limpiarTemporizador, [limpiarTemporizador]);

  return (
    <div
      ref={contenedorRef}
      className="absolute bottom-4 right-4 z-[400] flex flex-col items-end gap-2"
    >
      {mensaje && (
        <p
          role="status"
          aria-live="polite"
          className="max-w-[14rem] rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-[11px] leading-snug text-slate-700 shadow-sm backdrop-blur-sm"
        >
          {mensaje}
        </p>
      )}

      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white/95 p-1 shadow-sm backdrop-blur-sm">
        <button
          type="button"
          onClick={acercar}
          aria-label="Acercar el mapa"
          title="Acercar"
          className={CLASE_BOTON}
        >
          <svg
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5" />
            <path d="M12 12l4 4M8 5.5v5M5.5 8h5" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          onClick={alejar}
          aria-label="Alejar el mapa"
          title="Alejar"
          className={CLASE_BOTON}
        >
          <svg
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <circle cx="8" cy="8" r="5" />
            <path d="M12 12l4 4M5.5 8h5" strokeLinecap="round" />
          </svg>
        </button>

        <button
          type="button"
          onClick={ubicar}
          aria-label="Centrar el mapa en mi ubicación"
          title="Mi ubicación"
          className={CLASE_BOTON}
        >
          <svg
            viewBox="0 0 18 18"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            className="h-4 w-4"
            aria-hidden="true"
          >
            <path
              d="M9 16s5.5-4.9 5.5-8.5a5.5 5.5 0 1 0-11 0C3.5 11.1 9 16 9 16Z"
              strokeLinejoin="round"
            />
            <circle cx="9" cy="7.5" r="1.9" />
          </svg>
        </button>

        {soportaPantallaCompleta && (
          <button
            type="button"
            onClick={alternarPantallaCompleta}
            aria-label={pantallaCompleta ? 'Salir de pantalla completa' : 'Ver en pantalla completa'}
            aria-pressed={pantallaCompleta}
            title={pantallaCompleta ? 'Salir de pantalla completa' : 'Pantalla completa'}
            className={CLASE_BOTON}
          >
            <svg
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-4 w-4"
              aria-hidden="true"
            >
              {pantallaCompleta ? (
                <path d="M7 2v5H2M16 11h-5v5M11 2v5h5M7 16v-5H2" strokeLinecap="round" />
              ) : (
                <path d="M2 7V2h5M11 2h5v5M16 11v5h-5M7 16H2v-5" strokeLinecap="round" />
              )}
            </svg>
          </button>
        )}
      </div>
    </div>
  );
};

BarraControlesMapa.displayName = 'BarraControlesMapa';
