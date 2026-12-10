import type { Server } from 'node:http';
import { createApp } from '../app.js';
import { DatosCatastralesSchema } from '../schemas/catastro.schema.js';
import {
  consultarParcelaPorCoordenada,
  limpiarCacheCatastro,
  obtenerDatosCatastralesSiAplica,
} from '../services/catastro.service.js';
import { BusinessRuleError } from '../types/errors.js';
import { CacheLRU } from '../utils/cache-lru.js';
import { leerBooleano, leerNumero, leerTexto } from '../utils/parse.js';
import { TestRunner } from './test-helpers.js';

const CASEROS_CENTRO = { lat: -34.6061, lng: -58.5645 };
const RAMOS_MEJIA = { lat: -34.65, lng: -58.565 };

const POLIGONO_VECINO = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [-58.5642, -34.6062],
      [-58.5640, -34.6062],
      [-58.5640, -34.6060],
      [-58.5642, -34.6060],
      [-58.5642, -34.6062],
    ],
  ],
};

const POLIGONO_EXACTO = {
  type: 'Polygon' as const,
  coordinates: [
    [
      [-58.5647, -34.6063],
      [-58.5643, -34.6063],
      [-58.5643, -34.6059],
      [-58.5647, -34.6059],
      [-58.5647, -34.6063],
    ],
  ],
};

async function main(): Promise<void> {
  console.log('🧪 ========================================================');
  console.log('   SUITE DE PRUEBAS: ADAPTADOR CATASTRAL WFS (CARD-GEO-09)');
  console.log('   Plataforma Inmobiliaria Tres de Febrero');
  console.log('========================================================\n');

  const runner = new TestRunner('Adaptador Catastral (CARD-GEO-09)');
  const assert = (cond: boolean, mensaje: string, detalle?: string) =>
    runner.assert(cond, mensaje, detalle);

  // --------------------------------------------------------------------------
  // 1. Mapeo completo + desambiguación Turf cuando BBOX devuelve varias parcelas
  // --------------------------------------------------------------------------
  console.log('1️⃣ Mapeo WFS y selección exacta con Turf.js:');
  limpiarCacheCatastro();

  let llamadosWfs = 0;
  const fetcherMultiParcela: typeof fetch = async () => {
    llamadosWfs++;
    return new Response(
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: POLIGONO_VECINO,
            properties: { PDA: '117000001', zona: 'R2A' },
          },
          {
            type: 'Feature',
            geometry: POLIGONO_EXACTO,
            properties: {
              PDA: '117034178',
              CCA: '117040N0000000000000000000000058000000600B',
              zona: 'C1',
              zona_cpu: 'C1',
              subzona: '',
              macrozona: 'Desarrollo Prioritario',
              usos: 'C',
              c2: 1,
              fos: 0.78,
              fot: 3.9,
              h_max: 18,
              ARA1: 281.71,
            },
          },
        ],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };

  const resExacta = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    { fetcher: fetcherMultiParcela }
  );

  assert(
    DatosCatastralesSchema.safeParse(resExacta).success,
    'Respuesta cumple estrictamente DatosCatastralesSchema'
  );
  assert(
    resExacta.partidaArba === '117034178' && resExacta.precision === 'exacta',
    'Desambigua por Turf.js y elige la parcela exacta en lugar de features[0]',
    `PDA=${resExacta.partidaArba}, precision=${resExacta.precision}`
  );
  assert(
    resExacta.zonaVigente === 'C1' &&
      resExacta.enCorredorC2 === true &&
      resExacta.fos === 0.78 &&
      resExacta.fot === 3.9 &&
      resExacta.superficieParcelaM2 === 281.71 &&
      resExacta.fuente === 'geoportal_wfs' &&
      resExacta.avisoOrientativo.length > 0,
    'Mapea correctamente zona, c2, FOS, FOT, superficie de parcela y aviso orientativo'
  );
  assert(
    resExacta.nomenclaturaLegible ===
      'Circunscripción 4 · Sección N · Manzana 58 · Parcela 6B',
    'Deriva nomenclatura legible desde CCA cuando el WFS no incluye campos desglosados',
    `obtenido=${resExacta.nomenclaturaLegible}`
  );

  // Nomenclatura legible desde campos desglosados oficiales del WFS (circ, sec, fra, manz, parc)
  limpiarCacheCatastro();
  const resDesglosada = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    {
      fetcher: async () =>
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: POLIGONO_EXACTO,
                properties: {
                  PDA: '117008639',
                  CCA: '117040N0000000000000000000000076000001300A',
                  circ: 4,
                  sec: 'N',
                  fra: null,
                  fra_l: '',
                  manz: 76,
                  manz_l: '',
                  parc: 13,
                  parc_l: 'A',
                  zona: 'C1',
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        ),
    }
  );
  assert(
    resDesglosada.nomenclaturaLegible ===
      'Circunscripción 4 · Sección N · Manzana 76 · Parcela 13A',
    'Construye nomenclatura legible desde circ/sec/manz/parc desglosados del WFS',
    `obtenido=${resDesglosada.nomenclaturaLegible}`
  );

  // Segunda consulta misma coordenada -> debe salir de caché sin re-llamar
  limpiarCacheCatastro();
  llamadosWfs = 0;
  await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    { fetcher: fetcherMultiParcela }
  );
  const resCache = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    { fetcher: fetcherMultiParcela }
  );
  assert(
    llamadosWfs === 1 && resCache.partidaArba === '117034178',
    'Segunda consulta a la misma coordenada se resuelve desde caché en memoria'
  );

  // --------------------------------------------------------------------------
  // 2. Precisión aproximada cuando el punto cae en vereda fuera del polígono
  // --------------------------------------------------------------------------
  console.log('\n2️⃣ Precisión aproximada y fallbacks resilientes:');
  limpiarCacheCatastro();

  const resAprox = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    {
      fetcher: async () =>
        new Response(
          JSON.stringify({
            type: 'FeatureCollection',
            features: [
              {
                type: 'Feature',
                geometry: POLIGONO_VECINO,
                properties: { PDA: '117000099', zona: 'C1', c2: 0 },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        ),
    }
  );
  assert(
    resAprox.partidaArba === '117000099' &&
      resAprox.precision === 'aproximada' &&
      resAprox.enCorredorC2 === false,
    'Si el punto cae fuera del polígono en BBOX, toma parcela cercana con precision=aproximada'
  );

  // Fallback ante HTTP 500
  limpiarCacheCatastro();
  const resFallback500 = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    {
      fetcher: async () => new Response('Internal Error', { status: 500 }),
    }
  );
  assert(
    resFallback500.fuente === 'fallback_geojson' &&
      resFallback500.zonaVigente === 'C1' &&
      resFallback500.partidaArba === null,
    'Ante HTTP 500 del Geoportal cae limpiamente a fallback_geojson (Turf.js)'
  );

  // Fallback ante timeout / error de red (y el fallback no queda cacheado)
  let llamadosPostFallback = 0;
  const resFallbackTimeout = await consultarParcelaPorCoordenada(
    CASEROS_CENTRO.lat,
    CASEROS_CENTRO.lng,
    {
      fetcher: async () => {
        llamadosPostFallback++;
        const err = new Error('Timeout');
        err.name = 'AbortError';
        throw err;
      },
    }
  );
  assert(
    llamadosPostFallback === 1 && resFallbackTimeout.fuente === 'fallback_geojson',
    'Ante AbortError (timeout) responde con fallback_geojson sin cachear el error'
  );

  // --------------------------------------------------------------------------
  // 3. Rechazo de coordenadas fuera de Tres de Febrero
  // --------------------------------------------------------------------------
  console.log('\n3️⃣ Validación territorial y endpoint HTTP /api/catastro/parcela:');
  let falloFueraPartido = false;
  try {
    await consultarParcelaPorCoordenada(RAMOS_MEJIA.lat, RAMOS_MEJIA.lng);
  } catch (err) {
    falloFueraPartido = err instanceof BusinessRuleError && err.statusCode === 422;
  }
  assert(falloFueraPartido, 'Coordenadas fuera de 3F lanzan BusinessRuleError (422)');

  const resSeguroFuera = await obtenerDatosCatastralesSiAplica(
    RAMOS_MEJIA.lat,
    RAMOS_MEJIA.lng
  );
  assert(
    resSeguroFuera === null,
    'obtenerDatosCatastralesSiAplica devuelve null de forma segura fuera de 3F'
  );

  // --------------------------------------------------------------------------
  // 4. Smoke HTTP del endpoint GET /api/catastro/parcela
  // --------------------------------------------------------------------------
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo obtener puerto efímero');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const resSinParams = await fetch(`${baseUrl}/api/catastro/parcela`);
    assert(
      resSinParams.status === 400,
      `GET /api/catastro/parcela sin parámetros devuelve 400 (obtenido: ${resSinParams.status})`
    );

    const resInvalido = await fetch(`${baseUrl}/api/catastro/parcela?lat=abc&lng=-58.56`);
    assert(
      resInvalido.status === 400,
      `GET /api/catastro/parcela con lat no numérica devuelve 400 (obtenido: ${resInvalido.status})`
    );

    const resFuera = await fetch(
      `${baseUrl}/api/catastro/parcela?lat=${RAMOS_MEJIA.lat}&lng=${RAMOS_MEJIA.lng}`
    );
    assert(
      resFuera.status === 422,
      `GET /api/catastro/parcela fuera de 3F devuelve 422 (obtenido: ${resFuera.status})`
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  // --------------------------------------------------------------------------
  // 5. Utilidades compartidas (CacheLRU y parse defensivo)
  // --------------------------------------------------------------------------
  console.log('\n4️⃣ Utilidades CacheLRU y parse defensivo:');
  const cache = new CacheLRU<string | null>(2, 60_000);
  cache.set('k1', null);
  cache.set('k2', 'v2');
  assert(
    cache.get('k1') === null && cache.get('inexistente') === undefined,
    'CacheLRU distingue null cacheado de clave ausente (undefined)'
  );
  // k1 fue accedida recién, por lo que k2 pasa a ser la menos usada y debe evictarse al insertar k3
  cache.set('k3', 'v3');
  assert(
    cache.get('k1') === null && cache.get('k2') === undefined && cache.get('k3') === 'v3',
    'CacheLRU evicta la entrada menos usada recientemente al superar maxSize'
  );

  assert(
    leerTexto('  C1 ') === 'C1' && leerTexto('   ') === null && leerTexto(123) === '123',
    'leerTexto limpia espacios, descarta vacíos y convierte números finitos'
  );
  assert(
    leerNumero('0,78') === 0.78 && leerNumero(3.9) === 3.9 && leerNumero('abc') === null,
    'leerNumero soporta coma decimal, números finitos y rechaza NaN/texto inválido'
  );
  assert(
    leerBooleano(1) === true &&
      leerBooleano('sí') === true &&
      leerBooleano(0) === false &&
      leerBooleano('false') === false &&
      leerBooleano('otro') === null,
    'leerBooleano normaliza 1/0/true/false/sí/no sin falsos positivos'
  );

  runner.imprimirResumen();
}

main().catch((err) => {
  console.error('❌ Error fatal en test-catastro:', err);
  process.exit(1);
});
