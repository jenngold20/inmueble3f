import { AppError, NotFoundError } from '../types/errors.js';
import { esUrlImagenPermitida } from '../schemas/inmuebles.schema.js';

/* ==========================================================================
   PROXY Y CACHÉ DE IMÁGENES EXTERNAS (CARD-ING-05)
   ========================================================================== */

export interface ImagenProxiada {
  buffer: Buffer;
  contentType: string;
  cacheHit: boolean;
}

interface EntradaCache {
  buffer: Buffer;
  contentType: string;
  expiresAt: number;
}

const MAX_CACHE_ENTRADAS = 300;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 6_000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 2;

const MIME_IMAGENES_PERMITIDOS = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
]);

const cacheImagenes = new Map<string, EntradaCache>();
const descargasEnCurso = new Map<string, Promise<Omit<ImagenProxiada, 'cacheHit'>>>();

function leerDeCache(url: string): EntradaCache | null {
  const entrada = cacheImagenes.get(url);
  if (!entrada) return null;

  if (Date.now() > entrada.expiresAt) {
    cacheImagenes.delete(url);
    return null;
  }

  // Reinsertar para mantener orden LRU
  cacheImagenes.delete(url);
  cacheImagenes.set(url, entrada);
  return entrada;
}

function guardarEnCache(url: string, buffer: Buffer, contentType: string): void {
  if (cacheImagenes.has(url)) {
    cacheImagenes.delete(url);
  } else if (cacheImagenes.size >= MAX_CACHE_ENTRADAS) {
    const claveMasAntigua = cacheImagenes.keys().next().value;
    if (claveMasAntigua) {
      cacheImagenes.delete(claveMasAntigua);
    }
  }

  cacheImagenes.set(url, {
    buffer,
    contentType,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function extraerMimeBase(headerContentType: string | null): string {
  if (!headerContentType) return '';
  return headerContentType.split(';')[0].trim().toLowerCase();
}

async function descargarConRedireccionesSeguras(
  urlInicial: string,
  fetcher: typeof fetch = fetch
): Promise<Omit<ImagenProxiada, 'cacheHit'>> {
  let urlActual = urlInicial;

  for (let salto = 0; salto <= MAX_REDIRECTS; salto++) {
    if (!esUrlImagenPermitida(urlActual)) {
      throw new AppError('Redirección hacia dominio no permitido', 502, 'UNSAFE_IMAGE_REDIRECT');
    }

    const parsed = new URL(urlActual);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    let respuesta: Response;
    try {
      respuesta = await fetcher(urlActual, {
        signal: controller.signal,
        redirect: 'manual',
        headers: {
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
          Referer: `https://${parsed.hostname}/`,
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        },
      });
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new AppError('Tiempo de espera agotado al obtener la imagen', 504, 'UPSTREAM_IMAGE_TIMEOUT');
      }
      throw new AppError('No se pudo conectar con el portal origen de la imagen', 502, 'UPSTREAM_IMAGE_FETCH_ERROR');
    } finally {
      clearTimeout(timeout);
    }

    if (respuesta.status >= 300 && respuesta.status < 400) {
      const location = respuesta.headers.get('location');
      if (!location || salto === MAX_REDIRECTS) {
        throw new AppError('Demasiadas redirecciones al obtener la imagen', 502, 'UPSTREAM_IMAGE_REDIRECT_ERROR');
      }
      urlActual = new URL(location, urlActual).toString();
      continue;
    }

    if (respuesta.status === 404) {
      throw new NotFoundError('La imagen solicitada no existe en el portal origen');
    }

    if (!respuesta.ok) {
      throw new AppError(
        `El portal origen respondió HTTP ${respuesta.status}`,
        502,
        'UPSTREAM_IMAGE_ERROR'
      );
    }

    const mime = extraerMimeBase(respuesta.headers.get('content-type'));
    if (!MIME_IMAGENES_PERMITIDOS.has(mime)) {
      throw new AppError(
        'El recurso remoto no devolvió un formato de imagen válido',
        502,
        'INVALID_IMAGE_CONTENT_TYPE',
        { contentType: mime || null }
      );
    }

    const contentLengthHeader = respuesta.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > MAX_IMAGE_BYTES) {
        throw new AppError('La imagen remota excede el tamaño máximo permitido', 502, 'IMAGE_TOO_LARGE');
      }
    }

    const arrayBuffer = await respuesta.arrayBuffer();
    if (arrayBuffer.byteLength === 0) {
      throw new AppError('La imagen remota está vacía', 502, 'EMPTY_IMAGE');
    }
    if (arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      throw new AppError('La imagen remota excede el tamaño máximo permitido', 502, 'IMAGE_TOO_LARGE');
    }

    return {
      buffer: Buffer.from(arrayBuffer),
      contentType: mime === 'image/jpg' ? 'image/jpeg' : mime,
    };
  }

  throw new AppError('No se pudo resolver la imagen remota', 502, 'UPSTREAM_IMAGE_ERROR');
}

/**
 * Obtiene una imagen externa desde la caché en memoria o realizando fetch seguro en servidor.
 * Deduplica solicitudes concurrentes sobre la misma URL.
 */
export async function obtenerImagenProxiada(
  url: string,
  fetcher: typeof fetch = fetch
): Promise<ImagenProxiada> {
  const enCache = leerDeCache(url);
  if (enCache) {
    return {
      buffer: enCache.buffer,
      contentType: enCache.contentType,
      cacheHit: true,
    };
  }

  // Solo deduplicar en vuelo cuando se usa el fetcher real de producción
  const usarInFlight = fetcher === fetch;
  if (usarInFlight) {
    const pendiente = descargasEnCurso.get(url);
    if (pendiente) {
      const resultado = await pendiente;
      return { ...resultado, cacheHit: true };
    }
  }

  const promesa = descargarConRedireccionesSeguras(url, fetcher).then((resultado) => {
    guardarEnCache(url, resultado.buffer, resultado.contentType);
    return resultado;
  });

  if (usarInFlight) {
    descargasEnCurso.set(url, promesa);
  }

  try {
    const resultado = await promesa;
    return { ...resultado, cacheHit: false };
  } finally {
    if (usarInFlight) {
      descargasEnCurso.delete(url);
    }
  }
}

export function limpiarCacheImagenes(): void {
  cacheImagenes.clear();
  descargasEnCurso.clear();
}
