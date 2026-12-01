import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LimiteFeatureCollectionSchema,
  LocalidadesFeatureCollectionSchema,
  ZonasFeatureCollectionSchema,
  type FeatureLimite,
  type FeatureLocalidad,
  type FeatureZona,
} from '../schemas/geojson.schema.js';
import { ZONA_INFO } from '../constants/zonas.js';
import { buscarLocalidadOficial } from '../constants/localidades.js';

/* ==========================================================================
   VALIDACIÓN OFFLINE DE CAPAS GEOJSON (CARD-GEO-08)
   No importa geojson.service.ts porque ese módulo usa ?raw (Vite).
   ========================================================================== */

const __dirname = dirname(fileURLToPath(import.meta.url));

const BBOX_TRES_DE_FEBRERO = {
  minLng: -58.68,
  maxLng: -58.46,
  minLat: -34.67,
  maxLat: -34.52,
} as const;

const CANTIDAD_ZONAS_2020 = 10;
const CANTIDAD_SECTORES_RC = 2;
const CANTIDAD_LIMITES = 1;
const CANTIDAD_LOCALIDADES = 15;

let totalTests = 0;
let testsPasados = 0;

function assert(condicion: boolean, nombre: string, detalle?: string): void {
  totalTests++;
  if (condicion) {
    testsPasados++;
    console.log(`  ✅ [PASS] ${nombre}`);
    if (detalle) {
      console.log(`     └─ ${detalle}`);
    }
  } else {
    console.error(`  ❌ [FAIL] ${nombre}`);
    if (detalle) {
      console.error(`     └─ DETALLE: ${detalle}`);
    }
  }
}

function resolverDirectorioGeoJSON(): string {
  const candidatos = [
    resolve(__dirname, '../../../data/geojson'),
    resolve(process.cwd(), 'data/geojson'),
    resolve(process.cwd(), '../data/geojson'),
  ];

  for (const candidato of candidatos) {
    if (existsSync(resolve(candidato, 'limite-partido-3f.geojson'))) {
      return candidato;
    }
  }

  console.error(`No se encontró /data/geojson. Rutas verificadas: ${candidatos.join(', ')}`);
  process.exit(1);
}

function leerJson(ruta: string): unknown {
  return JSON.parse(readFileSync(ruta, 'utf-8')) as unknown;
}

function posicionesDe(feature: FeatureZona | FeatureLimite | FeatureLocalidad): Array<[number, number]> {
  if (feature.geometry.type === 'MultiPolygon') {
    return feature.geometry.coordinates.flat(2);
  }

  return feature.geometry.coordinates.flat();
}

function anilloCerrado(feature: FeatureZona | FeatureLimite): boolean {
  const anillos =
    feature.geometry.type === 'MultiPolygon'
      ? feature.geometry.coordinates.flat()
      : feature.geometry.coordinates;

  return anillos.every((anillo) => {
    const primero = anillo[0];
    const ultimo = anillo[anillo.length - 1];
    return primero[0] === ultimo[0] && primero[1] === ultimo[1];
  });
}

function dentroDelBbox(feature: FeatureZona | FeatureLimite | FeatureLocalidad): boolean {
  return posicionesDe(feature).every(
    ([lng, lat]) =>
      lng >= BBOX_TRES_DE_FEBRERO.minLng &&
      lng <= BBOX_TRES_DE_FEBRERO.maxLng &&
      lat >= BBOX_TRES_DE_FEBRERO.minLat &&
      lat <= BBOX_TRES_DE_FEBRERO.maxLat
  );
}

function multiPoligonoCompleto(feature: FeatureLocalidad): boolean {
  return (
    feature.geometry.type === 'MultiPolygon' &&
    feature.geometry.coordinates.length > 0 &&
    feature.geometry.coordinates.every(
      (poligono) => poligono.length > 0 && poligono.every((anillo) => anillo.length >= 4)
    )
  );
}

console.log('🧪 ========================================================');
console.log('   VALIDACIÓN DE CAPAS GEOJSON (CARD-GEO-08)');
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
const limiteParse = LimiteFeatureCollectionSchema.safeParse(
  leerJson(resolve(geoDir, 'limite-partido-3f.geojson'))
);
const localidadesParse = LocalidadesFeatureCollectionSchema.safeParse(
  leerJson(resolve(geoDir, 'localidades.geojson'))
);

assert(zonificacionParse.success, 'zonificacion-2020.geojson cumple el esquema Zod');
assert(buenAyreParse.success, 'buen-ayre-uf12.geojson cumple el esquema Zod');
assert(limiteParse.success, 'limite-partido-3f.geojson cumple el esquema Zod');
assert(localidadesParse.success, 'localidades.geojson cumple el esquema Zod');

if (!zonificacionParse.success || !buenAyreParse.success || !limiteParse.success || !localidadesParse.success) {
  console.error('\n❌ No se puede continuar: hay archivos con errores de esquema.\n');
  process.exit(1);
}

const zonas2020 = zonificacionParse.data.features;
const sectoresRC = buenAyreParse.data.features;
const limites = limiteParse.data.features;
const localidades = localidadesParse.data.features;
const zonas = [...zonas2020, ...sectoresRC];

assert(
  zonas2020.length === CANTIDAD_ZONAS_2020,
  `zonificacion-2020.geojson contiene ${CANTIDAD_ZONAS_2020} zonas`,
  `Encontradas: ${zonas2020.length}`
);
assert(
  sectoresRC.length === CANTIDAD_SECTORES_RC,
  `buen-ayre-uf12.geojson contiene ${CANTIDAD_SECTORES_RC} sectores RC`,
  `Encontrados: ${sectoresRC.length}`
);
assert(
  limites.length === CANTIDAD_LIMITES,
  `limite-partido-3f.geojson contiene ${CANTIDAD_LIMITES} perímetro`,
  `Encontrados: ${limites.length}`
);
assert(
  localidades.length === CANTIDAD_LOCALIDADES,
  `localidades.geojson contiene ${CANTIDAD_LOCALIDADES} localidades`,
  `Encontradas: ${localidades.length}`
);

const codigos = zonas.map((zona) => zona.properties.codigo);
const codigosUnicos = new Set(codigos);
assert(
  codigosUnicos.size === codigos.length,
  'Los códigos de zona son únicos',
  `Códigos: ${codigos.join(', ')}`
);

assert(
  [...zonas, ...limites].every(anilloCerrado),
  'Todos los anillos de los polígonos están cerrados'
);

assert(
  [...zonas, ...limites].every(dentroDelBbox),
  'Todas las coordenadas caen dentro del bounding box de Tres de Febrero'
);

const coloresAlineados = zonas.every(
  (zona) => zona.properties.color === ZONA_INFO[zona.properties.codigo].color
);
assert(
  coloresAlineados,
  'Los colores de /data/geojson coinciden con constants/zonas.ts',
  'Detecta drift entre la fuente de verdad y ZONA_INFO'
);

const rcAptos = sectoresRC.every((zona) => zona.properties.aptoLogistica === true);
assert(rcAptos, 'Los sectores RC están marcados como aptos para logística');

const superficieValida = limites.every((limite) => limite.properties.superficieKm2 > 0);
assert(superficieValida, 'El límite del partido declara una superficie positiva');

assert(
  localidades.every(multiPoligonoCompleto),
  'Todas las localidades son MultiPolygon con anillos no vacíos'
);

const localidadesIdentificadas = localidades.every(
  (localidad) =>
    localidad.properties.nombre.trim().length > 0 &&
    /^\d{8}$/.test(localidad.properties.cod_loc)
);
assert(
  localidadesIdentificadas,
  'Cada localidad declara nombre y código INDEC de 8 dígitos'
);

const nombresLocalidades = new Set(localidades.map((localidad) => localidad.properties.nombre));
assert(
  nombresLocalidades.size === localidades.length,
  'Los nombres de las localidades son únicos',
  `Nombres: ${[...nombresLocalidades].join(', ')}`
);

const localidadesEnCatalogo = localidades.every(
  (localidad) => buscarLocalidadOficial(localidad.properties.nombre) !== undefined
);
assert(
  localidadesEnCatalogo,
  'Todas las localidades del GeoJSON pertenecen al catálogo oficial 3F (incluye alias)',
  'Integración con frontend/src/constants/localidades.ts (CARD-UI-09)'
);

assert(
  localidades.every(dentroDelBbox),
  'Todas las coordenadas de las localidades caen dentro del bounding box de Tres de Febrero'
);

console.log('\n========================================================');
console.log(`🎉 RESUMEN: ${testsPasados}/${totalTests} VALIDACIONES EXITOSAS`);
console.log('========================================================\n');

process.exit(testsPasados === totalTests ? 0 : 1);
