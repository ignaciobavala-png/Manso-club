import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { fechaCorta, leerConfig, leerFaq } from '@/lib/festival';
import { GaleriaLocacion } from '@/components/festival/GaleriaLocacion';
import { EscribeTexto } from '@/components/festival/Escribe';
import { DECO, SeccionMarca } from '@/components/festival/SeccionMarca';
import { MARCA_SEO, resumenFestival } from '@/lib/festival-seo';
import { descripcion } from '@/lib/seo';
import { leerTextos } from '@/lib/festival-idioma-servidor';

export async function generateMetadata(): Promise<Metadata> {
  const [{ t }, config] = await Promise.all([leerTextos(), leerConfig()]);
  if (!config) return { title: t.locacion.titulo };
  return { title: t.locacion.titulo, description: descripcion(`Cómo llegar a ${MARCA_SEO} Festival${config.lugar ? `, en ${config.lugar}` : ''}. ${resumenFestival(config)}`) };
}

/**
 * Las preguntas de Info & FAQ que hablan de cómo llegar (lancha, auto). La
 * página prometía "cómo llegar" en su descripción y no lo decía: Google la
 * veía casi vacía. Se toman de la FAQ del panel para no duplicar el copy ni
 * escribirlo en el código; si Ana cambia la respuesta, cambia acá también.
 * El patrón cubre las dos versiones de la FAQ (castellano e inglés).
 */
// Ojo con "llegar" suelto: "No me llegó el mail" también lo tiene.
const SOBRE_LLEGAR = /c[oó]mo lleg|lancha|en auto|estacionamiento|get there|boat|ferry|by car|parking/i;

/**
 * Como la página "Location" de Basilar, pero sin el texto grande: los datos
 * duros en una barra y abajo la galería de fotos en mosaico. El texto del panel
 * (`config.locacion`) se sacó a pedido del equipo porque repetía la barra.
 */
export default async function FestivalLocacion() {
  const [config, { t }, faq] = await Promise.all([leerConfig(), leerTextos(), leerFaq()]);
  if (!config) notFound();
  const comoLlegar = faq.filter(p => SOBRE_LLEGAR.test(p.titulo));

  const fecha = fechaCorta(config.fecha);
  const datos = [
    [t.locacion.donde, [config.lugar, config.direccion].filter(Boolean).join(', ')],
    [t.locacion.cuando, fecha],
    [t.locacion.horario, config.horario],
  ].filter((d): d is [string, string] => Boolean(d[1]));

  return (
    <SeccionMarca
      tema="gris"
      deco={DECO.locacion}
      className="flex-1 px-4 sm:px-7 pt-6 sm:pt-10 pb-20 sm:pb-24 fest-entra"
    >
      <h1 className="fest-rotulo mb-8">
        <EscribeTexto texto={t.locacion.titulo} /><span className="sr-only"> · BLUR Festival</span>
      </h1>

      {datos.length > 0 ? (
        <dl className="max-w-4xl grid sm:grid-cols-3 border-t border-[var(--fest-texto)]/15">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="py-4 pr-4 border-b border-[var(--fest-texto)]/15">
              <dt className="fest-mono text-[10px] uppercase tracking-[0.3em] opacity-55 mb-1.5">{etiqueta}</dt>
              <dd className="fest-angosta text-[22px] leading-tight">{valor}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="fest-mono text-sm opacity-60">{t.locacion.pronto}</p>
      )}

      {comoLlegar.length > 0 && (
        <section className="mt-12 sm:mt-16 max-w-4xl">
          <h2 className="fest-rotulo mb-6">{t.locacion.comoLlegar}</h2>
          <div className="grid sm:grid-cols-2 gap-x-14 gap-y-8">
            {comoLlegar.map(p => (
              <article key={p.id}>
                <h3 className="fest-angosta text-2xl leading-none mb-2">{p.titulo}</h3>
                <p className="text-[15px] leading-[1.55] opacity-80 whitespace-pre-line">{p.texto}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      {config.locacion_fotos.length > 0 && (
        <div className="mt-12 sm:mt-16">
          <GaleriaLocacion fotos={config.locacion_fotos} alt={config.lugar ?? t.locacion.alt} />
        </div>
      )}
    </SeccionMarca>
  );
}
