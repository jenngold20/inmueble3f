import { TestRunner } from './test-helpers.js';
import {
  alternarFavorito,
  CLAVE_FAVORITOS,
  filtrarCartera,
  guardarFavoritos,
  leerFavoritos,
  type AlmacenFavoritos,
} from '../utils/favoritos.js';

/* ==========================================================================
   SUITE DE PRUEBAS DE LA CARTERA DE FAVORITOS (CARD-FAV-01)
   Usa un almacén en memoria: no necesita navegador.
   ========================================================================== */

const runner = new TestRunner('CARTERA DE FAVORITOS');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';

const crearAlmacen = (inicial?: string): AlmacenFavoritos => {
  const datos = new Map<string, string>();
  if (inicial !== undefined) datos.set(CLAVE_FAVORITOS, inicial);
  return {
    getItem: (clave) => datos.get(clave) ?? null,
    setItem: (clave, valor) => void datos.set(clave, valor),
  };
};

const almacenBloqueado: AlmacenFavoritos = {
  getItem: () => {
    throw new Error('acceso denegado');
  },
  setItem: () => {
    throw new Error('cuota excedida');
  },
};

const iguales = (a: string[], b: string[]): boolean => JSON.stringify(a) === JSON.stringify(b);

// Alta y baja
const original = [A];
runner.assert(iguales(alternarFavorito([], A), [A]), 'Agrega un inmueble a una cartera vacía');
runner.assert(iguales(alternarFavorito(original, B), [A, B]), 'Agrega al final y conserva el orden');
runner.assert(iguales(alternarFavorito([A, B, C], B), [A, C]), 'Quita solo el inmueble indicado');
runner.assert(iguales(original, [A]), 'No modifica la cartera original');

// Persistencia
const almacen = crearAlmacen();
runner.assert(iguales(leerFavoritos(almacen), []), 'Sin datos guardados, la cartera está vacía');
runner.assert(guardarFavoritos(almacen, [A, B]), 'Guarda la cartera');
runner.assert(iguales(leerFavoritos(almacen), [A, B]), 'Recupera la cartera guardada');
guardarFavoritos(almacen, []);
runner.assert(iguales(leerFavoritos(almacen), []), 'Vaciar la cartera también persiste');

// Datos inválidos
for (const [nombre, crudo] of [
  ['JSON corrupto', '{no es json'],
  ['un objeto en lugar de una lista', '{"id":1}'],
  ['ids que no son UUID', '["abc"]'],
  ['null', 'null'],
]) {
  runner.assert(iguales(leerFavoritos(crearAlmacen(crudo)), []), `Descarta datos inválidos: ${nombre}`);
}
runner.assert(iguales(leerFavoritos(crearAlmacen(JSON.stringify([A, A, B]))), [A, B]), 'Elimina ids duplicados');

// Almacenamiento no disponible
runner.assert(iguales(leerFavoritos(almacenBloqueado), []), 'Si el navegador bloquea la lectura, no falla');
runner.assert(!guardarFavoritos(almacenBloqueado, [A]), 'Si el navegador bloquea la escritura, no falla');
runner.assert(iguales(leerFavoritos(null), []) && !guardarFavoritos(null, [A]), 'Tolera la ausencia de almacenamiento');

// Cruce con el catálogo
const catalogo = [{ id: A }, { id: B }];
runner.assert(
  iguales(filtrarCartera(catalogo, [B, C, A]).map(({ id }) => id), [A, B]),
  'La cartera omite inmuebles que ya no existen y respeta el orden del catálogo',
);

runner.imprimirResumen();
