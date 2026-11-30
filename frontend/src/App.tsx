import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { MapView } from './components/MapView';
import { Footer } from './components/Footer';
import { InmuebleDrawer } from './components/InmuebleDrawer';
import { fetchHealthCheck, HealthResponse } from './services/health.service';
import { useInmuebles } from './hooks/useInmuebles';
import { useInmueblesFiltrados } from './hooks/useInmueblesFiltrados';
import { FILTROS_INICIALES, type FiltrosInmuebles } from './schemas/filtros.schema';
import { useFiltrosUrl } from './hooks/useFiltrosUrl';
import { leerEstadoURL } from './utils/filtros-url';

export const App: React.FC = () => {
  const { inmuebles, loading: cargandoInmuebles, error: errorInmuebles, reintentar } = useInmuebles();
  const [sidebarAbierto, setSidebarAbierto] = useState(false);
  // Estado inicial leído una sola vez desde la URL (CARD-MAP-13).
  const [estadoInicial] = useState(() => leerEstadoURL(window.location.search));
  const [filtros, setFiltros] = useState<FiltrosInmuebles>(() => estadoInicial.filtros);
  const [resetVersion, setResetVersion] = useState<number>(0);
  const {
    inmueblesFiltrados,
    localidadesDisponibles,
    cantidadFiltrosActivos,
    hayFiltrosActivos,
    erroresRango,
  } = useInmueblesFiltrados(inmuebles, filtros);

  const actualizarFiltros = useCallback((parcial: Partial<FiltrosInmuebles>) => {
    setFiltros((prev) => ({ ...prev, ...parcial }));
  }, []);

  const limpiarFiltros = useCallback(() => {
    setFiltros(FILTROS_INICIALES);
    setResetVersion((v) => v + 1);
  }, []);

  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(() => estadoInicial.inmuebleId);
  const seleccionado = useMemo(
    () => inmueblesFiltrados.find((inmueble) => inmueble.id === seleccionadoId) ?? null,
    [inmueblesFiltrados, seleccionadoId],
  );

  // Si un filtro oculta el inmueble abierto (o el id de la URL no existe), limpiamos la selección
  // para no reabrirlo luego al limpiar filtros. Se protege ante errores transitorios de red para no perder el ID.
  useEffect(() => {
    if (!cargandoInmuebles && !errorInmuebles && seleccionadoId !== null && seleccionado === null) {
      setSeleccionadoId(null);
    }
  }, [cargandoInmuebles, errorInmuebles, seleccionadoId, seleccionado]);

  // Soporte de navegación histórica del navegador (atrás / adelante) mediante popstate (CARD-MAP-13)
  useEffect(() => {
    const sincronizarDesdeHistorial = () => {
      const estado = leerEstadoURL(window.location.search);
      setFiltros(estado.filtros);
      setSeleccionadoId(estado.inmuebleId);
    };

    window.addEventListener('popstate', sincronizarDesdeHistorial);
    return () => {
      window.removeEventListener('popstate', sincronizarDesdeHistorial);
    };
  }, []);

  useFiltrosUrl(filtros, seleccionadoId);

  const seleccionar = useCallback((id: string) => setSeleccionadoId(id), []);
  const cerrarFicha = useCallback(() => setSeleccionadoId(null), []);

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const checkStatus = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthCheck();
      setHealth(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido de conexión';
      setError(msg);
      setHealth(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();

    const initialFetch = async () => {
      setLoading(true);
      try {
        const data = await fetchHealthCheck(controller.signal);
        setHealth(data);
      } catch (err) {
        if (!controller.signal.aborted) {
          const msg = err instanceof Error ? err.message : 'Error al conectar con la API';
          setError(msg);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    initialFetch();

    return () => {
      controller.abort();
    };
  }, []);

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden font-sans">
      <Navbar
        health={health}
        loading={loading}
        error={error}
        onRefresh={checkStatus}
        sidebarAbierto={sidebarAbierto}
        onToggleSidebar={() => setSidebarAbierto(!sidebarAbierto)}
      />
      <main className="flex flex-1 overflow-hidden relative">
        {sidebarAbierto && (
          <div
            className="fixed inset-0 z-[5] bg-black/40 md:hidden"
            onClick={() => setSidebarAbierto(false)}
            aria-hidden="true"
          />
        )}
        <Sidebar
          inmuebles={inmueblesFiltrados}
          totalInmuebles={inmuebles.length}
          loading={cargandoInmuebles}
          error={errorInmuebles}
          onRetry={reintentar}
          seleccionadoId={seleccionadoId}
          onSeleccionar={seleccionar}
          filtros={filtros}
          resetVersion={resetVersion}
          localidadesDisponibles={localidadesDisponibles}
          cantidadFiltrosActivos={cantidadFiltrosActivos}
          hayFiltrosActivos={hayFiltrosActivos}
          erroresRango={erroresRango}
          onActualizarFiltros={actualizarFiltros}
          onLimpiarFiltros={limpiarFiltros}
          abierto={sidebarAbierto}
          onCerrar={() => setSidebarAbierto(false)}
        />
        <MapView inmuebles={inmueblesFiltrados} seleccionadoId={seleccionadoId} onSeleccionar={seleccionar} />
        {seleccionado && <InmuebleDrawer inmueble={seleccionado} onCerrar={cerrarFicha} />}
      </main>
      <Footer />
    </div>
  );
};

export default App;
