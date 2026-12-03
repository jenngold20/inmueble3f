import { z } from 'zod';

/* ==========================================================================
   ALLOWLIST DE DOMINIOS PARA PROXY DE IMÁGENES (CARD-ING-05)
   ========================================================================== */

export const DOMINIOS_IMAGEN_PERMITIDOS = [
  'www.argenprop.com',
  'argenprop.com',
  'imgar.zonapropcdn.com',
  'static.properati.com.ar',
] as const;

const SET_DOMINIOS_PERMITIDOS = new Set<string>(DOMINIOS_IMAGEN_PERMITIDOS);

/**
 * Valida que la URL externa pertenezca a un CDN de portal inmobiliario permitido
 * sobre HTTPS y sin credenciales ni puertos arbitrarios (prevención SSRF).
 */
export function esUrlImagenPermitida(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (parsed.port !== '' && parsed.port !== '443') return false;
    if (!parsed.pathname || parsed.pathname === '/') return false;

    return SET_DOMINIOS_PERMITIDOS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export const ImagenProxyQuerySchema = z.object({
  url: z
    .string({ required_error: 'El parámetro url es obligatorio' })
    .trim()
    .url('La URL de la imagen es inválida')
    .refine(esUrlImagenPermitida, 'Dominio de imagen no permitido'),
});

export type ImagenProxyQuery = z.infer<typeof ImagenProxyQuerySchema>;
