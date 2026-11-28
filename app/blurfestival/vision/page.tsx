import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { leerConfig } from '@/lib/festival';
import { TextoResaltado } from '@/components/festival/TextoResaltado';
import { EscribeTexto } from '@/components/festival/Escribe';
import { DECO, SeccionMarca } from '@/components/festival/SeccionMarca';
import { MARCA_SEO, resumenFestival } from '@/lib/festival-seo';
import { descripcion } from '@/lib/seo';
import { leerTextos } from '@/lib/festival-idioma-servidor';

export async function generateMetadata(): Promise<Metadata> {
  const [{ t }, config] = await Promise.all([leerTextos(), leerConfig()]);
  if (!config) return { title: t.vision };
  return { title: t.vision, description: descripcion(`La visión detrás de ${MARCA_SEO}. ${resumenFestival(config)}`) };
}

/**
 * Texto corrido con palabras en color, como la página "Vision" de Basilar. Va
 * a todo el ancho (sin tope de caracteres) por pedido del equipo.
 */
export default async function FestivalVision() {
  const [config, { t }] = await Promise.all([leerConfig(), leerTextos()]);
  if (!config) notFound();

  return (
    <SeccionMarca
      tema="naranja"
      deco={DECO.vision}
      className="flex-1 px-4 sm:px-7 pt-6 sm:pt-10 pb-[62vw] sm:pb-[22vw] fest-entra"
    >
      <h1 className="fest-rotulo mb-8">
        <EscribeTexto texto={t.vision} /><span className="sr-only"> · BLUR Festival</span>
      </h1>
      {config.vision ? (
        <TextoResaltado
          texto={config.vision}
          className="text-[clamp(17px,1.6vw,24px)] leading-[1.4] tracking-[-0.01em]"
        />
      ) : (
        <p className="fest-mono text-sm opacity-60">{t.muyPronto}</p>
      )}
    </SeccionMarca>
  );
}
