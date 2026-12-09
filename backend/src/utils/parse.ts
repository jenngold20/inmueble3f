/* ==========================================================================
   HELPERS DE NORMALIZACIÓN DEFENSIVA DE PAYLOADS EXTERNOS
   ========================================================================== */

export function leerTexto(valor: unknown): string | null {
  if (typeof valor === 'string') {
    const limpio = valor.trim();
    return limpio.length > 0 ? limpio : null;
  }
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return String(valor);
  }
  return null;
}

export function leerNumero(valor: unknown): number | null {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return valor;
  }
  if (typeof valor === 'string') {
    const limpio = valor.trim().replace(',', '.');
    if (!limpio) return null;
    const numero = Number(limpio);
    return Number.isFinite(numero) ? numero : null;
  }
  return null;
}

export function leerBooleano(valor: unknown): boolean | null {
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'number') {
    if (valor === 1) return true;
    if (valor === 0) return false;
    return null;
  }
  if (typeof valor === 'string') {
    const norm = valor.trim().toLowerCase();
    if (norm === '1' || norm === 'true' || norm === 'si' || norm === 'sí') return true;
    if (norm === '0' || norm === 'false' || norm === 'no') return false;
  }
  return null;
}
