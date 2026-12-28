import React, { useState } from 'react';
import { OPERACION_LABEL, TIPO_LABEL } from '../constants/inmuebles';
import type { Inmueble } from '../schemas/inmueble.schema';
import { formatearM2, formatearPrecio } from '../utils/format';
import {
  contarAvisosActivosAdicionales,
  obtenerAvisoPrincipal,
  obtenerSuperficieDestacada,
} from '../utils/inmueble';
import { BotonFavorito } from './BotonFavorito';
import { ImageWithFallback } from './ImageWithFallback';
import { InmuebleIcono } from './InmuebleIcono';
import { ZonaBadge } from './ZonaBadge';

interface InmuebleCardProps {
  inmueble: Inmueble;
  seleccionado: boolean;
  onSeleccionar: (id: string) => void;
  esFavorito: boolean;
  onAlternarFavorito: (id: string) => void;
}

/** Miniatura de tamaño fijo para reservar el espacio y evitar saltos de layout. */
const TAMANO_MINIATURA = 88;

/**
 * Tarjeta seleccionable: es un <button> para que funcione con teclado sin elementos interactivos anidados.
 * Por eso la estrella de favorito va al lado del botón (superpuesta), nunca adentro.
 * Como el contenido de un botón solo admite frases (no bloques), usa <span> con la clase `block`.
 */
export const InmuebleCard: React.FC<InmuebleCardProps> = React.memo(({ inmueble, seleccionado, onSeleccionar, esFavorito, onAlternarFavorito }) => {
  const [indiceFoto, setIndiceFoto] = useState(0);
  const aviso = obtenerAvisoPrincipal(inmueble);
  const adicionales = contarAvisosActivosAdicionales(inmueble);
  const superficie = obtenerSuperficieDestacada(inmueble);
  const foto = aviso.fotos[indiceFoto];

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => onSeleccionar(inmueble.id)}
        aria-pressed={seleccionado}
        aria-label={`${TIPO_LABEL[inmueble.tipo]} en ${inmueble.direccion}, ${formatearPrecio(aviso.precio, aviso.moneda)}`}
        className={`flex w-full cursor-pointer gap-3 rounded-lg border bg-white p-3 text-left shadow-sm transition-colors hover:border-municipal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 focus-visible:ring-offset-2 ${
          seleccionado ? 'border-municipal-600 ring-2 ring-municipal-600' : 'border-slate-200'
        }`}
      >
        <span
          className="flex shrink-0 items-center justify-center overflow-hidden rounded-md bg-slate-100 text-slate-500"
          style={{ width: TAMANO_MINIATURA, height: TAMANO_MINIATURA }}
        >
          {foto ? (
            <ImageWithFallback
              src={foto.url}
              alt=""
              width={TAMANO_MINIATURA}
              height={TAMANO_MINIATURA}
              loading="lazy"
              className="h-full w-full object-cover"
              onErrorCustom={() => setIndiceFoto((prev) => prev + 1)}
            />
          ) : (
            <InmuebleIcono tipo={inmueble.tipo} className="h-9 w-9" />
          )}
        </span>

        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className="block text-base font-bold leading-tight text-slate-900">
              {formatearPrecio(aviso.precio, aviso.moneda)}
            </span>
            <span className="shrink-0 rounded bg-municipal-50 px-1.5 py-0.5 text-xs font-semibold text-municipal-800">
              {OPERACION_LABEL[aviso.operacion]}
            </span>
          </span>

          <span className="line-clamp-2 block text-sm font-semibold leading-snug text-slate-800">
            {inmueble.direccion}
          </span>

          <span className="block text-xs text-slate-600">
            {TIPO_LABEL[inmueble.tipo]} · {inmueble.localidad}
          </span>

          <span className="block pr-9 text-xs text-slate-600">
            {superficie
              ? `${formatearM2(superficie.valor)} ${superficie.tipo === 'cubierta' ? 'cubiertos' : 'totales'}`
              : 'Superficie sin informar'}
          </span>

          <span className="flex flex-wrap items-center gap-1.5 pr-9 pt-0.5">
            <ZonaBadge zona={inmueble.zonaCodigo} />
            {adicionales > 0 && (
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                +{adicionales} {adicionales === 1 ? 'aviso' : 'avisos'}
              </span>
            )}
          </span>
        </span>
      </button>
      <BotonFavorito
        direccion={inmueble.direccion}
        activo={esFavorito}
        onAlternar={() => onAlternarFavorito(inmueble.id)}
        className="absolute bottom-1 right-1"
      />
    </div>
  );
});

InmuebleCard.displayName = 'InmuebleCard';

/** Placeholder de carga con las mismas dimensiones que la tarjeta real (sin saltos de layout). */
export const InmuebleCardSkeleton: React.FC = () => (
  <div
    className="flex gap-3 rounded-lg border border-slate-200 bg-white p-3 shadow-sm motion-safe:animate-pulse"
    aria-hidden="true"
  >
    <div className="shrink-0 rounded-md bg-slate-200" style={{ width: TAMANO_MINIATURA, height: TAMANO_MINIATURA }} />
    <div className="flex-1 space-y-2">
      <div className="h-4 w-1/2 rounded bg-slate-200" />
      <div className="h-3.5 w-5/6 rounded bg-slate-200" />
      <div className="h-3 w-2/3 rounded bg-slate-200" />
      <div className="h-3 w-1/3 rounded bg-slate-200" />
    </div>
  </div>
);
