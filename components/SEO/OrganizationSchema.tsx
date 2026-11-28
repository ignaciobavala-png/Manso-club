import { SITE_URL } from '@/lib/constants';
import { LUGAR, ORG_ID } from '@/lib/seo';
import { JsonLd } from './JsonLd';

/**
 * Manso como lugar físico (LocalBusiness) y no solo como marca: es lo que
 * Google usa para el mapa y las búsquedas "cerca de mí". Los horarios no van
 * porque no están cargados en ningún lado; mejor ninguno que uno inventado.
 *
 * Dos tipos: LocalBusiness (cowork) y EventVenue (los eventos del finde).
 * "CoworkingSpace" no existe en schema.org. El `@id` es el mismo que usa el
 * festival como organizador, así que tiene que seguir siendo LocalBusiness.
 * `hasMap` y la ficha de Maps en `sameAs` atan este nodo a la ficha de Google.
 */
export function OrganizationSchema() {
  return (
    <JsonLd
      data={{
        '@type': ['LocalBusiness', 'EventVenue'],
        '@id': ORG_ID,
        name: 'Manso Club',
        description:
          'Club creativo en Colegiales, Buenos Aires: cowork durante la semana y espacio cultural con talleres, música, arte y encuentros los fines de semana.',
        url: SITE_URL,
        logo: `${SITE_URL}/manso-logo-black.png`,
        image: `${SITE_URL}/og-image.png`,
        telephone: LUGAR.whatsapp,
        sameAs: [LUGAR.instagram, LUGAR.maps],
        hasMap: LUGAR.maps,
        geo: {
          '@type': 'GeoCoordinates',
          latitude: LUGAR.latitud,
          longitude: LUGAR.longitud,
        },
        address: {
          '@type': 'PostalAddress',
          streetAddress: LUGAR.calle,
          postalCode: LUGAR.codigoPostal,
          addressLocality: LUGAR.ciudad,
          addressRegion: 'CABA',
          addressCountry: LUGAR.pais,
        },
        areaServed: `${LUGAR.barrio}, ${LUGAR.ciudad}`,
        knowsAbout: ['cowork', 'talleres', 'música electrónica', 'arte', 'comunidad creativa'],
      }}
    />
  );
}
