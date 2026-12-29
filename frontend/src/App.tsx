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
import { useFavoritos } from './hooks/useFavoritos';
import { filtrarCartera } from './utils/favoritos';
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

  // Cartera de favoritos (CARD-FAV-01): muestra todo lo guardado, sin aplicar los filtros.
  const { favoritos, alternar: alternarFavorito, vaciar: vaciarCartera } = useFavoritos();
  const [vistaCartera, setVistaCartera] = useState(false);
  const cartera = useMemo(() => filtrarCartera(inmuebles, favoritos), [inmuebles, favoritos]);
  const inmueblesVisibles = vistaCartera ? cartera : inmueblesFiltrados;

  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(() => estadoInicial.inmuebleId);
  // En la cartera se busca en todo el catálogo: quitar un favorito desde su ficha no debe cerrarla.
  const seleccionables = vistaCartera ? inmuebles : inmueblesFiltrados;
  const seleccionado = useMemo(
    () => seleccionables.find((inmueble) => inmueble.id === seleccionadoId) ?? null,
    [seleccionables, seleccionadoId],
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

  // Solo reflejar el inmueble en la URL cuando coincide con los filtros activos (evita deep-links rotos desde Mi Cartera).
  const inmuebleIdParaUrl = useMemo(() => {
    if (seleccionadoId === null) return null;
    if (cargandoInmuebles || errorInmuebles) return seleccionadoId;
    return inmueblesFiltrados.some((inmueble) => inmueble.id === seleccionadoId)
      ? seleccionadoId
      : null;
  }, [cargandoInmuebles, errorInmuebles, inmueblesFiltrados, seleccionadoId]);

  useFiltrosUrl(filtros, inmuebleIdParaUrl);

  const seleccionar = useCallback((id: string) => setSeleccionadoId(id), []);
  const cerrarFicha = useCallback(() => setSeleccionadoId(null), []);
  const cerrarSidebar = useCallback(() => setSidebarAbierto(false), []);

  const cambiarVista = useCallback(
    (verCartera: boolean) => {
      setVistaCartera(verCartera);
      if (verCartera && seleccionadoId !== null && !favoritos.includes(seleccionadoId)) cerrarFicha();
    },
    [seleccionadoId, favoritos, cerrarFicha],
  );

  const manejarVaciarCartera = useCallback(() => {
    vaciarCartera();
    if (vistaCartera) cerrarFicha();
  }, [vaciarCartera, vistaCartera, cerrarFicha]);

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
            className="fixed inset-0 top-16 z-[450] bg-black/40 md:hidden"
            onClick={cerrarSidebar}
            aria-hidden="true"
          />
        )}
        <Sidebar
          inmuebles={inmueblesVisibles}
          favoritos={favoritos}
          cantidadCartera={cartera.length}
          vistaCartera={vistaCartera}
          onCambiarVista={cambiarVista}
          onAlternarFavorito={alternarFavorito}
          onVaciarCartera={manejarVaciarCartera}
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
          onCerrar={cerrarSidebar}
        />
        <MapView inmuebles={inmueblesVisibles} seleccionadoId={seleccionadoId} onSeleccionar={seleccionar} />
        {seleccionado && (
          <InmuebleDrawer
            inmueble={seleccionado}
            esFavorito={favoritos.includes(seleccionado.id)}
            onAlternarFavorito={alternarFavorito}
            onCerrar={cerrarFicha}
          />
        )}
      </main>
      <Footer />
    </div>
  );
};

export default App;
