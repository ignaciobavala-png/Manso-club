import { SITE_URL } from '@/lib/constants';

/**
 * Compra rápida de BLUR (/blurfestival/ya): la página a la que lleva el QR que
 * reparten los vendedores. Video, tickets, video, sin nada más en el medio.
 *
 * Los videos están en Storage (flyers/festival/ya), no en `public/`: son binarios
 * pesados. Se subieron comprimidos a 960px, H.264 con faststart (4 y 8 MB; los
 * originales pesaban más de 40 MB). Para cambiarlo, subir otro con el mismo nombre (o
 * cambiar la URL acá) y su poster, que es lo que se ve hasta que arranca.
 */
const STORAGE = 'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/ya';

/** El de arriba: cabina, el delta y la fecha. */
export const VIDEO_YA = {
  src: `${STORAGE}/blur-video.mp4`,
  poster: `${STORAGE}/blur-video-poster.jpg`,
};

/** El de abajo, después de los tickets (vino en HEVC: se pasó a H.264, que lee cualquier navegador). */
export const VIDEO_YA_ABAJO = {
  src: `${STORAGE}/blur-video-2.mp4`,
  poster: `${STORAGE}/blur-video-2-poster.jpg`,
};

export const RUTA_YA = '/blurfestival/ya';

/** La dirección que va en el QR: siempre la de producción, aunque se genere desde un preview. */
export const URL_YA = `${SITE_URL}${RUTA_YA}`;
