import { useEffect } from 'react';
import type { FiltrosInmuebles } from '../schemas/filtros.schema';
import { escribirEstadoURL } from '../utils/filtros-url';

/**
 * Refleja en la URL los filtros y el inmueble seleccionado (CARD-MAP-13).
 * Usa `replaceState` para no llenar el historial con cada cambio del panel.
 * La lectura inicial se hace en App con `leerEstadoURL(window.location.search)`.
 */
export function useFiltrosUrl(filtros: FiltrosInmuebles, inmuebleId: string | null): void {
  useEffect(() => {
    const url = `${window.location.pathname}${escribirEstadoURL(filtros, inmuebleId)}${window.location.hash}`;
    const actual = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (url !== actual) {
      window.history.replaceState(window.history.state, '', url);
    }
  }, [filtros, inmuebleId]);
}
