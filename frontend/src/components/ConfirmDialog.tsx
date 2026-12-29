import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';

interface ConfirmDialogProps {
  titulo: string;
  mensaje: string;
  textoConfirmar: string;
  onConfirmar: () => void;
  onCancelar: () => void;
}

const BOTON_BASE =
  'min-h-11 cursor-pointer rounded-md px-4 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2';

/**
 * Confirmación para acciones destructivas (FRONTEND_GUIDELINES.md §2.2).
 * Se monta en <body> para no quedar recortado por contenedores con transform (ej. el Sidebar).
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  titulo,
  mensaje,
  textoConfirmar,
  onConfirmar,
  onCancelar,
}) => {
  const id = useId();
  const cancelarRef = useRef<HTMLButtonElement>(null);
  const confirmarRef = useRef<HTMLButtonElement>(null);
  const onCancelarRef = useRef(onCancelar);
  onCancelarRef.current = onCancelar;

  useEffect(() => {
    const origenFoco = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancelarRef.current?.focus();

    const manejarTeclado = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') {
        evento.preventDefault();
        // Evita que Escape cierre también la ficha abierta detrás del diálogo.
        evento.stopPropagation();
        onCancelarRef.current();
      } else if (evento.key === 'Tab') {
        // Solo hay dos controles: Tab alterna entre ellos sin salir del diálogo.
        evento.preventDefault();
        evento.stopPropagation();
        const destino = document.activeElement === cancelarRef.current ? confirmarRef : cancelarRef;
        destino.current?.focus();
      }
    };

    document.addEventListener('keydown', manejarTeclado, true);
    return () => {
      document.removeEventListener('keydown', manejarTeclado, true);
      document.body.style.overflow = overflowPrevio;
      if (origenFoco?.isConnected) {
        origenFoco.focus();
      }
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center p-4 font-sans">
      <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={onCancelar} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-titulo`}
        aria-describedby={`${id}-mensaje`}
        className="relative w-full max-w-sm rounded-lg bg-white p-5 shadow-2xl"
      >
        <h2 id={`${id}-titulo`} className="text-base font-bold text-slate-900">
          {titulo}
        </h2>
        <p id={`${id}-mensaje`} className="mt-2 text-sm text-slate-700">
          {mensaje}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelarRef}
            type="button"
            onClick={onCancelar}
            className={`${BOTON_BASE} border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 focus-visible:ring-municipal-500`}
          >
            Cancelar
          </button>
          <button
            ref={confirmarRef}
            type="button"
            onClick={onConfirmar}
            className={`${BOTON_BASE} bg-rose-700 text-white hover:bg-rose-800 focus-visible:ring-rose-700`}
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
