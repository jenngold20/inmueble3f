import { Router } from 'express';
import { getImagenProxy } from '../controllers/inmuebles.controller.js';
import { validateSchema } from '../middlewares/validateSchema.js';
import { ImagenProxyQuerySchema } from '../schemas/inmuebles.schema.js';

export const inmueblesRouter = Router();

inmueblesRouter.get('/imagen', validateSchema(ImagenProxyQuerySchema, 'query'), getImagenProxy);
