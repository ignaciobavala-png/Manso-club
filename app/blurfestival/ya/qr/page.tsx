import type { Metadata } from 'next';
import QRCode from 'qrcode';
import { SeccionMarca } from '@/components/festival/SeccionMarca';
import { CompartirLinkYa } from '@/components/festival/CompartirLinkYa';
import { URL_YA } from '@/lib/festival-ya';

export const metadata: Metadata = { title: 'QR · compra rápida', robots: { index: false, follow: false } };

/**
 * El QR para los vendedores: apunta a la compra rápida (`/blurfestival/ya`).
 * Negro sobre blanco y con margen, que es lo que mejor lee cualquier cámara.
 * Se baja en PNG (para el celular / WhatsApp) o en SVG (para imprenta, escala
 * sin perder). La dirección es siempre la de producción (`URL_YA`).
 */
export default async function QrCompraRapida() {
  const opciones = { errorCorrectionLevel: 'M' as const, margin: 2, color: { dark: '#000000', light: '#FFFFFF' } };
  const [png, svg] = await Promise.all([
    QRCode.toDataURL(URL_YA, { ...opciones, width: 1200 }),
    QRCode.toString(URL_YA, { ...opciones, type: 'svg' }),
  ]);
  const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

  return (
    <SeccionMarca tema="crema" className="flex-1 px-4 sm:px-7 pt-6 sm:pt-10 pb-16">
      <div className="w-full max-w-[520px] mx-auto flex flex-col items-center text-center gap-6">
        <h1 className="fest-rotulo">QR</h1>
        <p className="text-lg leading-snug">
          Escaneando este QR se llega directo a comprar la entrada. Mostralo desde el celular o imprimilo.
        </p>

        <img src={png} alt={`QR a ${URL_YA}`} width={1200} height={1200} className="w-full max-w-[420px] h-auto bg-white p-2" />

        <p className="fest-mono text-sm break-all">{URL_YA}</p>

        <div className="flex flex-wrap justify-center gap-3 fest-menu uppercase text-[15px]">
          <a href={png} download="blur-qr.png" className="bg-[var(--fest-acento)] text-[var(--fest-fondo)] px-3 py-2 hover:bg-[var(--fest-texto)] transition-colors">
            Bajar PNG
          </a>
          <a href={svgUrl} download="blur-qr.svg" className="border-2 border-[var(--fest-texto)] px-3 py-1.5 hover:bg-[var(--fest-texto)] hover:text-[var(--fest-fondo)] transition-colors">
            Bajar SVG (imprenta)
          </a>
        </div>

        <CompartirLinkYa url={URL_YA} />
      </div>
    </SeccionMarca>
  );
}
