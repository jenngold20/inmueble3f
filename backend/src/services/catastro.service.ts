import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { point } from '@turf/helpers';
import { env } from '../config/env.js';
import {
  AVISO_ORIENTATIVO_CATASTRO,
  DatosCatastralesSchema,
  WfsFeatureCollectionSchema,
  type DatosCatastrales,
  type PrecisionCatastro,
  type WfsParcelaFeature,
} from '../schemas/catastro.schema.js';
import { BusinessRuleError } from '../types/errors.js';
import { CacheLRU } from '../utils/cache-lru.js';
import { leerBooleano, leerNumero, leerTexto } from '../utils/parse.js';
import { determinarZonaMunicipal, estaEnTresDeFebrero } from './geo.service.js';

/* ==========================================================================
   ADAPTADOR CATASTRAL DESACOPLADO (CARD-GEO-09)
   Único módulo que conoce la estructura del Geoportal / GeoServer externo.
   Si el Geoportal cambia de proveedor o formato, sólo se actualiza este mapper.
   ========================================================================== */

export interface OpcionesConsultaCatastro {
  fetcher?: typeof fetch;
  wfsUrl?: string;
  layerName?: string;
  timeoutMs?: number;
}

const MAX_CACHE_SIZE = 1_000;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Radio de búsqueda puntual en grados (~11 metros en latitud). */
const DELTA_BBOX_GRADOS = 0.0001;
const MAX_FEATURES_WFS = 5;

const cacheCatastro = new CacheLRU<DatosCatastrales>(MAX_CACHE_SIZE, CACHE_TTL_MS);
const consultasEnCurso = new Map<string, Promise<DatosCatastrales>>();

function construirClaveCache(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

function seleccionarParcelaMasPrecisa(
  features: WfsParcelaFeature[],
  lat: number,
  lng: number
): { feature: WfsParcelaFeature; precision: PrecisionCatastro } | null {
  if (features.length === 0) return null;

  const punto = point([lng, lat]);

  for (const feature of features) {
    if (!feature.geometry) continue;
    try {
      if (booleanPointInPolygon(punto, feature.geometry)) {
        return { feature, precision: 'exacta' };
      }
    } catch {
      // Geometría puntual malformada en una feature: continuar evaluando el resto
    }
  }

  return { feature: features[0], precision: 'aproximada' };
}

function combinarNumeroYLetra(numero: unknown, letra: unknown): string | null {
  const valorNumerico = leerNumero(numero);
  const sufijo = leerTexto(letra);

  if (valorNumerico !== null && valorNumerico > 0) {
    return `${Math.trunc(valorNumerico)}${sufijo ?? ''}`;
  }

  return sufijo;
}

function parsearBloqueCca(bloque: string): string | null {
  if (bloque.length !== 7) return null;
  const numero = bloque.slice(0, 4).replace(/^0+/, '');
  const letra = bloque.slice(4, 7).replace(/^0+/, '');
  if (!numero && !letra) return null;
  return `${numero}${letra}`;
}

function formatearNomenclaturaDesdeCca(cca: string | null): string | null {
  if (!cca || cca.length < 42) return null;

  const circunscripcion = cca.slice(3, 5).replace(/^0+/, '');
  const seccion = cca.slice(5, 7).replace(/^0+/, '');
  const definiciones: Array<[string, string | null]> = [
    ['Circunscripción', circunscripcion || null],
    ['Sección', seccion || null],
    ['Chacra', parsearBloqueCca(cca.slice(7, 14))],
    ['Quinta', parsearBloqueCca(cca.slice(14, 21))],
    ['Fracción', parsearBloqueCca(cca.slice(21, 28))],
    ['Manzana', parsearBloqueCca(cca.slice(28, 35))],
    ['Parcela', parsearBloqueCca(cca.slice(35, 42))],
  ];

  const partes = definiciones
    .filter(([, valor]) => valor !== null)
    .map(([etiqueta, valor]) => `${etiqueta} ${valor}`);

  return partes.length > 0 ? partes.join(' · ') : null;
}

function construirNomenclaturaLegible(
  props: Record<string, unknown>,
  cca: string | null
): string | null {
  const circunscripcion = leerNumero(props.circ);
  const seccion = leerTexto(props.sec);
  const fraccion = combinarNumeroYLetra(props.fra, props.fra_l);
  const manzana = combinarNumeroYLetra(props.manz, props.manz_l);
  const parcela = combinarNumeroYLetra(props.parc, props.parc_l);

  const partes: string[] = [];
  if (circunscripcion !== null && circunscripcion > 0) {
    partes.push(`Circunscripción ${Math.trunc(circunscripcion)}`);
  }
  if (seccion) {
    partes.push(`Sección ${seccion}`);
  }
  if (fraccion) {
    partes.push(`Fracción ${fraccion}`);
  }
  if (manzana) {
    partes.push(`Manzana ${manzana}`);
  }
  if (parcela) {
    partes.push(`Parcela ${parcela}`);
  }

  return partes.length > 0 ? partes.join(' · ') : formatearNomenclaturaDesdeCca(cca);
}

function mapearPropiedadesWfs(
  props: Record<string, unknown>,
  precision: PrecisionCatastro
): DatosCatastrales {
  const cca = leerTexto(props.CCA);

  return DatosCatastralesSchema.parse({
    partidaArba: leerTexto(props.PDA),
    nomenclaturaCatastral: cca,
    nomenclaturaLegible: construirNomenclaturaLegible(props, cca),
    zonaVigente: leerTexto(props.zona),
    zonaAnteriorCpu: leerTexto(props.zona_cpu),
    subzona: leerTexto(props.subzona),
    macrozonaTexto: leerTexto(props.macrozona),
    usosSuelo: leerTexto(props.usos),
    enCorredorC2: leerBooleano(props.c2),
    fos: leerNumero(props.fos),
    fot: leerNumero(props.fot),
    alturaMax: leerNumero(props.h_max),
    superficieParcelaM2: leerNumero(props.ARA1),
    fuente: 'geoportal_wfs',
    precision,
    avisoOrientativo: AVISO_ORIENTATIVO_CATASTRO,
  });
}

function construirFallbackLocal(lat: number, lng: number): DatosCatastrales {
  const cruce = determinarZonaMunicipal(lat, lng);

  return DatosCatastralesSchema.parse({
    partidaArba: null,
    nomenclaturaCatastral: null,
    nomenclaturaLegible: null,
    zonaVigente: cruce.zona,
    zonaAnteriorCpu: null,
    subzona: cruce.sectorBuenAyre ?? null,
    macrozonaTexto: cruce.macrozona ?? null,
    usosSuelo: null,
    enCorredorC2: cruce.zona === 'C2' ? true : null,
    fos: null,
    fot: null,
    alturaMax: null,
    superficieParcelaM2: null,
    fuente: 'fallback_geojson',
    precision: 'aproximada',
    avisoOrientativo: AVISO_ORIENTATIVO_CATASTRO,
  });
}

/* ==========================================================================
   CONSULTA WFS PUNTUAL CON FALLBACK RESILIENTE
   ========================================================================== */

async function consultarWfsPuntual(
  lat: number,
  lng: number,
  opciones: OpcionesConsultaCatastro
): Promise<DatosCatastrales> {
  const fetcher = opciones.fetcher ?? fetch;
  const wfsUrl = opciones.wfsUrl ?? env.GEOPORTAL_WFS_URL;
  const layerName = opciones.layerName ?? env.GEOPORTAL_LAYER_PARCELARIO;
  const timeoutMs = opciones.timeoutMs ?? env.GEOPORTAL_TIMEOUT_MS;

  const minLng = lng - DELTA_BBOX_GRADOS;
  const minLat = lat - DELTA_BBOX_GRADOS;
  const maxLng = lng + DELTA_BBOX_GRADOS;
  const maxLat = lat + DELTA_BBOX_GRADOS;

  const url = new URL(wfsUrl);
  url.searchParams.set('service', 'WFS');
  url.searchParams.set('version', '1.1.0');
  url.searchParams.set('request', 'GetFeature');
  url.searchParams.set('typeName', layerName);
  url.searchParams.set('outputFormat', 'application/json');
  url.searchParams.set('srsName', 'EPSG:4326');
  url.searchParams.set('bbox', `${minLng},${minLat},${maxLng},${maxLat},EPSG:4326`);
  url.searchParams.set('maxFeatures', String(MAX_FEATURES_WFS));

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const respuesta = await fetcher(url.toString(), {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Inmuebles3F-Backend/1.0',
      },
    });

    if (!respuesta.ok) {
      console.warn(
        `[CatastroService] GeoServer devolvió HTTP ${respuesta.status} para (${lat}, ${lng}); usando fallback local`
      );
      return construirFallbackLocal(lat, lng);
    }

    const rawJson: unknown = await respuesta.json();
    const parseado = WfsFeatureCollectionSchema.safeParse(rawJson);

    if (!parseado.success) {
      console.warn(
        `[CatastroService] Respuesta WFS con formato inesperado para (${lat}, ${lng}); usando fallback local`
      );
      return construirFallbackLocal(lat, lng);
    }

    const seleccion = seleccionarParcelaMasPrecisa(parseado.data.features, lat, lng);
    if (!seleccion || !seleccion.feature.properties) {
      return construirFallbackLocal(lat, lng);
    }

    return mapearPropiedadesWfs(seleccion.feature.properties, seleccion.precision);
  } catch (error) {
    console.warn(
      `[CatastroService] Error al consultar Geoportal WFS para (${lat}, ${lng}):`,
      error instanceof Error ? error.message : error
    );
    return construirFallbackLocal(lat, lng);
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Consulta los datos catastrales orientativos de una coordenada dentro de Tres de Febrero.
 * - Rechaza con `BusinessRuleError` (422) coordenadas fuera del partido.
 * - Aplica caché LRU acotada para respuestas exitosas del WFS.
 * - Ante error/timeout del Geoportal, responde limpiamente con fallback local (`Turf.js`).
 */
export async function consultarParcelaPorCoordenada(
  lat: number,
  lng: number,
  opciones: OpcionesConsultaCatastro = {}
): Promise<DatosCatastrales> {
  if (!estaEnTresDeFebrero(lat, lng)) {
    throw new BusinessRuleError(
      'Las coordenadas ingresadas están fuera del ejido del Partido de Tres de Febrero',
      { lat, lng }
    );
  }

  const clave = construirClaveCache(lat, lng);
  const usaFetcherPorDefecto = !opciones.fetcher;

  const enCache = cacheCatastro.get(clave);
  if (enCache) {
    return enCache;
  }

  if (usaFetcherPorDefecto) {
    const pendiente = consultasEnCurso.get(clave);
    if (pendiente) {
      return pendiente;
    }
  }

  const promesa = consultarWfsPuntual(lat, lng, opciones).then((resultado) => {
    if (resultado.fuente === 'geoportal_wfs') {
      cacheCatastro.set(clave, resultado);
    }
    return resultado;
  });

  if (usaFetcherPorDefecto) {
    consultasEnCurso.set(clave, promesa);
  }

  try {
    return await promesa;
  } finally {
    if (usaFetcherPorDefecto) {
      consultasEnCurso.delete(clave);
    }
  }
}

/**
 * Variante no-bloqueante pensada para enriquecimiento en ingesta:
 * devuelve `null` si las coordenadas están fuera del partido o si falla inesperadamente.
 */
export async function obtenerDatosCatastralesSiAplica(
  lat: number,
  lng: number,
  opciones: OpcionesConsultaCatastro = {}
): Promise<DatosCatastrales | null> {
  if (!estaEnTresDeFebrero(lat, lng)) {
    return null;
  }

  try {
    return await consultarParcelaPorCoordenada(lat, lng, opciones);
  } catch (error) {
    console.warn(
      `[CatastroService] Enriquecimiento omitido para (${lat}, ${lng}):`,
      error instanceof Error ? error.message : error
    );
    return null;
  }
}

export function limpiarCacheCatastro(): void {
  cacheCatastro.clear();
  consultasEnCurso.clear();
}
