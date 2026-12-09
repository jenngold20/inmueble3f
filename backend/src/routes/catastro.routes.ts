import { Router } from 'express';
import { getParcelaPorCoordenada } from '../controllers/catastro.controller.js';
import { validateSchema } from '../middlewares/validateSchema.js';
import { ConsultaParcelaQuerySchema } from '../schemas/catastro.schema.js';

export const catastroRouter = Router();

catastroRouter.get(
  '/parcela',
  validateSchema(ConsultaParcelaQuerySchema, 'query'),
  getParcelaPorCoordenada
);
