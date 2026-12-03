import { ConnectionError } from 'sequelize';
import type { ZodError } from 'zod';
import { AvisoCrudoSchema } from '../schemas/dominio.schema.js';
import type { FuenteDatos } from '../types/dominio.types.js';
import { AvisoCrudoIngestaSchema } from '../schemas/ingesta.schema.js';
import type {
  AvisoCrudoIngesta,
  AvisoValidado,
  FalloIngesta,
  IngestaLote,
  MotivoFalloIngesta,
  ResultadoAviso,
  ResultadoAvisoFallido,
  ResultadoIngesta,
} from '../types/ingesta.types.js';
import { esResultadoFallido } from '../types/ingesta.types.js';
import { AppError } from '../types/errors.js';
import { crearFallo, describirError } from '../utils/ingesta-errors.js';
import { resolverLocalidadDesdeUbicacion } from '../constants/localidades.js';
import { estaEnTresDeFebrero } from './geo.service.js';
import { guardarAvisoDeduplicado } from './persistencia-aviso.service.js';
import {
  finalizarCorrida,
  iniciarCorrida,
  marcarCorridaFallida,
  type MetricasCorrida,
} from './corrida-scraper.service.js';

/* ==========================================================================
   INGESTA DE AVISOS (CARD-ING-01B)
   ========================================================================== */

type ResultadoNormalizacion =
  | { ok: true; aviso: AvisoValidado }
  | { ok: false; motivo: MotivoFalloIngesta; detalle: string };

const LIMITE_MENSAJE_ERROR = 8_000;

/* ==========================================================================
   HELPERS DE NORMALIZACIÓN Y ERRORES
   ========================================================================== */

function formatearIssues(error: ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(raíz)'}: ${issue.message}`)
    .join('; ');
}

function extraerIdExterno(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null || !('idExterno' in raw)) {
    return null;
  }

  const valor = (raw as Record<string, unknown>).idExterno;
  return typeof valor === 'string' && valor.length > 0 ? valor : null;
}

/**
 * Convierte un elemento crudo del lote en un AvisoCrudo de dominio.
 * Descarta los campos que todavía no tienen columna (expensas,
 * caracteristicasExtra y fotos) y aplica las dos reglas de aptitud:
 * tipo comercial y coordenadas presentes.
 */
function normalizarAvisoCrudo(raw: unknown, fuente: FuenteDatos): ResultadoNormalizacion {
  const parseoContrato = AvisoCrudoIngestaSchema.safeParse(raw);

  if (!parseoContrato.success) {
    return {
      ok: false,
      motivo: 'ZOD_INVALIDO',
      detalle: formatearIssues(parseoContrato.error),
    };
  }

  const aviso: AvisoCrudoIngesta = parseoContrato.data;

  if (aviso.tipo === 'otro') {
    return {
      ok: false,
      motivo: 'TIPO_NO_APTO',
      detalle: 'La tipología "otro" corresponde a una publicación residencial o no comercial',
    };
  }

  if (typeof aviso.lat !== 'number' || typeof aviso.lng !== 'number') {
    return {
      ok: false,
      motivo: 'SIN_COORDENADAS',
      detalle: 'El aviso no informa latitud/longitud; queda pendiente de CARD-ING-02 (Georef)',
    };
  }

  const lat = aviso.lat;
  const lng = aviso.lng;

  if (!estaEnTresDeFebrero(lat, lng)) {
    return {
      ok: false,
      motivo: 'FUERA_DE_PARTIDO',
      detalle: `Las coordenadas (${lat}, ${lng}) caen fuera del Partido de Tres de Febrero`,
    };
  }

  const locResuelta = resolverLocalidadDesdeUbicacion({
    localidad: aviso.localidad,
    direccion: aviso.direccion,
    titulo: aviso.titulo,
  });

  if (!locResuelta) {
    return {
      ok: false,
      motivo: 'FUERA_DE_PARTIDO',
      detalle: `La localidad "${aviso.localidad}" no pertenece a las 15 localidades oficiales de Tres de Febrero`,
    };
  }

  const candidatoDominio = {
    idExterno: aviso.idExterno,
    fuente,
    url: aviso.url,
    titulo: aviso.titulo,
    descripcion: aviso.descripcion ?? null,
    tipo: aviso.tipo,
    operacion: aviso.operacion,
    precio: aviso.precio ?? null,
    moneda: aviso.moneda,
    direccion: aviso.direccion,
    localidad: locResuelta.nombreOficial,
    lat,
    lng,
    superficieTotalM2: aviso.superficieTotalM2 ?? null,
    superficieCubiertaM2: aviso.superficieCubiertaM2 ?? null,
    anunciante: aviso.anunciante ?? null,
    comercializadora: aviso.comercializadora ?? null,
    contactoTelefono: aviso.contactoTelefono ?? null,
    // Las fotos se persisten en una tarjeta posterior (fuera de alcance).
    fotos: [],
  };

  const parseoDominio = AvisoCrudoSchema.safeParse(candidatoDominio);

  if (!parseoDominio.success) {
    return {
      ok: false,
      motivo: 'ZOD_INVALIDO',
      detalle: formatearIssues(parseoDominio.error),
    };
  }

  return {
    ok: true,
    aviso: { ...parseoDominio.data, lat, lng },
  };
}

async function procesarRegistro(
  raw: unknown,
  indice: number,
  fuente: FuenteDatos,
  fechaCorrida: Date
): Promise<ResultadoAviso> {
  const normalizado = normalizarAvisoCrudo(raw, fuente);

  if (!normalizado.ok) {
    return crearFallo(
      indice,
      extraerIdExterno(raw),
      normalizado.motivo,
      normalizado.detalle
    );
  }

  return guardarAvisoDeduplicado(normalizado.aviso, { indice, fechaCorrida });
}

/* ==========================================================================
   MÉTRICAS Y AUDITORÍA
   ========================================================================== */

function calcularMetricas(
  resultados: ResultadoAviso[],
  totalLeidos: number
): MetricasCorrida {
  return {
    totalLeidos,
    nuevos: resultados.filter((resultado) => resultado.estado === 'nuevo').length,
    actualizados: resultados.filter((resultado) => resultado.estado === 'actualizado').length,
    fallidos: resultados.filter(esResultadoFallido).length,
  };
}

function aFalloIngesta(resultado: ResultadoAvisoFallido): FalloIngesta {
  return {
    indice: resultado.indice,
    idExterno: resultado.idExterno,
    motivo: resultado.motivo,
    detalle: resultado.detalle,
  };
}

/**
 * Serializa los fallos al TEXT de `CorridasScraper.mensajeError`.
 * Si supera 8.000 caracteres se recortan fallos desde el final y se marca
 * `truncado: true` para no guardar un JSON inválido.
 */
function serializarMensajeError(
  fallidos: FalloIngesta[],
  errorFatal?: string
): string | null {
  if (fallidos.length === 0 && !errorFatal) {
    return null;
  }

  const construir = (lista: FalloIngesta[], truncado: boolean): string =>
    JSON.stringify({
      fallidos: lista,
      ...(errorFatal ? { error: errorFatal } : {}),
      ...(truncado ? { truncado: true } : {}),
    });

  let json = construir(fallidos, false);

  if (json.length <= LIMITE_MENSAJE_ERROR) {
    return json;
  }

  const recortados = [...fallidos];

  while (recortados.length > 0) {
    recortados.pop();
    json = construir(recortados, true);

    if (json.length <= LIMITE_MENSAJE_ERROR) {
      return json;
    }
  }

  return json.slice(0, LIMITE_MENSAJE_ERROR);
}

/* ==========================================================================
   PUNTO DE ENTRADA DEL SERVICIO
   ========================================================================== */

export async function procesarLoteAvisos(lote: IngestaLote): Promise<ResultadoIngesta> {
  let corrida;

  try {
    corrida = await iniciarCorrida(lote.fuente);
  } catch (error) {
    throw new AppError(
      'No se pudo iniciar la corrida de ingesta en la base de datos',
      503,
      'DB_UNAVAILABLE',
      { detalle: describirError(error) }
    );
  }

  const fechaCorrida = corrida.fechaInicio;
  const resultados: ResultadoAviso[] = [];

  try {
    for (const [indice, aviso] of lote.avisos.entries()) {
      resultados.push(await procesarRegistro(aviso, indice, lote.fuente, fechaCorrida));
    }

    const metricas = calcularMetricas(resultados, lote.avisos.length);
    const detalleFallidos = resultados.filter(esResultadoFallido).map(aFalloIngesta);
    const mensajeError = serializarMensajeError(detalleFallidos);

    await finalizarCorrida(corrida.id, metricas, mensajeError);

    return {
      corridaId: corrida.id,
      estadoCorrida: 'OK',
      ...metricas,
      detalleFallidos,
    };
  } catch (error) {
    // Un error fatal aborta el lote: todo aviso no procesado cuenta como
    // fallido para que la invariante de métricas siga siendo verificable.
    const motivoFatal: MotivoFalloIngesta =
      error instanceof ConnectionError ? 'ERROR_BD' : 'ERROR_DESCONOCIDO';

    const resultadosCompletos: ResultadoAviso[] = [...resultados];

    for (let indice = resultados.length; indice < lote.avisos.length; indice++) {
      resultadosCompletos.push(
        crearFallo(
          indice,
          extraerIdExterno(lote.avisos[indice]),
          motivoFatal,
          'La corrida se abortó antes de persistir este aviso'
        )
      );
    }

    const metricas = calcularMetricas(resultadosCompletos, lote.avisos.length);
    const detalleFallidos = resultadosCompletos.filter(esResultadoFallido).map(aFalloIngesta);
    const mensajeError =
      serializarMensajeError(detalleFallidos, describirError(error)) ?? 'Corrida fallida';

    try {
      await marcarCorridaFallida(corrida.id, mensajeError, metricas);
    } catch {
      // La base no está disponible: no hay más auditoría posible.
    }

    const esFalloBD = error instanceof ConnectionError;

    throw new AppError(
      'La corrida de ingesta falló y quedó registrada como FALLO',
      esFalloBD ? 503 : 500,
      esFalloBD ? 'DB_UNAVAILABLE' : 'INTERNAL_SERVER_ERROR',
      { corridaId: corrida.id }
    );
  }
}
