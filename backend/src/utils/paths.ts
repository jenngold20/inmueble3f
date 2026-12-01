import fs from 'node:fs';

/**
 * Resuelve de forma robusta una ruta existente entre varios candidatos posibles,
 * facilitando la ejecución tanto desde la raíz del proyecto como desde subcarpetas.
 */
export function resolverDirectorio(candidatos: string[], descripcion: string): string {
  for (const candidato of candidatos) {
    if (fs.existsSync(candidato)) {
      return candidato;
    }
  }

  throw new Error(
    `No se pudo localizar ${descripcion}. Rutas evaluadas:\n${candidatos.map((c) => ` - ${c}`).join('\n')}`
  );
}
