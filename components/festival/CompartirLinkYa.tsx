'use client';

import { useState } from 'react';

/** Copiar el link de compra rápida o mandarlo por WhatsApp, para los vendedores. */
export function CompartirLinkYa({ url }: { url: string }) {
  const [copiado, setCopiado] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* sin permiso de portapapeles: el link igual está a la vista para copiarlo a mano */
    }
  };

  const whatsapp = `https://wa.me/?text=${encodeURIComponent(`Entradas para BLUR 👉 ${url}`)}`;

  return (
    <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 fest-menu uppercase text-[15px]">
      <button type="button" onClick={copiar} className="uppercase fest-chevron text-[var(--fest-acento)] hover:text-[var(--fest-texto)] transition-colors">
        {copiado ? 'Copiado' : 'Copiar link'}
      </button>
      <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="fest-chevron text-[var(--fest-acento)] hover:text-[var(--fest-texto)] transition-colors">
        Mandar por WhatsApp
      </a>
    </div>
  );
}
