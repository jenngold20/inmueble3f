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

export const Navbar: React.FC<NavbarProps> = ({
  health,
  loading,
  error,
  onRefresh,
  sidebarAbierto = false,
  onToggleSidebar,
}) => {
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
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        {/* Toggle Sidebar Móvil a la izquierda (patrón estándar de navegación móvil) */}
        <button
          type="button"
          onClick={onToggleSidebar}
          className="inline-flex md:hidden -ml-1 min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md hover:bg-municipal-700 text-municipal-100 hover:text-white transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-marca-amarillo cursor-pointer"
          title={sidebarAbierto ? 'Cerrar listado y filtros' : 'Abrir listado y filtros'}
          aria-label={sidebarAbierto ? 'Cerrar listado y filtros' : 'Abrir listado y filtros'}
          aria-expanded={sidebarAbierto}
        >
          {sidebarAbierto ? (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          )}
        </button>

        <img
          src="/logo-3f.png"
          alt="Municipalidad de Tres de Febrero"
          width={1920}
          height={2174}
          className="h-11 w-auto shrink-0 object-contain drop-shadow-[0_0_1px_rgba(255,255,255,0.35)]"
        />
        <span className="hidden sm:block h-7 w-px shrink-0 bg-white/20" aria-hidden="true" />
        <div className="min-w-0">
          <h1 className="line-clamp-2 text-sm font-semibold sm:line-clamp-1 sm:text-base leading-tight tracking-tight">
            Plataforma Inmobiliaria 3F
          </h1>
          <p className="hidden truncate text-xs text-municipal-100 font-medium sm:block">
            Dirección de Inversiones - Municipalidad de Tres de Febrero
          </p>
        </div>
      </div>

      {/* Estado unificado del sistema: Backend/DB + Salud de Fuentes + Actualizar */}
      <div className="flex shrink-0 items-center">
        <ScraperHealthBadge
          health={health}
          healthLoading={loading}
          healthError={error}
          statusData={scraperData}
          loading={loadingScraper}
          error={errorScraper}
          onRefresh={handleGlobalRefresh}
        />
      </div>
    </header>
  );
};
