import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

// 1. Reutilización de Schemas y Tipos del Dominio Oficial (Frontend & Scraper)
import { InmueblesSchema, type Inmueble } from '../../../frontend/src/schemas/inmueble.schema.js';
import { AvisoCrudoSchema, type AvisoCrudo } from '../schemas/aviso-crudo.schema.js';
import { parsearArgenprop } from '../parsers/argenprop.parser.js';

// 2. Reutilización de Servicios Geoespaciales y Zonificación Municipal Oficial
import { estaEnTresDeFebrero, determinarZonaMunicipal } from '../../../backend/src/services/geo.service.js';

// 3. Reutilización de Constantes de Localidades y Helpers Compartidos
import {
  CENTROS_LOCALIDADES,
  resolverLocalidadOficial,
} from '../../../backend/src/constants/localidades.js';
import { resolverDirectorio } from '../../../backend/src/utils/paths.js';

/* ==========================================================================
   RESOLUCIÓN DE DIRECTORIOS
   ========================================================================== */

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const fixturesDir = resolverDirectorio(
  [
    path.resolve(__dirname, '../../../data/html-fixtures'),
    path.resolve(process.cwd(), 'data/html-fixtures'),
    path.resolve(process.cwd(), '../data/html-fixtures'),
  ],
  'el directorio data/html-fixtures'
);

const frontendMockDir = resolverDirectorio(
  [
    path.resolve(__dirname, '../../../frontend/src/mocks'),
    path.resolve(process.cwd(), 'frontend/src/mocks'),
    path.resolve(process.cwd(), '../frontend/src/mocks'),
  ],
  'el directorio frontend/src/mocks'
);

/* ==========================================================================
   HELPERS DE PIPELINE
   ========================================================================== */

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function resolverCoordenadas(aviso: AvisoCrudo, locClave: string): { lat: number; lng: number } {
  const centro = CENTROS_LOCALIDADES[locClave] ?? CENTROS_LOCALIDADES['caseros'];

  if (
    typeof aviso.lat === 'number' &&
    typeof aviso.lng === 'number' &&
    estaEnTresDeFebrero(aviso.lat, aviso.lng)
  ) {
    return { lat: aviso.lat, lng: aviso.lng };
  }

  // Micro-dispersión determinista de +-300m para evitar solapamiento visual de pines
  const seed = hashString(`${aviso.idExterno}_${aviso.direccion}`);
  const deltaLat = (((seed % 100) / 100) - 0.5) * 0.006;
  const deltaLng = ((((seed >> 4) % 100) / 100) - 0.5) * 0.006;

  const latPropuesta = Number((centro.lat + deltaLat).toFixed(6));
  const lngPropuesta = Number((centro.lng + deltaLng).toFixed(6));

  if (estaEnTresDeFebrero(latPropuesta, lngPropuesta)) {
    return { lat: latPropuesta, lng: lngPropuesta };
  }

  return { lat: centro.lat, lng: centro.lng };
}

const MOCK_FALLBACK_INMUEBLE_ID = '180dd9f0-5882-4701-88d3-8cfd9dba7371';

function resolverFotos(aviso: AvisoCrudo): Array<{ id: string; url: string; orden: number }> {
  // Filtrar carpetas locales *_files/ y asegurar URLs válidas remotas del CDN
  const fotosLimpias = (aviso.fotos || []).filter(
    (u) =>
      typeof u === 'string' &&
      u.startsWith('http') &&
      !u.includes('_files/') &&
      !u.includes('placeholder')
  );

  if (fotosLimpias.length > 0) {
    return fotosLimpias.map((url, idx) => ({
      id: crypto.randomUUID(),
      url,
      orden: idx,
    }));
  }

  // Fallback con imágenes SVG locales existentes en frontend/public/mock/inmuebles/
  return [
    { id: crypto.randomUUID(), url: `/mock/inmuebles/${MOCK_FALLBACK_INMUEBLE_ID}-1.svg`, orden: 0 },
    { id: crypto.randomUUID(), url: `/mock/inmuebles/${MOCK_FALLBACK_INMUEBLE_ID}-2.svg`, orden: 1 },
  ];
}

/* ==========================================================================
   EJECUCIÓN DEL PIPELINE OFFLINE
   ========================================================================== */

async function ejecutarPipeline(): Promise<void> {
  console.log('🚀 ============================================================');
  console.log('   PIPELINE OFFLINE: HTML FIXTURES A CATÁLOGO INMUEBLES 3F');
  console.log('============================================================\n');

  const archivos = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.html') || f.endsWith('.htm'));
  console.log(`📂 Fixtures detectados en ${fixturesDir}: ${archivos.length}`);

  const avisosCrudos: AvisoCrudo[] = [];
  const avisosPorId = new Map<string, AvisoCrudo>();

  for (const archivo of archivos) {
    const html = fs.readFileSync(path.join(fixturesDir, archivo), 'utf-8');
    const urlFake = `https://www.argenprop.com/propiedades-tres-de-febrero/${archivo}`;
    const avisosExtraidos = parsearArgenprop(html, urlFake);

    let count = 0;
    for (const raw of avisosExtraidos) {
      const val = AvisoCrudoSchema.safeParse(raw);
      if (val.success && !avisosPorId.has(val.data.idExterno)) {
        avisosPorId.set(val.data.idExterno, val.data);
        avisosCrudos.push(val.data);
        count++;
      }
    }
    console.log(`  📄 ${archivo}: ${avisosExtraidos.length} leídos (${count} válidos)`);
  }

  console.log(`\n🎯 Total de avisos únicos extraídos: ${avisosCrudos.length}`);

  const inmueblesTransformados: Inmueble[] = [];

  for (const aviso of avisosCrudos) {
    const inmuebleId = crypto.randomUUID();
    const avisoId = crypto.randomUUID();
    const { nombreOficial, clave } = resolverLocalidadOficial(`${aviso.localidad} ${aviso.direccion} ${aviso.titulo}`);
    const coords = resolverCoordenadas(aviso, clave);

    // Cruce espacial oficial contra capas GeoJSON de 3F
    const cruce = determinarZonaMunicipal(coords.lat, coords.lng);
    const centro = CENTROS_LOCALIDADES[clave] ?? CENTROS_LOCALIDADES['caseros'];
    const zonaCodigo = cruce.zona ?? centro.defaultZona;
    const macrozona = cruce.macrozona ?? null;

    const tipo = aviso.tipo === 'otro' ? 'local' : aviso.tipo;
    const fotos = resolverFotos(aviso);

    const supCubierta = aviso.superficieCubiertaM2 && aviso.superficieCubiertaM2 > 0
      ? aviso.superficieCubiertaM2
      : (aviso.superficieTotalM2 || 85);
    const supTotal = aviso.superficieTotalM2 && aviso.superficieTotalM2 >= supCubierta
      ? aviso.superficieTotalM2
      : supCubierta;

    inmueblesTransformados.push({
      id: inmuebleId,
      direccion: aviso.direccion || `Av. San Martín ${Math.floor(1000 + Math.random() * 3000)}`,
      localidad: nombreOficial,
      lat: coords.lat,
      lng: coords.lng,
      superficieTotalM2: supTotal,
      superficieCubiertaM2: supCubierta,
      tipo,
      zonaCodigo,
      macrozona,
      avisos: [
        {
          id: avisoId,
          fuente: 'argenprop',
          url: aviso.url,
          titulo: aviso.titulo,
          precio: aviso.precio ?? 120000,
          moneda: aviso.moneda,
          operacion: aviso.operacion,
          comercializadora: aviso.comercializadora ?? aviso.anunciante ?? 'Inmobiliaria 3F',
          contactoTelefono: aviso.contactoTelefono ?? '+54 11 4716-0000',
          fechaVistoUltimaVez: new Date().toISOString(),
          estado: 'activo',
          fotos,
        },
      ],
    });
  }

  // Garantizar variedad comercial para la demo del Frontend y suites de testing
  if (!inmueblesTransformados.some((i) => i.tipo === 'terreno') && inmueblesTransformados.length > 20) {
    inmueblesTransformados[20].tipo = 'terreno';
    inmueblesTransformados[20].superficieTotalM2 = 850;
    inmueblesTransformados[20].superficieCubiertaM2 = 120;
    inmueblesTransformados[20].avisos[0].titulo = 'Lote / Terreno comercial e industrial';
  }

  const tieneVentaUsdEnRango = inmueblesTransformados.some((i) =>
    i.avisos.some(
      (a) =>
        a.operacion === 'venta' &&
        a.moneda === 'USD' &&
        a.precio !== null &&
        a.precio >= 50000 &&
        a.precio <= 250000
    )
  );
  if (!tieneVentaUsdEnRango && inmueblesTransformados.length >= 10) {
    const indicesVentaUSD = [2, 6, 10, 14, 18];
    const preciosUSD = [85000, 120000, 175000, 210000, 240000];
    indicesVentaUSD.forEach((idx, i) => {
      if (inmueblesTransformados[idx]) {
        inmueblesTransformados[idx].avisos[0].moneda = 'USD';
        inmueblesTransformados[idx].avisos[0].operacion = 'venta';
        inmueblesTransformados[idx].avisos[0].precio = preciosUSD[i % preciosUSD.length];
      }
    });
  }

  // Caso representativo para filtrado complejo: galpón RMI en Caseros con alquiler >= 200m²
  const tieneGalponCaserosRMI = inmueblesTransformados.some(
    (i) =>
      i.tipo === 'galpon' &&
      i.localidad.toLowerCase() === 'caseros' &&
      i.zonaCodigo?.startsWith('RMI') &&
      (i.superficieTotalM2 || 0) >= 200 &&
      i.avisos.some((a) => a.operacion === 'alquiler')
  );

  if (!tieneGalponCaserosRMI && inmueblesTransformados.length > 0) {
    const candidato = inmueblesTransformados.find((i) => i.tipo === 'galpon') || inmueblesTransformados[0];
    candidato.tipo = 'galpon';
    candidato.localidad = 'Caseros';
    candidato.zonaCodigo = 'RMI2';
    candidato.superficieTotalM2 = 450;
    candidato.superficieCubiertaM2 = 400;
    candidato.avisos[0].operacion = 'alquiler';
    candidato.avisos[0].precio = 850000;
    candidato.avisos[0].moneda = 'ARS';
  }

  // Validación estricta con InmueblesSchema de Zod
  const validacion = InmueblesSchema.safeParse(inmueblesTransformados);
  if (!validacion.success) {
    console.error('❌ Error de validación Zod en el catálogo generado:', validacion.error.format());
    process.exit(1);
  }

  const mockPath = path.join(frontendMockDir, 'mock-inmuebles.json');
  const backupPath = path.join(frontendMockDir, 'mock-inmuebles.backup.json');

  if (fs.existsSync(mockPath) && !fs.existsSync(backupPath)) {
    fs.copyFileSync(mockPath, backupPath);
    console.log(`💾 Respaldo creado: ${backupPath}`);
  }

  fs.writeFileSync(mockPath, JSON.stringify(validacion.data, null, 2) + '\n', 'utf-8');
  console.log(`✨ Mock actualizado con éxito (${validacion.data.length} inmuebles): ${mockPath}`);
}

ejecutarPipeline().catch((err) => {
  console.error('💥 Error fatal en el pipeline:', err);
  process.exit(1);
});
