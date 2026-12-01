import { useEffect, useRef } from 'react';
import type { FiltrosInmuebles } from '../schemas/filtros.schema';
import { escribirEstadoURL } from '../utils/filtros-url';

/**
 * Refleja en la URL los filtros y el inmueble seleccionado (CARD-MAP-13).
 * Usa `replaceState` y un temporizador de debounce (espera a que el usuario termine de tipear)
 * para no saturar el historial ni la History API del navegador con cada pulsación de tecla.
 *
 * @param delayMs Tiempo de espera en milisegundos tras la última modificación continua (por defecto 300ms).
 *                 Para cambios discretos como abrir o cerrar una ficha de inmueble, sincroniza de inmediato.
 */
export function useFiltrosUrl(
  filtros: FiltrosInmuebles,
  inmuebleId: string | null,
  delayMs = 300,
): void {
  const inmueblePrevioRef = useRef<string | null>(inmuebleId);

  useEffect(() => {
    // Si cambió el inmueble seleccionado (acción discreta de clic), sincronizamos sin esperar debounce.
    const esCambioInmueble = inmueblePrevioRef.current !== inmuebleId;
    inmueblePrevioRef.current = inmuebleId;

    const actualizarUrl = () => {
      const url = `${window.location.pathname}${escribirEstadoURL(filtros, inmuebleId)}${window.location.hash}`;
      const actual = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      if (url !== actual) {
        window.history.replaceState(window.history.state, '', url);
      }
    };

    if (esCambioInmueble) {
      actualizarUrl();
      return;
    }

    // Para cambios de filtros continuos (escritura en inputs de precio o superficie),
    // se espera a que el usuario termine de tipear para no bloquear el hilo ni gatillar límites de WebKit/Blink.
    const timer = setTimeout(actualizarUrl, delayMs);
    return () => {
      clearTimeout(timer);
    };
  }, [filtros, inmuebleId, delayMs]);
}
