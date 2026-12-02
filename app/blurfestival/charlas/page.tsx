import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { fechaCorta, leerCharlas, leerConfig } from '@/lib/festival';
import { SeccionMarca, DECO } from '@/components/festival/SeccionMarca';
import { VisorFotos } from '@/components/festival/VisorFotos';
import { MARCA_SEO, resumenFestival } from '@/lib/festival-seo';
import { descripcion } from '@/lib/seo';
import { leerTextos } from '@/lib/festival-idioma-servidor';

export async function generateMetadata(): Promise<Metadata> {
  const [{ t }, config, charlas] = await Promise.all([leerTextos(), leerConfig(), leerCharlas()]);
  if (!config) return { title: t.charlas.titulo };
  const quienes = charlas.map(c => c.nombre.trim()).join(', ');
  return {
    title: t.charlas.titulo,
    description: descripcion(
      `${t.charlas.titulo} de ${MARCA_SEO}${quienes ? `: ${quienes}` : ''}. ${resumenFestival(config)}`
    ),
  };
}

/** Space Mono, la del menú: la que usa la placa para la fecha, el horario y los nombres. */
const MONO = 'font-[family-name:var(--font-fest-menu)]';

/**
 * El panel de charlas, armado como la placa de portada de la diseñadora
 * (zip "PANEL DE CHARLA"): la fecha en mono arriba, una fila por charla con
 * el retrato en círculo, el nombre en mono y el título en Helvetica bold, y
 * al pie el horario y PANEL DE CHARLAS en grande sobre la mancha naranja.
 *
 * Los títulos van tal como los escribieron (en minúsculas): no se pasan a
 * mayúsculas ni se "corrigen". Tocar el círculo abre la placa entera de esa
 * persona (`placa_url`). Se cargan en el panel (Festival → Panel de charlas).
 */
export default async function FestivalCharlas() {
  const [config, charlas, { t }] = await Promise.all([leerConfig(), leerCharlas(), leerTextos()]);
  if (!config) notFound();

  const fecha = fechaCorta(config.fecha)?.slice(0, 5); // "12.12", como en la placa
  // El visor recorre solo las placas cargadas; cada círculo sabe cuál es la suya.
  const placas = charlas.flatMap(c => (c.placa_url ? [c.placa_url] : []));
  const indicePlaca = (url: string | null) => (url ? placas.indexOf(url) : -1);

  return (
    <SeccionMarca tema="verde" deco={DECO.charlas} className="flex-1 fest-entra">
      {/* La mancha naranja difusa de la placa. Solo fondo: no la lee nadie. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-30%] bottom-[-12%] w-[120%] sm:right-[-12%] sm:bottom-[-30%] sm:w-[62%] aspect-square rounded-full blur-[70px] opacity-70 bg-[radial-gradient(closest-side,#F65200_0%,#F6520099_38%,transparent_72%)]"
      />

      <div className="relative px-4 sm:px-7 pt-6 sm:pt-10 pb-12 sm:pb-16">
        {fecha && <p className={`${MONO} font-normal text-[clamp(15px,1.4vw,22px)] tracking-[0.04em]`}>{fecha}</p>}

        {charlas.length === 0 ? (
          <p className="fest-mono text-sm opacity-60 mt-16">{t.charlas.pronto}</p>
        ) : (
          <VisorFotos fotos={placas} alt={t.charlas.titulo}>
            <ul className="mt-12 sm:mt-20 max-w-[1120px] space-y-10 sm:space-y-14">
              {charlas.map(c => {
                const placa = indicePlaca(c.placa_url);
                const retrato = c.foto_url && (
                  <Image
                    src={c.foto_url}
                    alt={c.nombre}
                    width={336}
                    height={336}
                    sizes="(min-width: 640px) 168px, 96px"
                    className="w-full h-full object-cover"
                  />
                );
                return (
                  <li
                    key={c.id}
                    className="grid grid-cols-[clamp(76px,13vw,168px)_1fr] gap-x-[clamp(16px,3.4vw,40px)] items-start"
                  >
                    {placa >= 0 ? (
                      <button
                        type="button"
                        data-foto={placa}
                        aria-label={t.charlas.ampliar(c.nombre)}
                        className="aspect-square rounded-full overflow-hidden bg-[var(--fest-texto)]/10 cursor-zoom-in transition-transform duration-300 hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fest-acento)]"
                      >
                        {retrato}
                      </button>
                    ) : (
                      <div className="aspect-square rounded-full overflow-hidden bg-[var(--fest-texto)]/10">{retrato}</div>
                    )}

                    <div className="min-w-0 pt-[clamp(4px,1.4vw,22px)]">
                      <h2>
                        <span className={`${MONO} block font-bold uppercase text-[clamp(12px,1.25vw,17px)] tracking-[0.04em]`}>
                          {c.nombre}
                        </span>
                        <span className="block mt-[0.35em] font-sans font-bold text-[clamp(24px,3.6vw,50px)] leading-[1.04] tracking-[-0.04em] text-balance">
                          {c.titulo}
                        </span>
                      </h2>
                      {c.bajada && (
                        <p className="mt-3 font-sans font-medium text-[var(--fest-acento)] text-[clamp(17px,1.7vw,24px)] leading-[1.2] tracking-[-0.02em]">
                          {c.bajada}
                        </p>
                      )}
                      {c.texto && (
                        <p className="mt-3 max-w-[62ch] text-[clamp(15px,1.25vw,18px)] leading-[1.55] opacity-80 whitespace-pre-line">
                          {c.texto}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </VisorFotos>
        )}

        <div className="mt-24 sm:mt-36">
          {config.charlas_horario && (
            <p className={`${MONO} font-normal text-[clamp(15px,1.4vw,22px)] tracking-[0.04em] opacity-60`}>
              {config.charlas_horario}
            </p>
          )}
          <h1 className="mt-2 font-sans font-medium uppercase text-[clamp(3rem,10vw,10rem)] leading-[0.88] tracking-[-0.055em]">
            {t.charlas.titulo}
            <span className="sr-only"> · BLUR Festival</span>
          </h1>
        </div>
      </div>
    </SeccionMarca>
  );
}
