import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DESGLOSE_ZONAS,
  VISIBILIDAD_CODIGO_INICIAL,
  VISIBILIDAD_INICIAL,
  codigosDeGrupo,
  type VisibilidadCapas,
} from '../constants/capas.js';
import {
  CAPAS_WMS,
  CAPAS_WMS_INICIALES,
  MAPAS_BASE,
  OPACIDAD_WMS_MAX,
  OPACIDAD_WMS_MIN,
} from '../constants/mapa-base.js';
import { ZONA_INFO } from '../constants/zonas.js';
import { EnvFrontendSchema } from '../config/env.js';
import { ZonaCodigoEnum } from '../schemas/inmueble.schema.js';
import {
  ZonasFeatureCollectionSchema,
  type FeatureZona,
} from '../schemas/geojson.schema.js';
import { TestRunner } from './test-helpers.js';

/* ==========================================================================
   VALIDACIÓN OFFLINE DEL DESGLOSE DE CAPAS (CARD-GEO-10)
   No importa componentes ni geojson.service.ts (?raw de Vite) ni Leaflet.
   ========================================================================== */

const __dirname = dirname(fileURLToPath(import.meta.url));

const CANTIDAD_CODIGOS_CON_GEOMETRIA = 12;
const CANTIDAD_CODIGOS_ENUM = 13;

const runner = new TestRunner('DESGLOSE DE CAPAS DE ZONIFICACIÓN');
const assert = (condicion: boolean, nombre: string, detalle?: string): boolean =>
  runner.assert(condicion, nombre, detalle);

function resolverDirectorioGeoJSON(): string {
  const candidatos = [
    resolve(__dirname, '../../../data/geojson'),
    resolve(process.cwd(), 'data/geojson'),
    resolve(process.cwd(), '../data/geojson'),
  ];

  for (const candidato of candidatos) {
    if (existsSync(resolve(candidato, 'zonificacion-2020.geojson'))) {
      return candidato;
    }
  }

  console.error(`No se encontró /data/geojson. Rutas verificadas: ${candidatos.join(', ')}`);
  process.exit(1);
}

function leerJson(ruta: string): unknown {
  return JSON.parse(readFileSync(ruta, 'utf-8')) as unknown;
}

/** Luminancia relativa sRGB (0 = negro, 255 = blanco). */
function luminancia(hex: string): number {
  const valor = Number.parseInt(hex.replace('#', ''), 16);
  const rojo = (valor >> 16) & 0xff;
  const verde = (valor >> 8) & 0xff;
  const azul = valor & 0xff;
  return 0.2126 * rojo + 0.7152 * verde + 0.0722 * azul;
}

function esUrlValida(valor: string): boolean {
  try {
    const url = new URL(valor);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

console.log('🧪 ========================================================');
console.log('   DESGLOSE DE CAPAS DE ZONIFICACIÓN (CARD-GEO-10)');
console.log('   Plataforma Inmobiliaria Tres de Febrero');
console.log('========================================================\n');

const geoDir = resolverDirectorioGeoJSON();
console.log(`📁 Directorio de capas: ${geoDir}\n`);

const zonificacionParse = ZonasFeatureCollectionSchema.safeParse(
  leerJson(resolve(geoDir, 'zonificacion-2020.geojson'))
);
const buenAyreParse = ZonasFeatureCollectionSchema.safeParse(
  leerJson(resolve(geoDir, 'buen-ayre-uf12.geojson'))
);

if (!zonificacionParse.success || !buenAyreParse.success) {
  console.error('\n❌ No se puede continuar: hay archivos con errores de esquema.\n');
  process.exit(1);
}

const featuresGeoJSON: FeatureZona[] = [
  ...zonificacionParse.data.features,
  ...buenAyreParse.data.features,
];
const codigosGeoJSON = featuresGeoJSON.map((feature) => feature.properties.codigo);
const codigosResumen = Array.from(new Set(codigosGeoJSON)).sort();

/* 1. Cobertura exacta de los códigos con geometría ------------------------ */
const codigosDesglose = DESGLOSE_ZONAS.flatMap((desglose) => [...desglose.codigos]);

assert(
  codigosResumen.length === CANTIDAD_CODIGOS_CON_GEOMETRIA,
  `Los GeoJSON contienen ${CANTIDAD_CODIGOS_CON_GEOMETRIA} códigos con geometría`,
  `Encontrados: ${codigosResumen.join(', ')}`
);

assert(
  new Set(codigosDesglose).size === codigosDesglose.length,
  'DESGLOSE_ZONAS no repite códigos entre categorías'
);

assert(
  codigosDesglose.length === codigosGeoJSON.length &&
    codigosGeoJSON.every((codigo) => codigosDesglose.includes(codigo)),
  'DESGLOSE_ZONAS cubre exactamente los códigos presentes en /data/geojson',
  `Desglose: ${[...codigosDesglose].join(', ')}`
);

assert(
  !codigosDesglose.includes('RC3'),
  'RC3 queda fuera del desglose porque no tiene geometría (fuera de alcance)'
);

/* 2. Visibilidad inicial exhaustiva y consistente ------------------------- */
const codigosEnum = ZonaCodigoEnum.options;
const clavesVisibilidad = Object.keys(VISIBILIDAD_CODIGO_INICIAL);

assert(
  codigosEnum.length === CANTIDAD_CODIGOS_ENUM,
  `El enum ZonaCodigo declara ${CANTIDAD_CODIGOS_ENUM} códigos`,
  `Encontrados: ${codigosEnum.length}`
);

assert(
  codigosEnum.every((codigo) => clavesVisibilidad.includes(codigo)) &&
    clavesVisibilidad.every((codigo) =>
      (codigosEnum as readonly string[]).includes(codigo)
    ),
  'VISIBILIDAD_CODIGO_INICIAL es exhaustivo sobre ZonaCodigo (compilador + test)'
);

const visibilidadConsistente = DESGLOSE_ZONAS.every((desglose) =>
  desglose.codigos.every(
    (codigo) => VISIBILIDAD_CODIGO_INICIAL[codigo] === VISIBILIDAD_INICIAL[desglose.categoria]
  )
);

assert(
  visibilidadConsistente,
  'La visibilidad inicial de cada código coincide con la de su grupo'
);

assert(
  VISIBILIDAD_CODIGO_INICIAL.RC3 === false,
  'RC3 arranca apagado al no tener geometría disponible'
);

const codigosIndustriales: readonly string[] = codigosDeGrupo('industrial');
assert(
  codigosIndustriales.length === 3 && codigosIndustriales.includes('RMI2'),
  'codigosDeGrupo("industrial") devuelve RMI1, RMI2 y RMI3'
);

// Chequeo estático del contrato de dos niveles.
const visibilidadEjemplo: VisibilidadCapas = {
  grupos: VISIBILIDAD_INICIAL,
  codigos: VISIBILIDAD_CODIGO_INICIAL,
};
assert(
  visibilidadEjemplo.grupos.industrial && visibilidadEjemplo.codigos.RMI1,
  'El contrato VisibilidadCapas combina grupos y códigos sin colisiones'
);

/* 3. Degradado RMI y alineación de colores -------------------------------- */
const coloresAlineados = featuresGeoJSON.every(
  (feature) =>
    feature.properties.color.toUpperCase() === ZONA_INFO[feature.properties.codigo].color.toUpperCase()
);

assert(
  coloresAlineados,
  'Los colores de /data/geojson coinciden con constants/zonas.ts',
  'Detecta drift entre la fuente de verdad y ZONA_INFO'
);

const luminanciaRMI1 = luminancia(ZONA_INFO.RMI1.color);
const luminanciaRMI2 = luminancia(ZONA_INFO.RMI2.color);
const luminanciaRMI3 = luminancia(ZONA_INFO.RMI3.color);

assert(
  luminanciaRMI1 > luminanciaRMI2 && luminanciaRMI2 > luminanciaRMI3,
  'El degradado RMI es progresivo: RMI1 (lavanda) → RMI3 (azul-violeta oscuro)',
  `Luminancias: ${luminanciaRMI1.toFixed(1)} > ${luminanciaRMI2.toFixed(1)} > ${luminanciaRMI3.toFixed(1)}`
);

assert(
  ZONA_INFO.RMI1.color === '#9575CD' &&
    ZONA_INFO.RMI2.color === '#7E57C2' &&
    ZONA_INFO.RMI3.color === '#5E35B1',
  'Los tres colores RMI son los hex reasignados de la paleta existente'
);

/* 4. Configuración VITE_* validada con Zod -------------------------------- */
const envPorDefecto = EnvFrontendSchema.parse({});

assert(
  esUrlValida(envPorDefecto.VITE_GEOPORTAL_WMS_URL) &&
    esUrlValida(envPorDefecto.VITE_ARGENMAP_TMS_URL),
  'Los defaults de las URLs VITE_* son URLs https well-formed',
  `${envPorDefecto.VITE_GEOPORTAL_WMS_URL} · ${envPorDefecto.VITE_ARGENMAP_TMS_URL}`
);

assert(
  envPorDefecto.VITE_GEOPORTAL_LAYER_PARCELARIO.trim().length > 0 &&
    envPorDefecto.VITE_GEOPORTAL_LAYER_TRANSITO_PESADO.trim().length > 0,
  'Los defaults de las capas WMS no están vacíos',
  `${envPorDefecto.VITE_GEOPORTAL_LAYER_PARCELARIO} · ${envPorDefecto.VITE_GEOPORTAL_LAYER_TRANSITO_PESADO}`
);

assert(
  !EnvFrontendSchema.safeParse({ VITE_GEOPORTAL_WMS_URL: 'no-es-una-url' }).success,
  'EnvFrontendSchema rechaza una URL inválida'
);

assert(
  !EnvFrontendSchema.safeParse({ VITE_GEOPORTAL_LAYER_PARCELARIO: '   ' }).success,
  'EnvFrontendSchema rechaza un nombre de capa vacío'
);

assert(
  envPorDefecto.VITE_ARGENMAP_TMS_URL.includes('{-y}'),
  'La URL TMS de Argenmap usa {-y} (esquema TMS, no XYZ)'
);

/* 5. Mapas base declarativos ---------------------------------------------- */
const idsMapasBase = new Set(MAPAS_BASE.map((mapa) => mapa.id));

assert(
  MAPAS_BASE.length === 3 && idsMapasBase.size === MAPAS_BASE.length,
  'MAPAS_BASE declara 3 mapas base con ids únicos',
  [...idsMapasBase].join(', ')
);

assert(
  MAPAS_BASE.every(
    (mapa) =>
      mapa.url.includes('{z}') &&
      mapa.url.includes('{x}') &&
      (mapa.url.includes('{y}') || mapa.url.includes('{-y}'))
  ),
  'Todas las URLs de MAPAS_BASE incluyen {z}, {x} e {y} (o {-y} para TMS)'
);

const argenmap = MAPAS_BASE.find((mapa) => mapa.id === 'argenmap');
assert(
  argenmap !== undefined && argenmap.url.includes('capabaseargenmap'),
  'Argenmap usa la capa base oficial del IGN'
);

assert(
  MAPAS_BASE.every((mapa) => mapa.attribution.trim().length > 0),
  'Todos los mapas base declaran atribución (aunque el control de Leaflet esté apagado)'
);

/* 6. Capas WMS y rango de opacidad ---------------------------------------- */
assert(
  OPACIDAD_WMS_MIN === 0 && OPACIDAD_WMS_MAX === 100,
  'El rango de opacidad WMS es 0–100%'
);

assert(
  new Set(CAPAS_WMS.map((capa) => capa.id)).size === CAPAS_WMS.length,
  'CAPAS_WMS declara ids únicos'
);

assert(
  CAPAS_WMS.every(
    (capa) => capa.opacidadInicial >= OPACIDAD_WMS_MIN && capa.opacidadInicial <= OPACIDAD_WMS_MAX
  ),
  'Las opacidades iniciales de las capas WMS caen dentro del rango 0–100%'
);

assert(
  CAPAS_WMS.every((capa) => {
    const estado = CAPAS_WMS_INICIALES[capa.id];
    return (
      estado.opacidad >= OPACIDAD_WMS_MIN &&
      estado.opacidad <= OPACIDAD_WMS_MAX &&
      estado.opacidad === capa.opacidadInicial &&
      estado.activa === false
    );
  }),
  'El estado inicial del WMS arranca oculto y con la opacidad calibrada en la constante'
);

assert(
  CAPAS_WMS.every((capa) => capa.params.layers.trim().length > 0) &&
    CAPAS_WMS.every((capa) => capa.params.transparent && capa.params.version === '1.1.1'),
  'Las capas WMS declaran layers, transparencia y versión 1.1.1'
);

runner.imprimirResumen();
