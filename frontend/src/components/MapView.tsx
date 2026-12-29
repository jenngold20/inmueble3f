import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Pane, TileLayer, useMap } from 'react-leaflet';
import {
  BOUNDS_TRES_DE_FEBRERO,
  CAPAS_WMS_INICIALES,
  INITIAL_ZOOM,
  MAPA_BASE_INICIAL,
  MAPAS_BASE,
  MAX_ZOOM,
  MIN_ZOOM,
  OPACIDAD_WMS_MAX,
  OPACIDAD_WMS_MIN,
  TRES_DE_FEBRERO_CENTER,
  type CapaWmsId,
  type EstadoCapaWms,
  type MapaBaseId,
} from '../constants/mapa';
import {
  VISIBILIDAD_CODIGO_INICIAL,
  VISIBILIDAD_INICIAL,
  codigosDeGrupo,
  esCategoriaZona,
  type GrupoCapaId,
  type VisibilidadCapas,
} from '../constants/capas';
import type { Inmueble, ZonaCodigo } from '../schemas/inmueble.schema';
import { obtenerCapas } from '../services/geojson.service';
import { BarraControlesMapa } from './BarraControlesMapa';
import { CapaLimite } from './CapaLimite';
import { CapaLocalidades } from './CapaLocalidades';
import { CapasWmsOficiales } from './CapasWmsOficiales';
import { CapasZonificacion } from './CapasZonificacion';
import { ControlCapas } from './ControlCapas';
import { PinInmueble } from './PinInmueble';

interface MapViewProps {
  inmuebles: Inmueble[];
  seleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
}

interface ControlarVistaSeleccionadoProps {
  inmueble: Inmueble | null;
}

const ControlarVistaSeleccionado: React.FC<ControlarVistaSeleccionadoProps> = ({ inmueble }) => {
  const map = useMap();
  const ultimoIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!inmueble || inmueble.id === ultimoIdRef.current) {
      if (!inmueble) ultimoIdRef.current = null;
      return;
    }

    ultimoIdRef.current = inmueble.id;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    map.flyTo([inmueble.lat, inmueble.lng], Math.max(map.getZoom(), 14), {
      animate: !reduceMotion,
      duration: 0.45,
    });
  }, [inmueble, map]);

  return null;
};

/**
 * Orquesta el mapa: capas base, capas WMS oficiales, capas GeoJSON de
 * referencia y pines. Las capas se validan y memorizan una sola vez en
 * geojson.service. Una zona se muestra solo si su grupo y su código están
 * encendidos (CARD-GEO-10).
 * Panes: límite (410) < localidades (415) < zonificación (420) < etiquetas (430) < pines (600)
 * < tooltips (650) < popups (700). Los Tooltip y Popup dentro de un <Pane> heredan ese pane:
 * hay que indicarles "tooltipPane" o "popupPane" para que no queden detrás de zonas y pines.
 */
export const MapView: React.FC<MapViewProps> = ({ inmuebles, seleccionadoId, onSeleccionar }) => {
  const capas = useMemo(() => obtenerCapas(), []);
  const [visibles, setVisibles] = useState<VisibilidadCapas>(() => ({
    grupos: VISIBILIDAD_INICIAL,
    codigos: VISIBILIDAD_CODIGO_INICIAL,
  }));
  const [capasWms, setCapasWms] =
    useState<Record<CapaWmsId, EstadoCapaWms>>(CAPAS_WMS_INICIALES);
  const [mapaBaseId, setMapaBaseId] = useState<MapaBaseId>(MAPA_BASE_INICIAL);

  const mapaBase = MAPAS_BASE.find((base) => base.id === mapaBaseId) ?? MAPAS_BASE[0];

  const seleccionado = useMemo(
    () => inmuebles.find((item) => item.id === seleccionadoId) ?? null,
    [inmuebles, seleccionadoId]
  );

  /**
   * El toggle grupal arrastra a sus códigos: al encender el grupo se encienden
   * todos sus códigos y al apagarlo se apagan todos.
   */
  const alternarGrupo = useCallback((id: GrupoCapaId) => {
    setVisibles((previas) => {
      const activo = !previas.grupos[id];
      const grupos = { ...previas.grupos, [id]: activo };

      if (!esCategoriaZona(id)) {
        return { ...previas, grupos };
      }

      const codigos = { ...previas.codigos };
      for (const codigo of codigosDeGrupo(id)) {
        codigos[codigo] = activo;
      }

      return { grupos, codigos };
    });
  }, []);

  const alternarCodigo = useCallback((codigo: ZonaCodigo) => {
    setVisibles((previas) => ({
      ...previas,
      codigos: { ...previas.codigos, [codigo]: !previas.codigos[codigo] },
    }));
  }, []);

  const alternarCapaWms = useCallback((id: CapaWmsId) => {
    setCapasWms((previas) => ({
      ...previas,
      [id]: { ...previas[id], activa: !previas[id].activa },
    }));
  }, []);

  const cambiarOpacidadWms = useCallback((id: CapaWmsId, opacidad: number) => {
    const acotada = Math.min(OPACIDAD_WMS_MAX, Math.max(OPACIDAD_WMS_MIN, Math.round(opacidad)));
    setCapasWms((previas) => ({
      ...previas,
      [id]: { ...previas[id], opacidad: acotada },
    }));
  }, []);

  const cambiarMapaBase = useCallback((id: MapaBaseId) => {
    setMapaBaseId(id);
  }, []);

  return (
    <div className="relative w-full h-full flex-1 bg-slate-100">
      <MapContainer
        center={TRES_DE_FEBRERO_CENTER}
        zoom={INITIAL_ZOOM}
        minZoom={MIN_ZOOM}
        maxZoom={MAX_ZOOM}
        maxBounds={BOUNDS_TRES_DE_FEBRERO}
        maxBoundsViscosity={1.0}
        scrollWheelZoom={true}
        zoomSnap={0.25}
        zoomDelta={0.5}
        wheelPxPerZoomLevel={120}
        attributionControl={false}
        className="w-full h-full"
      >
        <TileLayer
          key={mapaBase.id}
          url={mapaBase.url}
          attribution={mapaBase.attribution}
        />
        <CapasWmsOficiales estados={capasWms} />
        <ControlarVistaSeleccionado inmueble={seleccionado} />

        {capas.ok && (
          <>
            <Pane name="limite" style={{ zIndex: 410 }}>
              {visibles.grupos.limite && <CapaLimite limite={capas.limite} />}
            </Pane>
            <Pane name="localidades" style={{ zIndex: 415 }}>
              {visibles.grupos.localidades && <CapaLocalidades localidades={capas.localidades} />}
            </Pane>
            <Pane name="zonificacion" style={{ zIndex: 420 }}>
              <CapasZonificacion zonas={capas.zonas} visibles={visibles} />
            </Pane>
            <Pane name="localidades-etiquetas" style={{ zIndex: 430, pointerEvents: 'none' }} />
          </>
        )}

        {inmuebles.map((inmueble) => (
          <PinInmueble
            key={inmueble.id}
            inmueble={inmueble}
            seleccionado={inmueble.id === seleccionadoId}
            onSeleccionar={onSeleccionar}
          />
        ))}

        <BarraControlesMapa />
      </MapContainer>

      <ControlCapas
        visibles={visibles}
        onToggleGrupo={alternarGrupo}
        onToggleCodigo={alternarCodigo}
        disponible={capas.ok}
        zonas={capas.ok ? capas.zonas : []}
        mapaBaseId={mapaBaseId}
        onCambiarMapaBase={cambiarMapaBase}
        capasWms={capasWms}
        onToggleCapaWms={alternarCapaWms}
        onCambiarOpacidadWms={cambiarOpacidadWms}
      />

      {/* Floating Info Overlay */}
      <div className="absolute bottom-4 left-4 z-[400] hidden md:block bg-white/95 backdrop-blur-sm border border-slate-200 px-3 py-2 rounded-lg shadow-sm text-xs text-slate-700">
        <span className="font-semibold text-slate-900">Plataforma Inmobiliaria 3F</span>
        <div className="text-xs text-slate-600">Zonificación & Radicación Productiva</div>
      </div>
    </div>
  );
};
