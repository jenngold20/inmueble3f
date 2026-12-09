import {
  ConnectionError,
  Transaction,
  UniqueConstraintError,
} from 'sequelize';
import { AvisoModel, InmuebleModel, sequelize } from '../models/index.js';
import { env } from '../config/env.js';
import type { DatosCatastrales } from '../schemas/catastro.schema.js';
import type { AvisoValidado, ResultadoAviso } from '../types/ingesta.types.js';
import {
  buscarInmuebleCoincidenteEnBD,
  normalizarTextoLocalidad,
} from './deduplicacion.service.js';
import { obtenerDatosCatastralesSiAplica } from './catastro.service.js';
import { determinarZonaMunicipal } from './geo.service.js';
import {
  clasificarError,
  crearFallo,
  describirError,
  esErrorSerializacion,
} from '../utils/ingesta-errors.js';

/* ==========================================================================
   PERSISTENCIA RELACIONAL INMUEBLE–AVISO (CARD-ING-03B)
   ==========================================================================
   Concentra la transacción por aviso, la resolución del Inmueble y el upsert
   del Aviso. Expone `guardarAvisoDeduplicado()` como API pública y testeable.

   Responsabilidades:
   - Transacción SERIALIZABLE con reintento acotado ante conflictos SSI/deadlock.
   - Vinculación cross-source: dos avisos de fuentes distintas pueden compartir
     el mismo Inmueble físico mediante la heurística de deduplicación.
   - Reactivación de un aviso en `baja` al reingestar su `(fuente, idExterno)`.

   No conoce lotes, métricas ni CorridaScraper: eso vive en `ingesta.service.ts`.
   ========================================================================== */

export interface ContextoGuardadoAviso {
  indice: number;
  fechaCorrida: Date;
  enriquecerCatastro?: boolean;
}

const MAX_REINTENTOS_SERIALIZACION = 3;

function esperar(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Ejecuta una operación transaccional reintentándola ante conflictos de
 * serialización (`40001`) o deadlock (`40P01`). El reintento vuelve a ejecutar
 * toda la operación (relectura del aviso y reevaluación de candidatos incluida);
 * nunca reutiliza una transacción abortada. Los errores de conexión y el resto
 * de errores se propagan sin reintento.
 */
async function conReintentoSerializable<T>(operacion: () => Promise<T>): Promise<T> {
  for (let intento = 1; intento <= MAX_REINTENTOS_SERIALIZACION; intento++) {
    try {
      return await operacion();
    } catch (error) {
      if (esErrorSerializacion(error) && intento < MAX_REINTENTOS_SERIALIZACION) {
        await esperar(25 * intento);
        continue;
      }

      throw error;
    }
  }

  // Inalcanzable: el bucle siempre retorna o lanza.
  throw new Error('Reintento de serialización agotado');
}

/* ==========================================================================
   CANDADO DE PARCELA (PLAN B DE CARD-ING-03B)
   ==========================================================================
   El test de concurrencia demostró que SERIALIZABLE + reintento no alcanza a
   absorber todas las carreras de read-then-insert con backoff corto. Se añade
   un advisory lock transaccional (`pg_advisory_xact_lock`) por celda geográfica
   de ~111 m, para serializar la resolución del Inmueble entre avisos de la
   misma parcela. El reintento sigue activo como red de seguridad ante el caso
   límite de celdas adyacentes.
   ========================================================================== */

/** Granularidad de la celda del candado (~0.001° de latitud ≈ 111 m). */
const GRANULARIDAD_ADVISORY = 0.001;

/** Clave determinista de parcela: tipo + localidad normalizada + celda ~100 m. */
function claveParcela(aviso: AvisoValidado): string {
  const lat = Math.round(aviso.lat / GRANULARIDAD_ADVISORY);
  const lng = Math.round(aviso.lng / GRANULARIDAD_ADVISORY);
  return `${aviso.tipo}|${normalizarTextoLocalidad(aviso.localidad)}|${lat}|${lng}`;
}

/** FNV-1a de 32 bits con signo, apto para `int4` de PostgreSQL. */
function hashFnv1a(texto: string): number {
  let hash = 0x811c9dc5;

  for (let i = 0; i < texto.length; i++) {
    hash ^= texto.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash | 0;
}

/**
 * Adquiere un advisory lock transaccional sobre la parcela del aviso. Se
 * libera automáticamente al confirmar o revertir la transacción. Serializa la
 * resolución del Inmueble entre transacciones concurrentes de la misma parcela.
 */
async function adquirirCandadoParcela(
  aviso: AvisoValidado,
  transaction: Transaction
): Promise<void> {
  const key = hashFnv1a(claveParcela(aviso));
  await sequelize.query(`SELECT pg_advisory_xact_lock(${key}, 0)`, { transaction });
}

/* ==========================================================================
   RESOLUCIÓN MÍNIMA DEL INMUEBLE
   ========================================================================== */

async function resolverInmuebleId(
  aviso: AvisoValidado,
  datosCatastrales: DatosCatastrales | null,
  transaction: Transaction
): Promise<string> {
  const deduplicacion = await buscarInmuebleCoincidenteEnBD(
    {
      tipo: aviso.tipo,
      localidad: aviso.localidad,
      lat: aviso.lat,
      lng: aviso.lng,
      superficieCubiertaM2: aviso.superficieCubiertaM2,
      superficieTotalM2: aviso.superficieTotalM2,
      direccion: aviso.direccion,
    },
    transaction
  );

  if (deduplicacion.coincide && deduplicacion.inmuebleCoincidente) {
    return deduplicacion.inmuebleCoincidente.id;
  }

  // Cruce espacial inmediato con capas GeoJSON mediante Turf.js (GEO-06)
  // complementado con datos catastrales obtenidos fuera de la transacción (GEO-09).
  const cruce = determinarZonaMunicipal(aviso.lat, aviso.lng);

  const inmueble = await InmuebleModel.create(
    {
      direccion: aviso.direccion,
      direccionNormalizada: null,
      localidad: aviso.localidad,
      lat: aviso.lat,
      lng: aviso.lng,
      superficieTotalM2: aviso.superficieTotalM2 ?? null,
      superficieCubiertaM2: aviso.superficieCubiertaM2 ?? null,
      tipo: aviso.tipo,
      zonaCodigo: cruce.zona ?? null,
      macrozona: cruce.macrozona ?? null,
      partidaArba: datosCatastrales?.partidaArba ?? null,
      nomenclaturaCatastral: datosCatastrales?.nomenclaturaCatastral ?? null,
      subzona: datosCatastrales?.subzona ?? null,
      usosSuelo: datosCatastrales?.usosSuelo ?? null,
      corredorC2: datosCatastrales?.enCorredorC2 ?? null,
      fos: datosCatastrales?.fos ?? null,
      fot: datosCatastrales?.fot ?? null,
      alturaMax: datosCatastrales?.alturaMax ?? null,
      superficieParcelaM2: datosCatastrales?.superficieParcelaM2 ?? null,
    },
    { transaction }
  );

  return inmueble.id;
}

/* ==========================================================================
   UPSERT EXPLÍCITO
   ========================================================================== */

/** Campos refrescables de un aviso existente. La whitelist es explícita. */
function camposMutables(aviso: AvisoValidado, fechaCorrida: Date) {
  return {
    url: aviso.url,
    titulo: aviso.titulo,
    descripcion: aviso.descripcion ?? null,
    precio: aviso.precio ?? null,
    moneda: aviso.moneda,
    operacion: aviso.operacion,
    anunciante: aviso.anunciante ?? null,
    comercializadora: aviso.comercializadora ?? null,
    contactoTelefono: aviso.contactoTelefono ?? null,
    fechaVistoUltimaVez: fechaCorrida,
    estado: 'activo' as const,
  };
}

async function persistirAviso(
  aviso: AvisoValidado,
  indice: number,
  fechaCorrida: Date,
  datosCatastrales: DatosCatastrales | null,
  transaction: Transaction
): Promise<ResultadoAviso> {
  // El candado se adquiere ANTES de cualquier lectura para que la snapshot
  // SERIALIZABLE se establezca recién después del commit del titular anterior.
  // Si se tomara después del `findOne`, la snapshot quedaría vieja y el
  // `buscarInmuebleCoincidenteEnBD` no vería el Inmueble recién creado por la
  // transacción que nos cedió el candado, reproduciendo la carrera.
  await adquirirCandadoParcela(aviso, transaction);

  // Se busca primero el aviso: si ya existe, sólo se refresca. Resolver el
  // Inmueble antes crearía inmuebles huérfanos cuando cambian los m².
  const existente = await AvisoModel.findOne({
    where: { fuente: aviso.fuente, idExterno: aviso.idExterno },
    transaction,
  });

  if (existente) {
    await existente.update(camposMutables(aviso, fechaCorrida), { transaction });

    return {
      estado: 'actualizado',
      indice,
      idExterno: aviso.idExterno,
      avisoId: existente.id,
      inmuebleId: existente.inmuebleId,
    };
  }

  const inmuebleId = await resolverInmuebleId(aviso, datosCatastrales, transaction);

  const creado = await AvisoModel.create(
    {
      inmuebleId,
      idExterno: aviso.idExterno,
      fuente: aviso.fuente,
      url: aviso.url,
      titulo: aviso.titulo,
      descripcion: aviso.descripcion ?? null,
      precio: aviso.precio ?? null,
      moneda: aviso.moneda,
      operacion: aviso.operacion,
      anunciante: aviso.anunciante ?? null,
      comercializadora: aviso.comercializadora ?? null,
      contactoTelefono: aviso.contactoTelefono ?? null,
      fechaVistoPrimeraVez: fechaCorrida,
      fechaVistoUltimaVez: fechaCorrida,
      estado: 'activo',
    },
    { transaction }
  );

  return {
    estado: 'nuevo',
    indice,
    idExterno: aviso.idExterno,
    avisoId: creado.id,
    inmuebleId: creado.inmuebleId,
  };
}

/* ==========================================================================
   TRANSACCIÓN Y RECONCILIACIÓN
   ========================================================================== */

function ejecutarTransaccionPersistencia(
  aviso: AvisoValidado,
  indice: number,
  fechaCorrida: Date,
  datosCatastrales: DatosCatastrales | null
): Promise<ResultadoAviso> {
  return sequelize.transaction(
    { isolationLevel: Transaction.ISOLATION_LEVELS.SERIALIZABLE },
    async (transaction): Promise<ResultadoAviso> =>
      persistirAviso(aviso, indice, fechaCorrida, datosCatastrales, transaction)
  );
}

/**
 * Una carrera de unicidad sobre el índice `(fuente, idExterno)` se reclasifica
 * como actualización: se relee el aviso en una transacción nueva y se refresca.
 */
async function resolverConflictoUnicidad(
  aviso: AvisoValidado,
  indice: number,
  fechaCorrida: Date
): Promise<ResultadoAviso> {
  try {
    return await sequelize.transaction(async (transaction): Promise<ResultadoAviso> => {
      const existente = await AvisoModel.findOne({
        where: { fuente: aviso.fuente, idExterno: aviso.idExterno },
        transaction,
      });

      if (!existente) {
        return crearFallo(
          indice,
          aviso.idExterno,
          'CONFLICTO_UNICIDAD',
          'El índice único reportó un conflicto pero el aviso no pudo releerse'
        );
      }

      await existente.update(camposMutables(aviso, fechaCorrida), { transaction });

      return {
        estado: 'actualizado',
        indice,
        idExterno: aviso.idExterno,
        avisoId: existente.id,
        inmuebleId: existente.inmuebleId,
      };
    });
  } catch (error) {
    if (error instanceof ConnectionError) {
      throw error;
    }

    return crearFallo(indice, aviso.idExterno, clasificarError(error), describirError(error));
  }
}

/* ==========================================================================
   API PÚBLICA
   ========================================================================== */

/**
 * Persiste un aviso normalizado dentro de una transacción corta y atómica,
 * resolviendo el Inmueble asociado (match por deduplicación o alta nueva).
 *
 * Garantías:
 * - Inmueble + Aviso se confirman o revierten juntos (sin huérfanos).
 * - Aislamiento SERIALIZABLE con reintento acotado ante conflictos SSI.
 * - Un `(fuente, idExterno)` ya persistido se refresca y reactiva (`activo`).
 * - `ConnectionError` se propaga para que el orquestador tumbe la corrida.
 */
export async function guardarAvisoDeduplicado(
  avisoData: AvisoValidado,
  contexto: ContextoGuardadoAviso
): Promise<ResultadoAviso> {
  const { indice, fechaCorrida } = contexto;
  const debeEnriquecer = contexto.enriquecerCatastro ?? env.GEOPORTAL_ENRIQUECIMIENTO_INGESTA;

  // Enriquecimiento catastral estrictamente FUERA de la transacción SERIALIZABLE
  // para no retener el advisory lock durante llamadas HTTP al Geoportal (CARD-GEO-09).
  const datosCatastrales = debeEnriquecer
    ? await obtenerDatosCatastralesSiAplica(avisoData.lat, avisoData.lng)
    : null;

  try {
    return await conReintentoSerializable(() =>
      ejecutarTransaccionPersistencia(avisoData, indice, fechaCorrida, datosCatastrales)
    );
  } catch (error) {
    if (error instanceof UniqueConstraintError) {
      return resolverConflictoUnicidad(avisoData, indice, fechaCorrida);
    }

    // Un error de conexión no es un aviso fallido: tumba la corrida completa.
    if (error instanceof ConnectionError) {
      throw error;
    }

    return crearFallo(indice, avisoData.idExterno, clasificarError(error), describirError(error));
  }
}
