import { Router } from 'express';
import { catastroRouter } from './catastro.routes.js';
import { healthRouter } from './health.routes.js';
import { ingestaRouter } from './ingesta.routes.js';
import { inmueblesRouter } from './inmuebles.routes.js';
import { scrapersRouter } from './scrapers.routes.js';

export const apiRouter = Router();

apiRouter.use('/catastro', catastroRouter);
apiRouter.use('/health', healthRouter);
apiRouter.use('/ingesta', ingestaRouter);
apiRouter.use('/inmuebles', inmueblesRouter);
apiRouter.use('/scrapers', scrapersRouter);

