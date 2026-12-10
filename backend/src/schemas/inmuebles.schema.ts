import { z } from 'zod';
import {
  DOMINIOS_IMAGEN_PERMITIDOS,
  esUrlImagenPermitida,
} from '../../../shared/dist/index.js';

export { DOMINIOS_IMAGEN_PERMITIDOS, esUrlImagenPermitida };

export const ImagenProxyQuerySchema = z.object({
  url: z
    .string({ required_error: 'El parámetro url es obligatorio' })
    .trim()
    .url('La URL de la imagen es inválida')
    .refine(esUrlImagenPermitida, 'Dominio de imagen no permitido'),
});

export type ImagenProxyQuery = z.infer<typeof ImagenProxyQuerySchema>;
