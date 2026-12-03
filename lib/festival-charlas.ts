import type { Idioma } from '@/lib/festival-idioma';

/**
 * Panel de charlas de /blurfestival/charlas, fijo en el código.
 *
 * Sale de las placas de la diseñadora (zip "PANEL DE CHARLA", 30/11) y va tal
 * como lo escribieron: títulos en minúsculas, sin pasar a mayúsculas ni
 * "corregir". Por ahora es una página sola, sin tabla ni panel: para cambiar un
 * texto se edita acá.
 *
 * Cada charla trae su versión en inglés en `en` (traducción nuestra, no de la
 * diseñadora; mismo criterio de minúsculas). La página elige con
 * `charlasEnIdioma`; el nombre no se traduce.
 *
 * La versión editable desde el panel (tabla `festival_charlas` + pantalla en
 * Festival) está en la rama `festival/charlas-panel`. La tabla ya existe en
 * producción con estos mismos datos, pero main no la lee.
 *
 * Las imágenes están en Storage (flyers/festival/charlas), no en `public/`:
 * `retrato` (`*-completa.webp`, 1080×1350) es la foto limpia de cada uno (zip
 * "PANEL DE CHARLAS") recortada a 4:5 con el encuadre de la placa, lo más
 * abierta posible: Ana pidió verlas enteras, sin el primer plano de antes
 * (`*-vertical.webp`, recorte de la placa, ya no se usa). Las placas enteras
 * también están (`*-placa.webp`) pero la página no las usa: las fotos no se
 * clickean.
 */

const STORAGE = 'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas';

interface TextosCharla {
  titulo: string;
  /** Línea aparte, en el color de acento. Solo la placa de Emilse la tiene. */
  bajada?: string;
  texto: string;
}

export interface Charla extends TextosCharla {
  nombre: string;
  retrato: string;
  en: TextosCharla;
}

/** Horario del panel; la fecha es la del festival (`festival_config.fecha`). */
export const CHARLAS_HORARIO: Record<Idioma, string> = { es: '15 a 18 hs', en: '3 to 6 pm' };

export const CHARLAS: Charla[] = [
  {
    nombre: 'Emilse Garzón',
    titulo: 'del panóptico al hacktivismo',
    bajada: '¿cómo hackear el sistema que nos observa?',
    texto: 'Emilse es periodista de investigación especializada en tecnología, ciberseguridad e IA, divulgadora y docente.',
    retrato: `${STORAGE}/emilse-garzon-completa.webp`,
    en: {
      titulo: 'from the panopticon to hacktivism',
      bajada: 'how do we hack the system that watches us?',
      texto:
        'Emilse is an investigative journalist specializing in technology, cybersecurity and AI, a science communicator and a teacher.',
    },
  },
  {
    nombre: 'Mateo Tiscornia',
    titulo: 'volver a nosotros en tiempos de redes sociales',
    texto: 'Una charla experiencial para mirar de frente qué buscamos en las redes y qué nos perdemos mientras tanto.',
    retrato: `${STORAGE}/mateo-tiscornia-completa.webp`,
    en: {
      titulo: 'coming back to ourselves in the age of social media',
      texto: 'An experiential talk to look squarely at what we seek on social media and what we miss along the way.',
    },
  },
  {
    nombre: 'Majo Gómez',
    titulo: '¿estamos cultivando espacio para crear?',
    texto:
      'El cuerpo como puerta de entrada, la pausa frente al hacer, y por qué a veces, para crear algo nuevo, primero hay que hacer espacio. Majo es profesora de yoga e instructora de meditación.',
    retrato: `${STORAGE}/majo-gomez-completa.webp`,
    en: {
      titulo: 'are we cultivating space to create?',
      texto:
        'The body as a way in, the pause in the face of doing, and why sometimes, to create something new, we first have to make space. Majo is a yoga teacher and meditation instructor.',
    },
  },
  {
    nombre: 'Matt Cianfo',
    titulo: 'la gestión cultural como práctica comunicacional',
    texto:
      'Cómo comunicar deja de ser lo que pasa después y se vuelve parte del ADN de un proyecto. Matt es gestor cultural y coordinador artístico de Artlab y MUTEK Argentina.',
    retrato: `${STORAGE}/matt-cianfo-completa.webp`,
    en: {
      titulo: 'cultural management as a communication practice',
      texto:
        'How communication stops being an afterthought and becomes part of a project’s DNA. Matt is a cultural manager and artistic coordinator at Artlab and MUTEK Argentina.',
    },
  },
];

/** Las charlas con título, bajada y texto en el idioma pedido. */
export const charlasEnIdioma = (idioma: Idioma) =>
  CHARLAS.map(({ en, ...c }) => (idioma === 'en' ? { ...c, ...en } : c));
