import { DatabaseError } from 'sequelize';
import type {
  MotivoFalloIngesta,
  ResultadoAvisoFallido,
} from '../types/ingesta.types.js';

/* ==========================================================================
   HELPERS DE ERRORES COMPARTIDOS (CARD-ING-03B)
   ==========================================================================
   Concentran la clasificación y descripción de errores de ingesta para que
   el orquestador (`ingesta.service.ts`) y el servicio de persistencia
   (`persistencia-aviso.service.ts`) no dupliquen lógica ni generen imports
   circulares. Sin dependencias nuevas: sólo Sequelize y tipos locales.
   ========================================================================== */

/** Códigos SQLSTATE de PostgreSQL que admiten reintento de serialización. */
export const CODIGOS_REINTENTABLES = new Set<string>(['40001', '40P01']);

/**
 * Convierte un error desconocido a su mensaje legible, sin asumir que es un
 * `Error` (puede venir `throw` de un string, un objeto, etc.).
 */
export function describirError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Clasifica un error en el motivo de fallo de ingesta correspondiente.
 * `ConnectionError` y `UniqueConstraintError` se manejan aparte en los
 * llamadores antes de llegar aquí; este helper sólo distingue el caso
 * genérico de base de datos del inesperado.
 */
export function clasificarError(error: unknown): MotivoFalloIngesta {
  return error instanceof DatabaseError ? 'ERROR_BD' : 'ERROR_DESCONOCIDO';
}

/**
 * Construye el resultado de fallo estándar, preservando la forma exacta que
 * esperan las métricas, el controller y el contrato Zod.
 */
export function crearFallo(
  indice: number,
  idExterno: string | null,
  motivo: MotivoFalloIngesta,
  detalle: string
): ResultadoAvisoFallido {
  return { estado: 'fallido', indice, idExterno, motivo, detalle };
}

/**
 * Extrae el `code` SQLSTATE de un error de base de datos sin recurrir a `any`.
 * `DatabaseError` expone `original: Error`; sobre ese objeto se estrecha con
 * `in` para leer un `code` de tipo string de forma segura.
 */
export function codigoPostgres(error: unknown): string | null {
  if (!(error instanceof DatabaseError)) return null;

  const original: unknown = error.original;

  if (typeof original === 'object' && original !== null && 'code' in original) {
    const code = (original as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }

  return null;
}

/**
 * Indica si un error corresponde a un conflicto de serialización (SSI) o a un
 * deadlock, ambos reintentables en la transacción de persistencia.
 */
export function esErrorSerializacion(error: unknown): boolean {
  const codigo = codigoPostgres(error);
  return codigo !== null && CODIGOS_REINTENTABLES.has(codigo);
}
