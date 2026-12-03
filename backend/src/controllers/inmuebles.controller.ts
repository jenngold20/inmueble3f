import type { NextFunction, Request, Response } from 'express';
import type { ImagenProxyQuery } from '../schemas/inmuebles.schema.js';
import { obtenerImagenProxiada } from '../services/imagen-proxy.service.js';

/**
 * Proxy seguro con caché para servir imágenes de portales inmobiliarios
 * evitando bloqueos ORB/CORB en navegadores.
 */
export const getImagenProxy = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { url } = req.query as ImagenProxyQuery;
    const imagen = await obtenerImagenProxiada(url);

    res.setHeader('Content-Type', imagen.contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Cache', imagen.cacheHit ? 'HIT' : 'MISS');

    res.status(200).send(imagen.buffer);
  } catch (error) {
    next(error);
  }
};
