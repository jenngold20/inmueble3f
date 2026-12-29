import { TestRunner } from './test-helpers.js';
import { InmuebleSchema, type Aviso, type Inmueble } from '../schemas/inmueble.schema.js';
import { construirEnlaceInmueble, construirMensajeInmueble, construirUrlWhatsApp } from '../utils/compartir.js';
import { leerEstadoURL } from '../utils/filtros-url.js';
import { formatearPrecio } from '../utils/format.js';

/* ==========================================================================
   SUITE DE PRUEBAS DE COMPARTIR POR WHATSAPP (CARD-UI-16)
   ========================================================================== */

const runner = new TestRunner('COMPARTIR POR WHATSAPP');

const ID = '11111111-1111-4111-8111-111111111111';
const BASE = 'https://inmuebles.example/';

const crearInmueble = (cambios: Partial<Inmueble> = {}, cambiosAviso: Partial<Aviso> = {}): Inmueble =>
  InmuebleSchema.parse({
    id: ID,
    direccion: 'Av. San Martín 2450',
    localidad: 'Caseros',
    lat: -34.6061,
    lng: -58.5645,
    superficieTotalM2: 1200,
    superficieCubiertaM2: 160,
    tipo: 'local',
    zonaCodigo: 'C1',
    macrozona: null,
    avisos: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        fuente: 'argenprop',
        url: 'https://portal.example/aviso',
        titulo: 'Local en Caseros',
        precio: 145000,
        moneda: 'USD',
        operacion: 'alquiler',
        comercializadora: null,
        contactoTelefono: null,
        fechaVistoUltimaVez: '2026-12-01T12:00:00.000Z',
        estado: 'activo',
        fotos: [],
        ...cambiosAviso,
      },
    ],
    ...cambios,
  });

// Enlace a la ficha
const enlace = construirEnlaceInmueble(ID, BASE);
runner.assert(enlace === `${BASE}?inmueble=${ID}`, 'Arma el link directo a la ficha', enlace);
runner.assert(leerEstadoURL(new URL(enlace).search).inmuebleId === ID, 'La plataforma reconoce el inmueble del link');
runner.assert(
  construirEnlaceInmueble(ID, `${BASE}?tipo=galpon&inmueble=otro#mapa`) === enlace,
  'Descarta filtros, otro inmueble y hash de la URL actual',
);
runner.assert(
  construirEnlaceInmueble(ID, `${BASE}app/`) === `${BASE}app/?inmueble=${ID}`,
  'Conserva la ruta si la plataforma no está en la raíz',
);

// Mensaje
const completo = construirMensajeInmueble(crearInmueble(), BASE);
runner.assert(
  completo ===
    [
      '*Local comercial en alquiler*',
      'Av. San Martín 2450, Caseros',
      `Precio: ${formatearPrecio(145000, 'USD')}`,
      'Superficie cubierta: 160 m²',
      'Zonificación: C1 (Área de Centralidad)',
      '',
      `Ver la ficha: ${enlace}`,
    ].join('\n'),
  'Arma el mensaje completo',
);
runner.assert(
  construirMensajeInmueble(crearInmueble({}, { precio: null }), BASE).includes('Precio: Consultar\n'),
  'Sin precio indica "Consultar"',
);
runner.assert(
  construirMensajeInmueble(crearInmueble({ superficieCubiertaM2: null }), BASE).includes('Superficie total: 1.200 m²'),
  'Sin superficie cubierta usa la total',
);
runner.assert(
  construirMensajeInmueble(crearInmueble({ direccion: 'Bermúdez 4600, Caseros' }), BASE).includes('\nBermúdez 4600, Caseros\n'),
  'No repite la localidad si la dirección ya termina con ella',
);
runner.assert(
  construirMensajeInmueble(crearInmueble({ direccion: 'Caseros 1200' }), BASE).includes('\nCaseros 1200, Caseros\n'),
  'Agrega la localidad si solo coincide con el nombre de la calle',
);

const minimo = construirMensajeInmueble(
  crearInmueble({ superficieCubiertaM2: null, superficieTotalM2: null, zonaCodigo: null }),
  BASE,
);
runner.assert(!minimo.includes('Superficie'), 'Sin superficie omite la línea');
runner.assert(!minimo.includes('Zonificación'), 'Sin zona omite la línea');
runner.assert(!/null|undefined/.test(minimo), 'No muestra valores vacíos');

// URL de WhatsApp
const especial = crearInmueble({ direccion: 'Ntra. Sra. de la Merced 100 & Ñandú #2 (50% + PB)' });
const urlWhatsApp = construirUrlWhatsApp(especial, BASE);
runner.assert(urlWhatsApp.startsWith('https://wa.me/?text='), 'Apunta a wa.me sin destinatario fijo');
runner.assert(
  new URL(urlWhatsApp).searchParams.get('text') === construirMensajeInmueble(especial, BASE),
  'Tildes, ñ, &, #, % y + llegan intactos',
);
runner.assert(new URL(urlWhatsApp).hash === '', 'El # de la dirección no corta el mensaje');

runner.imprimirResumen();
