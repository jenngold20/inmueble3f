import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolverDirectorio } from '../../../backend/src/utils/paths.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '../../..');

function resolverDesdeRaiz(subruta: string, descripcion: string): string {
  return resolverDirectorio(
    [
      path.resolve(ROOT_DIR, subruta),
      path.resolve(process.cwd(), subruta),
      path.resolve(process.cwd(), '..', subruta),
    ],
    descripcion
  );
}

export const resolverFixturesHtmlDir = (): string =>
  resolverDesdeRaiz('data/html-fixtures', 'el directorio data/html-fixtures');

export const resolverDataDir = (): string =>
  resolverDesdeRaiz('data', 'el directorio /data');

export const resolverFrontendMocksDir = (): string =>
  resolverDesdeRaiz('frontend/src/mocks', 'el directorio frontend/src/mocks');
