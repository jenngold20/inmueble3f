import type { Server } from 'node:http';
import { createApp } from '../app.js';
import {
  detectarLocalidadOficial,
  resolverLocalidadDesdeUbicacion,
} from '../constants/localidades.js';
import { estaEnTresDeFebrero } from '../services/geo.service.js';
import {
  limpiarCacheImagenes,
  obtenerImagenProxiada,
} from '../services/imagen-proxy.service.js';
import { esUrlImagenPermitida } from '../schemas/inmuebles.schema.js';
import { AppError, NotFoundError } from '../types/errors.js';
import { TestRunner } from './test-helpers.js';

async function main(): Promise<void> {
  console.log('🧪 ========================================================');
  console.log('   SUITE DE PRUEBAS: FILTRO 3F Y PROXY IMÁGENES (CARD-ING-05)');
  console.log('   Plataforma Inmobiliaria Tres de Febrero');
  console.log('========================================================\n');

  const runner = new TestRunner('CARD-ING-05');
  const assert = (cond: boolean, mensaje: string, detalle?: string) =>
    runner.assert(cond, mensaje, detalle);

  // --------------------------------------------------------------------------
  // 1. Detección estricta de localidades de Tres de Febrero
  // --------------------------------------------------------------------------
  console.log('1️⃣ Validando filtro territorial de localidades:');

  assert(
    resolverLocalidadDesdeUbicacion({ direccion: 'Formosa 2600, Ramos Mejía' }) === null,
    'Descarta "Formosa 2600, Ramos Mejía"'
  );
  assert(
    resolverLocalidadDesdeUbicacion({ direccion: 'Yerbal 300, Ramos Mejía' }) === null,
    'Descarta "Yerbal 300, Ramos Mejía"'
  );
  assert(
    resolverLocalidadDesdeUbicacion({ direccion: 'Calle Caseros 500, Ramos Mejía' }) === null,
    'Descarta "Calle Caseros 500, Ramos Mejía" aunque la calle se llame Caseros'
  );
  assert(
    resolverLocalidadDesdeUbicacion({ direccion: 'Sáenz Peña 1200, San Martín' }) === null,
    'Descarta "Sáenz Peña 1200, San Martín" aunque la calle se llame Sáenz Peña'
  );
  assert(
    resolverLocalidadDesdeUbicacion({ direccion: 'Calle Falsa 100, El Palomar' }) === null,
    'No confunde "El Palomar" con "Ciudad Jardín Lomas del Palomar"'
  );

  const avSanMartin = resolverLocalidadDesdeUbicacion({
    direccion: 'AV. SAN MARTIN 1200, Piso 2, Caseros',
  });
  assert(
    avSanMartin?.nombreOficial === 'Caseros',
    'Conserva "AV. SAN MARTIN 1200, Piso 2, Caseros" sin falso positivo por "San Martín"'
  );

  const remedios = detectarLocalidadOficial('Remedios de Escalada');
  assert(
    remedios?.nombreOficial === 'Remedios de Escalada de San Martín',
    'Resuelve alias "Remedios de Escalada" a "Remedios de Escalada de San Martín"'
  );

  const onceSept = detectarLocalidadOficial('11 de Septiembre');
  assert(
    onceSept?.nombreOficial === 'Once de Septiembre',
    'Resuelve alias "11 de Septiembre" a "Once de Septiembre"'
  );

  const podesta = resolverLocalidadDesdeUbicacion({
    direccion: 'Sgto. Díaz 8194, B1657 Pablo Podestá, Provincia de Buenos Aires , Pablo Podesta',
  });
  assert(
    podesta?.nombreOficial === 'Pablo Podestá',
    'Resuelve direcciones largas con provincia y localidad repetida'
  );

  const cercaRamos = resolverLocalidadDesdeUbicacion({
    direccion: 'Teodoro Plaza 3400, Ciudadela',
    titulo: 'Galpón en Ciudadela a 4 cuadras de Ramos Mejía',
  });
  assert(
    cercaRamos?.nombreOficial === 'Ciudadela',
    'Conserva inmueble en Ciudadela aunque el título mencione cercanía con Ramos Mejía'
  );

  // Coordenadas usadas en PERF de test-ingesta.ts dentro de 3F
  assert(
    estaEnTresDeFebrero(-34.5823, -58.5804) && estaEnTresDeFebrero(-34.5778, -58.5804),
    'Coordenadas PERF de test-ingesta caen dentro de limite-partido-3f.geojson'
  );

  // --------------------------------------------------------------------------
  // 2. Allowlist SSRF del proxy de imágenes
  // --------------------------------------------------------------------------
  console.log('\n2️⃣ Validando allowlist SSRF y proxy de imágenes:');

  assert(
    esUrlImagenPermitida(
      'https://www.argenprop.com/static-content/76543602/923ac3d5-7456-4bfd-a9ee-df42f83604bf_u_small.jpg'
    ) === true,
    'Permite URL HTTPS oficial de static-content de Argenprop'
  );
  assert(
    esUrlImagenPermitida('http://169.254.169.254/latest/meta-data/') === false,
    'Bloquea IP de metadata (SSRF)'
  );
  assert(
    esUrlImagenPermitida('https://evil.com/imagen.jpg') === false,
    'Bloquea dominio externo no autorizado'
  );
  assert(
    esUrlImagenPermitida('http://www.argenprop.com/static-content/1/a.jpg') === false,
    'Bloquea protocolo HTTP no seguro'
  );

  // --------------------------------------------------------------------------
  // 3. Servicio de proxy con caché LRU y validación de respuestas
  // --------------------------------------------------------------------------
  limpiarCacheImagenes();
  let llamadosFetcher = 0;
  const mockFetcherOk: typeof fetch = async () => {
    llamadosFetcher++;
    return new Response(new Uint8Array([0x52, 0x49, 0x46, 0x46]), {
      status: 200,
      headers: { 'content-type': 'image/webp' },
    });
  };

  const urlPrueba = 'https://www.argenprop.com/static-content/123/test_u_small.jpg';
  const primera = await obtenerImagenProxiada(urlPrueba, mockFetcherOk);
  const segunda = await obtenerImagenProxiada(urlPrueba, mockFetcherOk);

  assert(
    primera.cacheHit === false &&
      segunda.cacheHit === true &&
      llamadosFetcher === 1 &&
      segunda.contentType === 'image/webp',
    'Cachea en memoria: primer pedido MISS y segundo HIT sin re-fetchear'
  );

  // Rechazo de respuesta no-imagen (simula challenge/error ORB)
  limpiarCacheImagenes();
  let falloMime = false;
  try {
    await obtenerImagenProxiada('https://www.argenprop.com/static-content/123/html.jpg', async () => {
      return new Response('<html>blocked</html>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' },
      });
    });
  } catch (err) {
    falloMime = err instanceof AppError && err.code === 'INVALID_IMAGE_CONTENT_TYPE';
  }
  assert(falloMime, 'Rechaza respuestas HTML/no-imagen con INVALID_IMAGE_CONTENT_TYPE');

  // Rechazo de redirección a dominio externo
  let falloRedirect = false;
  try {
    await obtenerImagenProxiada('https://www.argenprop.com/static-content/123/redir.jpg', async () => {
      return new Response(null, {
        status: 302,
        headers: { location: 'https://evil.com/payload.png' },
      });
    });
  } catch (err) {
    falloRedirect = err instanceof AppError && err.code === 'UNSAFE_IMAGE_REDIRECT';
  }
  assert(falloRedirect, 'Bloquea redirecciones hacia dominios fuera de allowlist');

  // Manejo de 404
  let fallo404 = false;
  try {
    await obtenerImagenProxiada('https://www.argenprop.com/static-content/123/404.jpg', async () => {
      return new Response('{"title":"Not Found"}', {
        status: 404,
        headers: { 'content-type': 'application/problem+json' },
      });
    });
  } catch (err) {
    fallo404 = err instanceof NotFoundError;
  }
  assert(fallo404, 'Devuelve NotFoundError (404) cuando la imagen remota no existe');

  // --------------------------------------------------------------------------
  // 4. Validación HTTP del endpoint GET /api/inmuebles/imagen
  // --------------------------------------------------------------------------
  console.log('\n3️⃣ Validando endpoint HTTP GET /api/inmuebles/imagen:');
  const app = createApp();
  const server: Server = await new Promise((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });

  try {
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('No se pudo obtener el puerto efímero del servidor');
    }
    const baseUrl = `http://127.0.0.1:${address.port}`;

    const resSinUrl = await fetch(`${baseUrl}/api/inmuebles/imagen`);
    assert(resSinUrl.status === 400, `Sin parámetro url devuelve 400 (obtenido: ${resSinUrl.status})`);

    const resDominioProhibido = await fetch(
      `${baseUrl}/api/inmuebles/imagen?url=${encodeURIComponent('https://evil.com/foto.jpg')}`
    );
    assert(
      resDominioProhibido.status === 400,
      `Dominio fuera de allowlist devuelve 400 (obtenido: ${resDominioProhibido.status})`
    );
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }

  runner.imprimirResumen();
}

main().catch((err) => {
  console.error('❌ Error fatal en test-ing05:', err);
  process.exit(1);
});
