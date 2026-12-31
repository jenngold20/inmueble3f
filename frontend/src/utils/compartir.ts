import { ESTADO_AVISO_LABEL, OPERACION_LABEL, TIPO_LABEL } from '../constants/inmuebles';
import { ZONA_INFO } from '../constants/zonas';
import { FILTROS_INICIALES } from '../schemas/filtros.schema';
import type { Inmueble } from '../schemas/inmueble.schema';
import { escribirEstadoURL } from './filtros-url';
import { formatearM2, formatearPrecio } from './format';
import { obtenerAvisoPrincipal, obtenerSuperficieDestacada } from './inmueble';

/* ==========================================================================
   COMPARTIR UN INMUEBLE POR WHATSAPP (CARD-UI-16)
   Funciones puras: la dirección de la plataforma se recibe por parámetro.
   ========================================================================== */

const WHATSAPP_URL = 'https://wa.me/';

/**
 * Link directo a la ficha. Descarta los filtros y el hash de `urlPlataforma`: si viajaran
 * en el link, un filtro que no coincida con el inmueble cerraría la ficha al abrirlo.
 */
export const construirEnlaceInmueble = (inmuebleId: string, urlPlataforma: string): string => {
  const url = new URL(urlPlataforma);
  url.search = escribirEstadoURL(FILTROS_INICIALES, inmuebleId);
  url.hash = '';
  return url.toString();
};

const normalizar = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

/** Dirección con localidad, sin repetirla cuando el portal ya la incluyó al final de la dirección. */
const formatearUbicacion = ({ direccion, localidad }: Inmueble): string => {
  // Los portales pueden traer espacios de más o una coma suelta al final.
  const limpia = direccion.replace(/\s+/g, ' ').replace(/[\s,]+$/, '').trim();
  const coma = limpia.lastIndexOf(',');
  const repiteLocalidad = coma !== -1 && normalizar(limpia.slice(coma + 1)) === normalizar(localidad);
  const calle = repiteLocalidad ? limpia.slice(0, coma).trim() : limpia;

  return [calle, localidad.trim()].filter((parte) => parte !== '').join(', ');
};

/** Resumen legible del inmueble. Los datos sin informar se omiten, salvo el precio ("Consultar"). */
export const construirMensajeInmueble = (inmueble: Inmueble, urlPlataforma: string): string => {
  const aviso = obtenerAvisoPrincipal(inmueble);
  const superficie = obtenerSuperficieDestacada(inmueble);

  const lineas = [
    `*${TIPO_LABEL[inmueble.tipo]} en ${OPERACION_LABEL[aviso.operacion].toLowerCase()}*`,
    formatearUbicacion(inmueble),
    `Precio: ${formatearPrecio(aviso.precio, aviso.moneda)}`,
  ];

  // El aviso principal solo es inactivo cuando el inmueble no tiene ninguno activo.
  if (aviso.estado !== 'activo') {
    lineas.push(`Sin avisos activos: el último está ${ESTADO_AVISO_LABEL[aviso.estado]}`);
  }
  if (superficie !== null) {
    lineas.push(`Superficie ${superficie.tipo}: ${formatearM2(superficie.valor)}`);
  }
  if (inmueble.zonaCodigo !== null) {
    lineas.push(`Zonificación: ${inmueble.zonaCodigo} (${ZONA_INFO[inmueble.zonaCodigo].etiqueta})`);
  }

  lineas.push('', `Ver la ficha: ${construirEnlaceInmueble(inmueble.id, urlPlataforma)}`);
  return lineas.join('\n');
};

/** URL que abre WhatsApp (app o web) con el mensaje ya escrito, para elegir a quién enviarlo. */
export const construirUrlWhatsApp = (inmueble: Inmueble, urlPlataforma: string): string =>
  `${WHATSAPP_URL}?text=${encodeURIComponent(construirMensajeInmueble(inmueble, urlPlataforma))}`;
