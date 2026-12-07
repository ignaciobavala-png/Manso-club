import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { leerConfig, leerEntradas } from '@/lib/festival';
import { mediosDePago } from '@/lib/festival-compra';
import { urlExteriorGestion, urlTransferenciaGestion } from '@/lib/gestion-entradas';
import { getCotizacionDolar } from '@/lib/dolar';
import { TablaTickets } from '@/components/festival/TablaTickets';
import { VideoBlur } from '@/components/festival/VideoBlur';
import { SeccionMarca } from '@/components/festival/SeccionMarca';
import { fechaLarga, MARCA_SEO, resumenFestival } from '@/lib/festival-seo';
import { descripcion } from '@/lib/seo';
import { leerTextos } from '@/lib/festival-idioma-servidor';
import { VIDEO_YA, VIDEO_YA_ABAJO } from '@/lib/festival-ya';

/**
 * Compra rápida: a donde lleva el QR de los vendedores (`/blurfestival/ya/qr`).
 * Video, tickets, video: el que llega escaneando tiene que poder comprar sin
 * buscar nada. No se indexa (para Google ya está /tickets).
 */
export async function generateMetadata(): Promise<Metadata> {
  const [{ t }, config] = await Promise.all([leerTextos(), leerConfig()]);
  return {
    title: t.tickets.titulo,
    description: config ? descripcion(`Entradas para ${MARCA_SEO}. ${resumenFestival(config)}`) : undefined,
    robots: { index: false, follow: true },
  };
}

export default async function FestivalCompraRapida() {
  const [config, entradas, { t }] = await Promise.all([leerConfig(), leerEntradas(), leerTextos()]);
  if (!config) notFound();
  const medios = await mediosDePago(config);
  const cotizacion = medios.includes('cripto') ? await getCotizacionDolar().then(c => c.venta, () => null) : null;
  const datos = [fechaLarga(config.fecha), config.horario, config.lugar].filter(Boolean);

  return (
    <div className="flex-1 flex flex-col fest-entra">
      <VideoBlur src={VIDEO_YA.src} poster={VIDEO_YA.poster} />

      {datos.length > 0 && (
        <p className="bg-[var(--fest-acento)] text-[var(--fest-fondo)] fest-menu uppercase text-[13px] sm:text-[15px] leading-tight px-4 sm:px-7 py-2.5 flex flex-wrap gap-x-4 gap-y-1">
          {datos.map(d => (
            <span key={d}>{d}</span>
          ))}
        </p>
      )}

      <SeccionMarca tema="crema" className="px-4 sm:px-7 pt-6 sm:pt-10 pb-10 sm:pb-14">
        <div id="tickets" className="w-full max-w-[980px] mx-auto scroll-mt-4">
          <h1 className="fest-rotulo mb-6 sm:mb-8">
            {t.tickets.titulo}
            <span className="sr-only"> · BLUR Festival</span>
          </h1>
          <TablaTickets
            entradas={entradas}
            aviso={config.aviso}
            medios={medios}
            cotizacion={cotizacion}
            urlTransferencia={urlTransferenciaGestion()}
            urlExterior={urlExteriorGestion()}
          />
        </div>
      </SeccionMarca>

      <VideoBlur src={VIDEO_YA_ABAJO.src} poster={VIDEO_YA_ABAJO.poster} diferido />

      <div className="px-4 sm:px-7 py-8 pb-24 sm:pb-10 flex flex-wrap gap-x-8 gap-y-3 fest-menu text-[15px] uppercase">
        <a href="#tickets" className="fest-chevron text-[var(--fest-acento)] hover:text-[var(--fest-texto)] transition-colors">
          {t.menu['/blurfestival/tickets']}
        </a>
        <Link href="/blurfestival" className="fest-chevron text-[var(--fest-acento)] hover:text-[var(--fest-texto)] transition-colors">
          BLUR
        </Link>
        <Link href="/blurfestival/mis-entradas" className="fest-chevron text-[var(--fest-acento)] hover:text-[var(--fest-texto)] transition-colors">
          {t.tickets.recuperar}
        </Link>
      </div>
    </div>
  );
}
