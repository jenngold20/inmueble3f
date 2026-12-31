import React from 'react';
import type { Inmueble } from '../schemas/inmueble.schema';
import { construirUrlWhatsApp } from '../utils/compartir';

interface BotonCompartirProps {
  inmueble: Inmueble;
}

/** Abre WhatsApp con el resumen del inmueble y el link a su ficha. Es un enlace para que no lo frene el bloqueador de ventanas. */
export const BotonCompartir: React.FC<BotonCompartirProps> = ({ inmueble }) => (
  <a
    href={construirUrlWhatsApp(inmueble, window.location.href)}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={`Compartir ${inmueble.direccion} por WhatsApp (se abre en otra pestaña)`}
    title="Compartir por WhatsApp"
    className="flex min-h-11 flex-1 cursor-pointer touch-manipulation items-center justify-center gap-2 rounded-md border border-slate-300 px-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-municipal-50 hover:text-municipal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-municipal-500 active:bg-municipal-100 motion-reduce:transition-none"
  >
    <svg
      className="h-6 w-6 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21" />
      <path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1" />
    </svg>
    Compartir
  </a>
);
