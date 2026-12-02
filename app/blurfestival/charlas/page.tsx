import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { fechaCorta, leerConfig } from '@/lib/festival';
import { CHARLAS, CHARLAS_HORARIO } from '@/lib/festival-charlas';
import { SeccionMarca, DECO } from '@/components/festival/SeccionMarca';
import { VisorFotos } from '@/components/festival/VisorFotos';
import { MARCA_SEO, resumenFestival } from '@/lib/festival-seo';
import { descripcion } from '@/lib/seo';
import { leerTextos } from '@/lib/festival-idioma-servidor';

export async function generateMetadata(): Promise<Metadata> {
  const [{ t }, config] = await Promise.all([leerTextos(), leerConfig()]);
  if (!config) return { title: t.charlas.titulo };
  const quienes = CHARLAS.map(c => c.nombre.trim()).join(', ');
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
 * El panel de charlas, con los elementos de la placa de portada de la
 * diseñadora (zip "PANEL DE CHARLA") pero ordenados para que impacte de
 * entrada: arriba la fecha y el horario en mono y PANEL DE CHARLAS gigante
 * sobre la mancha naranja; debajo, los cuatro expositores en columnas
 * (círculo, nombre en mono, título en Helvetica bold y su texto). En una
 * pantalla de escritorio entra todo sin scrollear; en el celular cada charla
 * es una fila, como en la placa.
 *
 * Los títulos van tal como los escribieron (en minúsculas): no se pasan a
 * mayúsculas ni se "corrigen". Tocar el círculo abre la placa entera de esa
 * persona. Los datos están fijos en `lib/festival-charlas.ts`.
 */
export default async function FestivalCharlas() {
  const [config, { t }] = await Promise.all([leerConfig(), leerTextos()]);
  if (!config) notFound();

  const fecha = fechaCorta(config.fecha)?.slice(0, 5); // "12.12", como en la placa
  // El visor recorre las placas en el orden de la lista: el círculo i abre la placa i.
  const placas = CHARLAS.map(c => c.placa);

  return (
    <SeccionMarca tema="verde" deco={DECO.charlas} className="flex-1 fest-entra">
      {/* La mancha naranja difusa de la placa, detrás del título. Solo fondo. */}
      <div
        aria-hidden
        className="pointer-events-none absolute right-[-45%] top-[-6%] w-[130%] sm:right-[-8%] sm:top-[-28%] sm:w-[58%] aspect-square rounded-full blur-[70px] opacity-75 bg-[radial-gradient(closest-side,#F65200_0%,#F6520099_38%,transparent_72%)]"
      />

      <div className="relative px-4 sm:px-7 pt-6 sm:pt-8 pb-14 sm:pb-12">
        <p className={`${MONO} flex gap-x-6 text-[clamp(14px,1.3vw,20px)] tracking-[0.04em]`}>
          {fecha && <span>{fecha}</span>}
          <span className="opacity-70">{CHARLAS_HORARIO}</span>
        </p>
        <h1 className="mt-2 font-sans font-medium uppercase text-[clamp(3.4rem,min(9.5vw,16vh),10rem)] leading-[0.86] tracking-[-0.055em]">
          {t.charlas.titulo}
          <span className="sr-only"> · BLUR Festival</span>
        </h1>

        <VisorFotos fotos={placas} alt={t.charlas.titulo}>
          <ul className="mt-10 sm:mt-[clamp(32px,6vh,64px)] grid gap-y-9 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-4 lg:gap-x-[clamp(20px,2.4vw,44px)]">
            {CHARLAS.map((c, i) => (
              <li
                key={c.nombre}
                className="grid grid-cols-[clamp(76px,24vw,112px)_1fr] gap-x-4 items-start sm:block"
              >
                <button
                  type="button"
                  data-foto={i}
                  aria-label={t.charlas.ampliar(c.nombre)}
                  className="block aspect-square w-full sm:w-[min(100%,26vh,230px)] rounded-full overflow-hidden bg-[var(--fest-texto)]/10 cursor-zoom-in transition-transform duration-300 hover:scale-[1.04] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--fest-acento)]"
                >
                  <Image
                    src={c.retrato}
                    alt={c.nombre}
                    width={460}
                    height={460}
                    sizes="(min-width: 640px) 230px, 112px"
                    className="w-full h-full object-cover"
                  />
                </button>

                <div className="min-w-0 sm:mt-5">
                  <h2>
                    <span className={`${MONO} block font-bold uppercase text-[clamp(12px,1vw,15px)] tracking-[0.04em]`}>
                      {c.nombre}
                    </span>
                    <span className="block mt-[0.4em] font-sans font-bold text-[clamp(21px,1.9vw,30px)] leading-[1.06] tracking-[-0.035em] text-balance">
                      {c.titulo}
                    </span>
                  </h2>
                  {c.bajada && (
                    <p className="mt-2 font-sans font-medium text-[var(--fest-acento)] text-[clamp(15px,1.15vw,18px)] leading-[1.25] tracking-[-0.01em]">
                      {c.bajada}
                    </p>
                  )}
                  <p className="mt-2.5 text-[clamp(14px,0.95vw,15px)] leading-[1.5] opacity-75">{c.texto}</p>
                </div>
              </li>
            ))}
          </ul>
        </VisorFotos>
      </div>
    </SeccionMarca>
  );
}
