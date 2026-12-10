import type { NextFunction, Request, Response } from 'express';
import type { ConsultaParcelaQuery } from '../schemas/catastro.schema.js';
import { consultarParcelaPorCoordenada } from '../services/catastro.service.js';

/**
 * Devuelve datos catastrales y urbanísticos orientativos de la parcela
 * correspondiente a las coordenadas indicadas dentro de Tres de Febrero.
 */
export const getParcelaPorCoordenada = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { lat, lng } = req.query as unknown as ConsultaParcelaQuery;
    const datos = await consultarParcelaPorCoordenada(lat, lng);

    res.status(200).json({
      success: true,
      data: datos,
    });
  } catch (error) {
    next(error);
  }
};
