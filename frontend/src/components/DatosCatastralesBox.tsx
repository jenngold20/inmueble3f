import React from 'react';
import { useDatosCatastrales } from '../hooks/useDatosCatastrales';
import { AVISO_ORIENTATIVO_POR_DEFECTO } from '../schemas/catastro.schema';
import type { ZonaCodigo } from '../schemas/inmueble.schema';
import { formatearM2 } from '../utils/format';

interface DatosCatastralesBoxProps {
  lat: number;
  lng: number;
  zonaInmueble?: ZonaCodigo | null;
  headingId?: string;
}

interface ItemCatastral {
  etiqueta: string;
  valor: string;
}

interface ParteNomenclatura {
  etiqueta: string;
  valor: string;
}

const COLOR_PUNTO_NOMENCLATURA: Record<string, string> = {
  Circunscripción: 'bg-municipal-500',
  Sección: 'bg-teal-600',
  Chacra: 'bg-lime-600',
  Quinta: 'bg-cyan-600',
  Fracción: 'bg-indigo-500',
  Manzana: 'bg-marca-naranja',
  Parcela: 'bg-emerald-600',
};

function formatearDecimal(valor: number): string {
  return valor.toLocaleString('es-AR', { maximumFractionDigits: 2 });
}

function desglosarNomenclatura(texto: string): ParteNomenclatura[] {
  return texto
    .split('·')
    .map((segmento) => segmento.trim())
    .filter(Boolean)
    .map((segmento) => {
      const ultimoEspacio = segmento.lastIndexOf(' ');
      if (ultimoEspacio <= 0) {
        return { etiqueta: '', valor: segmento };
      }
      return {
        etiqueta: segmento.slice(0, ultimoEspacio),
        valor: segmento.slice(ultimoEspacio + 1),
      };
    });
}

/**
 * Muestra indicadores catastrales y urbanísticos orientativos obtenidos del
 * parcelario oficial municipal, junto con el aviso obligatorio de verificación.
 */
export const DatosCatastralesBox: React.FC<DatosCatastralesBoxProps> = ({
  lat,
  lng,
  zonaInmueble,
  headingId = 'ficha-catastro',
}) => {
  const { datos, cargando } = useDatosCatastrales(lat, lng);

  const partesNomenclatura = datos?.nomenclaturaLegible
    ? desglosarNomenclatura(datos.nomenclaturaLegible)
    : [];

  const items: ItemCatastral[] = [];

  if (datos) {
    if (datos.partidaArba) {
      items.push({ etiqueta: 'Partida ARBA', valor: datos.partidaArba });
    }
    if (datos.superficieParcelaM2 !== null) {
      items.push({
        etiqueta: 'Superficie de parcela',
        valor: formatearM2(Math.round(datos.superficieParcelaM2)),
      });
    }
    const coincideZonaConInmueble =
      datos.zonaVigente !== null &&
      zonaInmueble !== undefined &&
      zonaInmueble !== null &&
      datos.zonaVigente.trim().toLowerCase() === zonaInmueble.trim().toLowerCase();

    if (datos.zonaVigente && !coincideZonaConInmueble) {
      items.push({ etiqueta: 'Zona en parcelario', valor: datos.zonaVigente });
    }
    if (datos.subzona) {
      items.push({ etiqueta: 'Subzona', valor: datos.subzona });
    }
    if (datos.enCorredorC2 !== null) {
      items.push({
        etiqueta: 'Corredor C2',
        valor: datos.enCorredorC2 ? 'Frentista a corredor C2' : 'No',
      });
    }
    if (datos.usosSuelo) {
      items.push({ etiqueta: 'Categoría de usos', valor: datos.usosSuelo });
    }
    if (datos.fos !== null) {
      items.push({
        etiqueta: 'Factor de ocupación del suelo (FOS)',
        valor: formatearDecimal(datos.fos),
      });
    }
    if (datos.fot !== null) {
      items.push({
        etiqueta: 'Factor de ocupación total (FOT)',
        valor: formatearDecimal(datos.fot),
      });
    }
    if (datos.alturaMax !== null) {
      items.push({ etiqueta: 'Altura máxima (R=h/d)', valor: formatearDecimal(datos.alturaMax) });
    }
  }

  const aviso = datos?.avisoOrientativo ?? AVISO_ORIENTATIVO_POR_DEFECTO;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 id={headingId} className="text-xs font-semibold uppercase tracking-wider text-slate-600">
          Datos catastrales (Parcelario 3F)
        </h3>
        {!cargando && datos?.precision === 'aproximada' && (
          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
            Ubicación aproximada
          </span>
        )}
      </div>

      {cargando ? (
        <div
          className="grid grid-cols-2 gap-2 motion-safe:animate-pulse"
          aria-label="Cargando indicadores parcelarios"
        >
          <div className="col-span-2 h-14 rounded-md bg-slate-100" />
          <div className="h-12 rounded-md bg-slate-100" />
          <div className="h-12 rounded-md bg-slate-100" />
          <div className="h-12 rounded-md bg-slate-100" />
          <div className="h-12 rounded-md bg-slate-100" />
        </div>
      ) : (
        (partesNomenclatura.length > 0 || items.length > 0) && (
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {partesNomenclatura.length > 0 && (
              <div className="col-span-2 rounded-md bg-slate-50 p-2.5">
                <dt className="text-xs text-slate-600">Nomenclatura</dt>
                <dd className="mt-1.5 flex flex-wrap gap-1.5">
                  {partesNomenclatura.map((parte) => {
                    const colorPunto =
                      COLOR_PUNTO_NOMENCLATURA[parte.etiqueta] ?? 'bg-slate-400';

                    return (
                      <span
                        key={`${parte.etiqueta}-${parte.valor}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs"
                      >
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${colorPunto}`}
                          aria-hidden="true"
                        />
                        {parte.etiqueta && (
                          <span className="font-normal text-slate-600">{parte.etiqueta}</span>
                        )}
                        <span className="font-semibold text-slate-900">{parte.valor}</span>
                      </span>
                    );
                  })}
                </dd>
              </div>
            )}
            {items.map((item) => (
              <div key={item.etiqueta} className="rounded-md bg-slate-50 p-2.5">
                <dt className="text-xs text-slate-600">{item.etiqueta}</dt>
                <dd className="mt-0.5 break-words font-semibold text-slate-900">{item.valor}</dd>
              </div>
            ))}
          </dl>
        )
      )}

      <div
        role="note"
        className="rounded-md border border-slate-300 bg-slate-50 p-2.5 text-xs leading-relaxed text-slate-700"
      >
        <p className="font-semibold text-municipal-800">Aviso orientativo</p>
        <p className="mt-0.5">{aviso}</p>
      </div>
    </div>
  );
};
