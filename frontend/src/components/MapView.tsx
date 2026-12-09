import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapContainer, Pane, TileLayer, useMap } from 'react-leaflet';
import {
  BOUNDS_TRES_DE_FEBRERO,
  INITIAL_ZOOM,
  MAX_ZOOM,
  MIN_ZOOM,
  TILE_LAYER_ATTRIBUTION,
  TILE_LAYER_URL,
  TRES_DE_FEBRERO_CENTER,
} from '../constants/mapa';
import { VISIBILIDAD_INICIAL, type GrupoCapaId } from '../constants/capas';
import type { Inmueble } from '../schemas/inmueble.schema';
import { obtenerCapas } from '../services/geojson.service';
import { CapaLimite } from './CapaLimite';
import { CapaLocalidades } from './CapaLocalidades';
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
 * Orquesta el mapa: capas base, capas GeoJSON de referencia y pines.
 * Las capas se validan y memorizan una sola vez en geojson.service.
 * Panes: límite (410) < localidades (415) < zonificación (420) < etiquetas localidades (430) < pines (600).
 */
export const MapView: React.FC<MapViewProps> = ({ inmuebles, seleccionadoId, onSeleccionar }) => {
  const capas = useMemo(() => obtenerCapas(), []);
  const [visibles, setVisibles] = useState<Record<GrupoCapaId, boolean>>(VISIBILIDAD_INICIAL);

  const seleccionado = useMemo(
    () => inmuebles.find((item) => item.id === seleccionadoId) ?? null,
    [inmuebles, seleccionadoId]
  );

  const alternarCapa = useCallback((id: GrupoCapaId) => {
    setVisibles((previas) => ({ ...previas, [id]: !previas[id] }));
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
        className="w-full h-full"
      >
        <TileLayer
          attribution={TILE_LAYER_ATTRIBUTION}
          url={TILE_LAYER_URL}
        />
        <ControlarVistaSeleccionado inmueble={seleccionado} />

        {capas.ok && (
          <>
            <Pane name="limite" style={{ zIndex: 410 }}>
              {visibles.limite && <CapaLimite limite={capas.limite} />}
            </Pane>
            <Pane name="localidades" style={{ zIndex: 415 }}>
              {visibles.localidades && <CapaLocalidades localidades={capas.localidades} />}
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
      </MapContainer>

      <ControlCapas
        visibles={visibles}
        onToggle={alternarCapa}
        disponible={capas.ok}
        zonas={capas.ok ? capas.zonas : []}
      />

      {/* Floating Info Overlay */}
      <div className="absolute bottom-4 left-4 z-[400] hidden md:block bg-white/95 backdrop-blur-sm border border-slate-200 px-3 py-2 rounded-lg shadow-sm text-xs text-slate-700">
        <span className="font-semibold text-slate-900">Plataforma Inmobiliaria 3F</span>
        <div className="text-xs text-slate-600">Zonificación & Radicación Productiva</div>
      </div>
    </div>
  );
};
