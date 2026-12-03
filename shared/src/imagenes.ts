/* ==========================================================================
   ALLOWLIST DE DOMINIOS Y RESOLUCIÓN DE URLS DE IMÁGENES (CARD-ING-05)
   ========================================================================== */

export const DOMINIOS_IMAGEN_PERMITIDOS = [
  'www.argenprop.com',
  'argenprop.com',
  'static1.sosiva451.com',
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

/**
 * Envuelve URLs de portales inmobiliarios externos con el proxy del backend
 * (`/api/inmuebles/imagen?url=...`) para evitar bloqueos ORB/CORB del navegador,
 * manteniendo intactas las rutas locales (`/mock/...`).
 */
export function resolverUrlImagenProxy(url: string): string {
  if (!url || url.startsWith('/') || !url.startsWith('https://')) {
    return url;
  }

  return esUrlImagenPermitida(url)
    ? `/api/inmuebles/imagen?url=${encodeURIComponent(url)}`
    : url;
}
