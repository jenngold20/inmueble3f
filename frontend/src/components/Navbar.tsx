import React from 'react';
import { HealthResponse } from '../services/health.service';
import { useScraperHealth } from '../hooks/useScraperHealth';
import { ScraperHealthBadge } from './ScraperHealthBadge';

interface NavbarProps {
  health: HealthResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
  sidebarAbierto?: boolean;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ health, loading, error, onRefresh, sidebarAbierto = false, onToggleSidebar }) => {
  const isConnected = !loading && !error && health?.status === 'ok' && health.db === 'connected';
  const {
    data: scraperData,
    loading: loadingScraper,
    error: errorScraper,
    refetch: refetchScraper,
  } = useScraperHealth();

  const handleGlobalRefresh = () => {
    onRefresh();
    refetchScraper();
  };

  return (
    <header className="h-16 bg-municipal-800 border-b-2 border-marca-naranja text-white flex items-center justify-between gap-2 px-3 md:px-6 z-[500] shadow-md">
      <div className="flex min-w-0 items-center space-x-3">
        <div className="w-8 h-8 shrink-0 rounded-lg bg-municipal-500 flex items-center justify-center font-bold text-white shadow-inner">
          3F
        </div>
        <div className="min-w-0">
          <h1 className="line-clamp-2 text-sm font-semibold sm:line-clamp-1 sm:text-base leading-tight tracking-tight">
            Plataforma Inmobiliaria 3F
          </h1>
          <p className="hidden truncate text-xs text-municipal-100 font-medium sm:block">
            Dirección de Inversiones • Municipalidad de Tres de Febrero
          </p>
        </div>
      </div>

      <div className="flex shrink-0 items-center space-x-1 md:space-x-4">
        {/* Toggle Sidebar Móvil */}
        <button
          onClick={onToggleSidebar}
          className="inline-flex md:hidden min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-municipal-700 text-municipal-100 hover:text-white transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-amarillo cursor-pointer"
          title={sidebarAbierto ? 'Cerrar filtros' : 'Abrir filtros'}
          aria-label={sidebarAbierto ? 'Cerrar filtros' : 'Abrir filtros'}
        >
          {sidebarAbierto ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>

        {/* Semáforo de Salud de Scrapers (CARD-MTR-16) */}
        <ScraperHealthBadge
          statusData={scraperData}
          loading={loadingScraper}
          error={errorScraper}
          onRefresh={() => refetchScraper()}
        />

        {/* Badge de Estado del Sistema */}
        <div className="flex items-center space-x-1 md:space-x-2 text-xs">
          {loading ? (
            <div className="inline-flex items-center px-2 md:px-3 py-1 rounded-full bg-amber-950/70 text-amber-300 border border-amber-800">
              <span className="w-2 h-2 md:mr-2 rounded-full bg-amber-400 animate-pulse"></span>
              <span className="sr-only md:not-sr-only">Verificando Backend & DB...</span>
            </div>
          ) : isConnected ? (
            <div
              className="inline-flex items-center px-2 md:px-3 py-1 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-800 shadow-sm"
              title={`Último chequeo: ${new Date(health.timestamp).toLocaleTimeString()}`}
            >
              <span className="w-2 h-2 md:mr-2 rounded-full bg-emerald-400"></span>
              <span className="sr-only font-medium md:not-sr-only">Backend & DB: Conectados</span>
            </div>
          ) : (
            <div className="inline-flex items-center px-2 md:px-3 py-1 rounded-full bg-rose-950/70 text-rose-300 border border-rose-800">
              <span className="w-2 h-2 md:mr-2 rounded-full bg-rose-400 animate-ping"></span>
              <span className="sr-only font-medium md:not-sr-only">Backend / DB Desconectados</span>
            </div>
          )}

          <button
            onClick={handleGlobalRefresh}
            disabled={loading || loadingScraper}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md hover:bg-municipal-700 text-municipal-100 hover:text-white transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-amarillo cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
            title="Reintentar verificación completa"
            aria-label="Reintentar verificación completa"
          >
            <svg
              className={`w-4 h-4 ${loading || loadingScraper ? 'animate-spin' : ''}`}
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
              />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
};
