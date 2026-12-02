/**
 * Panel de charlas de /blurfestival/charlas, fijo en el código.
 *
 * Sale de las placas de la diseñadora (zip "PANEL DE CHARLA", 30/11) y va tal
 * como lo escribieron: títulos en minúsculas, sin pasar a mayúsculas ni
 * "corregir". Por ahora es una página sola, sin tabla ni panel: para cambiar un
 * texto se edita acá.
 *
 * La versión editable desde el panel (tabla `festival_charlas` + pantalla en
 * Festival) está en la rama `festival/charlas-panel`. La tabla ya existe en
 * producción con estos mismos datos, pero main no la lee.
 *
 * Las imágenes están en Storage (flyers/festival/charlas), no en `public/`:
 * `retrato` es un recorte cuadrado de la placa para el círculo (la diseñadora
 * mandó las piezas con el texto encima, no las fotos sueltas) y `placa` es la
 * placa entera de Instagram, que se abre en grande al tocar el círculo.
 */

const STORAGE = 'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas';

export interface Charla {
  nombre: string;
  titulo: string;
  /** Línea aparte, en el color de acento. Solo la placa de Emilse la tiene. */
  bajada?: string;
  texto: string;
  retrato: string;
  placa: string;
}

/** Horario del panel; la fecha es la del festival (`festival_config.fecha`). */
export const CHARLAS_HORARIO = '15 a 18 hs';

export const CHARLAS: Charla[] = [
  {
    nombre: 'Emilse Garzón',
    titulo: 'del panóptico al hacktivismo',
    bajada: '¿cómo hackear el sistema que nos observa?',
    texto: 'Emilse es periodista de investigación especializada en tecnología, ciberseguridad e IA, divulgadora y docente.',
    retrato: `${STORAGE}/emilse-garzon-retrato.webp`,
    placa: `${STORAGE}/emilse-garzon-placa.webp`,
  },
  {
    nombre: 'Mateo Tiscornia',
    titulo: 'volver a nosotros en tiempos de redes sociales',
    texto: 'Una charla experiencial para mirar de frente qué buscamos en las redes y qué nos perdemos mientras tanto.',
    retrato: `${STORAGE}/mateo-tiscornia-retrato.webp`,
    placa: `${STORAGE}/mateo-tiscornia-placa.webp`,
  },
  {
    nombre: 'Majo Gómez',
    titulo: '¿estamos cultivando espacio para crear?',
    texto:
      'El cuerpo como puerta de entrada, la pausa frente al hacer, y por qué a veces, para crear algo nuevo, primero hay que hacer espacio. Majo es profesora de yoga e instructora de meditación.',
    retrato: `${STORAGE}/majo-gomez-retrato.webp`,
    placa: `${STORAGE}/majo-gomez-placa.webp`,
  },
  {
    nombre: 'Matt Cianfo',
    titulo: 'la gestión cultural como práctica comunicacional',
    texto:
      'Cómo comunicar deja de ser lo que pasa después y se vuelve parte del ADN de un proyecto. Matt es gestor cultural y coordinador artístico de Artlab y MUTEK Argentina.',
    retrato: `${STORAGE}/matt-cianfo-retrato.webp`,
    placa: `${STORAGE}/matt-cianfo-placa.webp`,
  },
];
