import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  contarFiltrosActivos,
  FILTROS_INICIALES,
  parsearNumeroFiltro,
  validarRangosFiltros,
  type FiltrosInmuebles,
} from '../schemas/filtros.schema.js';
import { InmueblesSchema, type Inmueble } from '../schemas/inmueble.schema.js';
import { filtrarInmuebles } from '../hooks/useInmueblesFiltrados.js';
import { escribirEstadoURL, leerEstadoURL } from '../utils/filtros-url.js';
import { obtenerSuperficieDestacada, resolverUrlImagen } from '../utils/inmueble.js';
import { TestRunner } from './test-helpers.js';
import {
  LOCALIDADES_3F,
  NOMBRES_LOCALIDADES_3F,
  buscarLocalidadOficial,
  obtenerEtiquetaLocalidad,
} from '../constants/localidades.js';

/* ==========================================================================
   SUITE DE PRUEBAS DE FILTROS MULTICRITERIO (CARD-MAP-10)
   Ejecuta validaciones deterministas sobre el mock oficial de 25 inmuebles.
   ========================================================================== */

console.log('🧪 ========================================================');
console.log('   SUITE DE PRUEBAS: FILTROS MULTICRITERIO (CARD-MAP-10)');
console.log('   Plataforma Inmobiliaria Tres de Febrero');
console.log('========================================================\n');

const runner = new TestRunner('PRUEBAS DE FILTROS');
const assert = (condicion: boolean, nombre: string, detalle?: string): boolean =>
  runner.assert(condicion, nombre, detalle);

// Cargar y validar mock oficial
const __dirname = dirname(fileURLToPath(import.meta.url));
const mockPath = resolve(__dirname, '../mocks/mock-inmuebles.json');
const rawMock = JSON.parse(readFileSync(mockPath, 'utf-8'));
const inmuebles: Inmueble[] = InmueblesSchema.parse(rawMock);

console.log(`📦 Padrón cargado: ${inmuebles.length} inmuebles del mock.\n`);

/* ==========================================================================
   CASOS DE PRUEBA
   ========================================================================== */

console.log('--- TEST 1: Sin filtros aplicados ---');
const res1 = filtrarInmuebles(inmuebles, FILTROS_INICIALES);
assert(
  res1.length === inmuebles.length && inmuebles.length > 0,
  `Caso 1: Retorna la totalidad del catálogo (${inmuebles.length} inmuebles)`,
  `Inmuebles devueltos: ${res1.length}/${inmuebles.length}`
);

console.log('\n--- TEST 2: Filtrado por Tipo (Galpón) ---');
const filtrosTipo: FiltrosInmuebles = { ...FILTROS_INICIALES, tipos: ['galpon'] };
const res2 = filtrarInmuebles(inmuebles, filtrosTipo);
const todosGalpones = res2.every((i) => i.tipo === 'galpon');
assert(
  res2.length > 0 && todosGalpones,
  'Caso 2: Filtra exclusivamente galpones',
  `Galpones encontrados: ${res2.length}`
);

console.log('\n--- TEST 3: Filtrado por Tipos Múltiples (Local + Oficina) ---');
const filtrosTiposMult: FiltrosInmuebles = { ...FILTROS_INICIALES, tipos: ['local', 'oficina'] };
const res3 = filtrarInmuebles(inmuebles, filtrosTiposMult);
const todosLocalesUOficinas = res3.every((i) => i.tipo === 'local' || i.tipo === 'oficina');
assert(
  res3.length > 0 && todosLocalesUOficinas,
  'Caso 3: Admite unión de múltiples tipologías',
  `Locales y oficinas: ${res3.length}`
);

console.log('\n--- TEST 4: Filtrado por Operación (Alquiler) ---');
const filtrosOperacion: FiltrosInmuebles = { ...FILTROS_INICIALES, operacion: 'alquiler' };
const res4 = filtrarInmuebles(inmuebles, filtrosOperacion);
const todosConAlquiler = res4.every((i) =>
  i.avisos.some((a) => a.operacion === 'alquiler')
);
assert(
  res4.length > 0 && todosConAlquiler,
  'Caso 4: Cada inmueble posee aviso de alquiler',
  `Inmuebles en alquiler: ${res4.length}`
);

console.log('\n--- TEST 5: Filtrado por Moneda (USD) ---');
const filtrosMoneda: FiltrosInmuebles = { ...FILTROS_INICIALES, moneda: 'USD' };
const res5 = filtrarInmuebles(inmuebles, filtrosMoneda);
const todosConUSD = res5.every((i) => i.avisos.some((a) => a.moneda === 'USD'));
assert(
  res5.length > 0 && todosConUSD,
  'Caso 5: Cada inmueble posee aviso cotizado en USD',
  `Inmuebles en USD: ${res5.length}`
);

console.log('\n--- TEST 6: Rango de Superficie (entre 300 m² y 1.000 m²) ---');
const filtrosSup: FiltrosInmuebles = {
  ...FILTROS_INICIALES,
  minM2: 300,
  maxM2: 1000,
};
const res6 = filtrarInmuebles(inmuebles, filtrosSup);
const todosEnRangoSup = res6.every((i) => {
  const sup = obtenerSuperficieDestacada(i);
  return sup !== null && sup.valor >= 300 && sup.valor <= 1000;
});
assert(
  res6.length > 0 && todosEnRangoSup,
  'Caso 6: Cumple cota mínima y máxima de m²',
  `Inmuebles en rango 300-1000 m²: ${res6.length}`
);

console.log('\n--- TEST 7: Rango de Precio en USD (50.000 a 250.000) ---');
const filtrosPrecio: FiltrosInmuebles = {
  ...FILTROS_INICIALES,
  moneda: 'USD',
  minPrecio: 50000,
  maxPrecio: 250000,
};
const res7 = filtrarInmuebles(inmuebles, filtrosPrecio);
const todosEnRangoPrecio = res7.every((i) =>
  i.avisos.some(
    (a) => a.moneda === 'USD' && a.precio !== null && a.precio >= 50000 && a.precio <= 250000
  )
);
assert(
  res7.length > 0 && todosEnRangoPrecio,
  'Caso 7: Evalúa precio y moneda en el mismo aviso',
  `Inmuebles encontrados: ${res7.length}`
);

console.log('\n--- TEST 8: Localidad insensibles a mayúsculas y tildes ("caseros" vs "Caseros") ---');
const res8a = filtrarInmuebles(inmuebles, { ...FILTROS_INICIALES, localidad: 'caseros' });
const res8b = filtrarInmuebles(inmuebles, { ...FILTROS_INICIALES, localidad: 'CASEROS' });
const res8c = filtrarInmuebles(inmuebles, { ...FILTROS_INICIALES, localidad: 'Caseros' });
assert(
  res8a.length > 0 && res8a.length === res8b.length && res8b.length === res8c.length,
  'Caso 8: Normalización robusta de localidad (casing/tildes)',
  `Caseros devueltos: ${res8a.length} (idéntico en caseros/CASEROS/Caseros)`
);

console.log('\n--- TEST 9: Grupos de Zonificación (RMI - Mixto Industrial) ---');
const filtrosZona: FiltrosInmuebles = { ...FILTROS_INICIALES, zonaGrupos: ['RMI'] };
const res9 = filtrarInmuebles(inmuebles, filtrosZona);
const todosRMI = res9.every(
  (i) => i.zonaCodigo !== null && i.zonaCodigo.startsWith('RMI')
);
assert(
  res9.length > 0 && todosRMI,
  'Caso 9: Agrupa zonas prefijadas por RMI (RMI1, RMI2, RMI3)',
  `Inmuebles RMI: ${res9.length}`
);

console.log('\n--- TEST 10: Intersección Multicriterio Compleja ---');
const filtrosComplejos: FiltrosInmuebles = {
  tipos: ['galpon'],
  operacion: 'alquiler',
  localidad: 'Caseros',
  minM2: 200,
  maxM2: null,
  minPrecio: null,
  maxPrecio: null,
  moneda: null,
  zonaGrupos: ['RMI'],
};
const res10 = filtrarInmuebles(inmuebles, filtrosComplejos);
const validaComplejo = res10.every((i) => {
  const sup = obtenerSuperficieDestacada(i);
  return (
    i.tipo === 'galpon' &&
    i.localidad.toLowerCase() === 'caseros' &&
    i.zonaCodigo?.startsWith('RMI') &&
    sup !== null &&
    sup.valor >= 200 &&
    i.avisos.some((a) => a.operacion === 'alquiler')
  );
});
assert(
  res10.length > 0 && validaComplejo,
  'Caso 10: Intersección lógica simultánea de 5 criterios',
  `Galpones en alquiler en Caseros RMI >= 200m²: ${res10.length}`
);

console.log('\n--- TEST 11: Parseador Numérico Tolerante (Puntos, Comas, Incompletos) ---');
const p1 = parsearNumeroFiltro('1.500');
const p2 = parsearNumeroFiltro('2.000.000');
const p3 = parsearNumeroFiltro('120,5');
const p4 = parsearNumeroFiltro('');
const p5 = parsearNumeroFiltro('-');
const p6 = parsearNumeroFiltro('abc');

assert(
  p1.estado === 'valido' && p1.valor === 1500 &&
  p2.estado === 'valido' && p2.valor === 2000000 &&
  p3.estado === 'valido' && p3.valor === 120.5 &&
  p4.estado === 'vacio' && p4.valor === null &&
  p5.estado === 'incompleto' &&
  p6.estado === 'invalido',
  'Caso 11: Tolera formato argentino con puntos de miles y comas decimales'
);

console.log('\n--- TEST 12: Rango Numérico Inválido (min > max) produce resultado vacío ---');
const filtrosInvertidos: FiltrosInmuebles = {
  ...FILTROS_INICIALES,
  minM2: 1000,
  maxM2: 200,
};
const errores = validarRangosFiltros(filtrosInvertidos);
const res12 = filtrarInmuebles(inmuebles, filtrosInvertidos);

assert(
  errores.superficie !== null && res12.length === 0,
  'Caso 12: Si min > max, bloquea y devuelve 0 inmuebles con mensaje de error',
  `Error: "${errores.superficie}"`
);

console.log('\n--- TEST 13: Contador de Criterios Activos ---');
const cantInicial = contarFiltrosActivos(FILTROS_INICIALES);
const cantTres = contarFiltrosActivos({
  ...FILTROS_INICIALES,
  tipos: ['local'],
  operacion: 'venta',
  localidad: 'Ciudadela',
});
assert(
  cantInicial === 0 && cantTres === 3,
  'Caso 13: Contador de filtros activos suma y resta con precisión',
  `Inicial: ${cantInicial} | Con 3 filtros: ${cantTres}`
);

console.log('\n--- TEST 14: Filtro Extremo sin Coincidencias ---');
const res14 = filtrarInmuebles(inmuebles, {
  ...FILTROS_INICIALES,
  tipos: ['terreno'],
  minM2: 50000, // Ningún terreno del mock tiene 50.000 m²
});
assert(
  res14.length === 0,
  'Caso 14: Búsqueda sin coincidencias retorna array vacío limpiamente sin lanzar error',
  `Resultados: ${res14.length}`
);

console.log('\n--- TEST 15: Roundtrip URL de filtros y selección (CARD-MAP-13) ---');
const estadoOriginal: FiltrosInmuebles = {
  ...FILTROS_INICIALES,
  tipos: ['galpon', 'local'],
  operacion: 'venta',
  localidad: 'Caseros',
  minM2: 1000,
  maxM2: 2000,
  minPrecio: 0,
  maxPrecio: 150000,
  moneda: 'USD',
  zonaGrupos: ['RMI'],
};
const query15 = escribirEstadoURL(estadoOriginal, 'a3f0c1d2-7b1e-4c55-9a7e-2d3f4b5c6d7e');
const leido15 = leerEstadoURL(query15);
assert(
  JSON.stringify(leido15.filtros) === JSON.stringify(estadoOriginal) &&
    leido15.inmuebleId === 'a3f0c1d2-7b1e-4c55-9a7e-2d3f4b5c6d7e',
  'Caso 15: Escribir y volver a leer la URL reproduce filtros e inmueble',
  query15
);

console.log('\n--- TEST 16: URL con parámetros inválidos no rompe la carga ---');
const leido16 = leerEstadoURL('?tipo=casa&operacion=compra&m2min=-5&precioMin=abc&zona=XX&moneda=EUR&inmueble=');
assert(
  JSON.stringify(leido16.filtros) === JSON.stringify(FILTROS_INICIALES) && leido16.inmuebleId === null,
  'Caso 16: Valores fuera de enum, negativos o vacíos se descartan y dejan los valores por defecto',
  JSON.stringify(leido16)
);

console.log('\n--- TEST 17: Claves repetidas (listas se combinan, escalares usan el último valor) ---');
const leido17 = leerEstadoURL('?tipo=local&tipo=galpon&operacion=venta&operacion=alquiler');
assert(
  leido17.filtros.tipos.slice().sort().join(',') === 'galpon,local' &&
    leido17.filtros.operacion === 'alquiler',
  'Caso 17: En listas (?tipo=local&tipo=galpon) se combinan ambas tipologías y en escalares gana la última',
  JSON.stringify(leido17.filtros)
);

console.log('\n--- TEST 18: El cero se escribe y se lee como valor, no como ausencia ---');
const query18 = escribirEstadoURL({ ...FILTROS_INICIALES, minM2: 0 }, null);
const leido18 = leerEstadoURL(query18);
assert(
  query18 === '?m2min=0' && leido18.filtros.minM2 === 0,
  'Caso 18: minM2=0 se escribe como m2min=0 y se recupera como 0',
  query18
);

console.log('\n--- TEST 19: Sin filtros ni selección la URL queda limpia ---');
const query19 = escribirEstadoURL(FILTROS_INICIALES, null);
assert(
  query19 === '',
  'Caso 19: Estado inicial no agrega parámetros a la URL',
  `Query: "${query19}"`
);

console.log('\n--- TEST 20: Catálogo oficial de 15 localidades de Tres de Febrero (CARD-UI-09) ---');
const localidadesEsperadas = [
  'Caseros',
  'Churruca',
  'Ciudad Jardín Lomas del Palomar',
  'Ciudadela',
  'El Libertador',
  'José Ingenieros',
  'Loma Hermosa',
  'Martín Coronado',
  'Once de Septiembre',
  'Pablo Podestá',
  'Remedios de Escalada de San Martín',
  'Sáenz Peña',
  'Santos Lugares',
  'Villa Bosch',
  'Villa Raffo',
];
const nombresActuales = NOMBRES_LOCALIDADES_3F.slice().sort((a, b) => a.localeCompare(b, 'es'));
const nombresEsperados = localidadesEsperadas.slice().sort((a, b) => a.localeCompare(b, 'es'));
const caserosInfo = LOCALIDADES_3F.find((l) => l.nombre === 'Caseros');
assert(
  LOCALIDADES_3F.length === 15 &&
    JSON.stringify(nombresActuales) === JSON.stringify(nombresEsperados) &&
    caserosInfo?.esCabecera === true,
  'Caso 20: El catálogo oficial cuenta con las 15 localidades de 3F y marca a Caseros como cabecera',
  `Total localidades: ${LOCALIDADES_3F.length} | Cabecera: ${caserosInfo?.etiqueta}`
);

console.log('\n--- TEST 21: Búsqueda tolerante a mayúsculas y acentos en catálogo oficial ---');
const busqueda1 = buscarLocalidadOficial('saenz pena');
const busqueda2 = buscarLocalidadOficial('CIUDAD JARDIN LOMAS DEL PALOMAR');
const busqueda3 = buscarLocalidadOficial('martin coronado');
assert(
  busqueda1?.nombre === 'Sáenz Peña' &&
    busqueda2?.nombre === 'Ciudad Jardín Lomas del Palomar' &&
    busqueda3?.nombre === 'Martín Coronado',
  'Caso 21: Búsqueda O(1) de localidades insensibles a diacríticos y mayúsculas',
  `${busqueda1?.nombre}, ${busqueda2?.nombre}, ${busqueda3?.nombre}`
);

console.log('\n--- TEST 22: Obtención de etiquetas oficiales descriptivas ---');
const etiquetaCaseros = obtenerEtiquetaLocalidad('Caseros');
const etiquetaBosch = obtenerEtiquetaLocalidad('Villa Bosch');
const etiquetaExterna = obtenerEtiquetaLocalidad('Hurlingham');
assert(
  etiquetaCaseros === 'Caseros (cabecera)' &&
    etiquetaBosch === 'Villa Bosch' &&
    etiquetaExterna === 'Hurlingham',
  'Caso 22: Caseros retorna etiqueta con cabecera y localidades no oficiales devuelven su nombre original',
  `Caseros: "${etiquetaCaseros}" | Bosch: "${etiquetaBosch}" | Externa: "${etiquetaExterna}"`
);

console.log('\n--- TEST 23: Filtrar por localidad oficial sin oferta actual retorna vacío sin errores ---');
const res23 = filtrarInmuebles(inmuebles, { ...FILTROS_INICIALES, localidad: 'Churruca' });
assert(
  res23.length === 0,
  'Caso 23: Seleccionar localidad oficial sin inmuebles activos devuelve array vacío limpiamente',
  `Resultados en Churruca: ${res23.length}`
);

console.log('\n--- TEST 24: Roundtrip URL con localidades compuestas y con acentos ---');
const query24 = escribirEstadoURL(
  { ...FILTROS_INICIALES, localidad: 'Ciudad Jardín Lomas del Palomar' },
  null
);
const leido24 = leerEstadoURL(query24);
assert(
  leido24.filtros.localidad === 'Ciudad Jardín Lomas del Palomar',
  'Caso 24: Sincronización y lectura de localidad con espacios y tildes en query string',
  query24
);

console.log('\n--- TEST 25: Alias del GeoJSON ("11 de Septiembre") resuelve a la localidad oficial ---');
const aliasGeoJson = buscarLocalidadOficial('11 de Septiembre');
const etiquetaAlias = obtenerEtiquetaLocalidad('11 de Septiembre');
assert(
  aliasGeoJson?.nombre === 'Once de Septiembre' && etiquetaAlias === 'Once de Septiembre',
  'Caso 25: El nombre usado por data/geojson/localidades.geojson se integra al catálogo oficial (CARD-GEO-08)',
  `Alias: "11 de Septiembre" -> "${aliasGeoJson?.nombre}"`
);

console.log('\n--- TEST 26: Catálogo libre de partidos externos y proxy de imágenes (CARD-ING-05) ---');
const todosEn3F = inmuebles.every(
  (i) =>
    NOMBRES_LOCALIDADES_3F.includes(i.localidad) &&
    !i.direccion.toLowerCase().includes('ramos mej')
);
const todosConFotosCdn = inmuebles.every((i) =>
  i.avisos.some((a) =>
    a.fotos.some((f) => f.url.startsWith('https://www.argenprop.com/static-content/'))
  )
);
const urlProxyArgenprop = resolverUrlImagen(
  'https://www.argenprop.com/static-content/76543602/923ac3d5-7456-4bfd-a9ee-df42f83604bf_u_small.jpg'
);
const urlMockLocal = resolverUrlImagen('/mock/inmuebles/180dd9f0-5882-4701-88d3-8cfd9dba7371-1.svg');
assert(
  todosEn3F &&
    todosConFotosCdn &&
    urlProxyArgenprop.startsWith('/api/inmuebles/imagen?url=') &&
    urlMockLocal === '/mock/inmuebles/180dd9f0-5882-4701-88d3-8cfd9dba7371-1.svg',
  'Caso 26: Catálogo 100% en 15 localidades de 3F, fotos reales de CDN y resolverUrlImagen sin tocar /mock'
);

runner.imprimirResumen();
