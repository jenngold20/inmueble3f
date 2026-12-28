import { z } from 'zod';
import { InmuebleSchema } from './inmueble.schema';

/** Ids de los inmuebles guardados en "Mi Cartera", en el orden en que se agregaron. */
export const FavoritosSchema = z.array(InmuebleSchema.shape.id);
export type Favoritos = z.infer<typeof FavoritosSchema>;
