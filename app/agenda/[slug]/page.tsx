import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { createSupabaseAnon, createSupabaseServer } from '@/lib/supabase';
import { ArrowLeft } from 'lucide-react';
import { TallerCarousel } from '@/components/Home/TallerCarousel';
import { ContenidoDetalle } from '@/components/Home/ContenidoDetalle';
import { ShareButton } from '@/components/ShareButton';
import { WhatsAppShareButton } from '@/components/WhatsAppShareButton';
import { og, descripcion, LUGAR, ORG_ID } from '@/lib/seo';
import { SITE_URL } from '@/lib/constants';
import { JsonLd } from '@/components/SEO/JsonLd';
import { AgregarCalendario } from '@/components/AgregarCalendario';
import { inicioDesdeFechaYHora } from '@/lib/calendario';

export const dynamic = 'force-dynamic';

type Nivel = 'publico' | 'registrado' | 'miembro';

const NIVELES_VISIBLES: Record<Nivel, string[]> = {
  publico:    ['publico'],
  registrado: ['publico', 'registrado'],
  miembro:    ['publico', 'registrado', 'miembro'],
};

interface AgendaItem {
  id: string;
  titulo: string;
  descripcion?: string;
  contenido_detalle?: string;
  slug: string;
  categoria?: string;
  duracion?: string;
  frecuencia?: string;
  precio?: number;
  cupos_maximos?: number;
  clases?: number;
  luma_url?: string;
  visibilidad: Nivel;
  fecha_inicio?: string | null;
  fecha_fin?: string | null;
  horario?: string | null;
}

interface AgendaFoto {
  id: string;
  url: string;
  orden: number;
}

interface Props {
  params: Promise<{ slug: string }>;
}

async function getTaller(slug: string): Promise<AgendaItem | null> {
  const supabase = createSupabaseAnon();
  const { data } = await supabase
    .from('agenda')
    .select('id, titulo, descripcion, contenido_detalle, slug, categoria, duracion, frecuencia, precio, cupos_maximos, clases, luma_url, visibilidad, fecha_inicio, fecha_fin, horario')
    .eq('slug', slug)
    .eq('activo', true)
    .single();

  return data;
}

async function getTallerFotos(agendaId: string): Promise<AgendaFoto[]> {
  const supabase = createSupabaseAnon();
  const { data } = await supabase
    .from('agenda_fotos')
    .select('id, url, orden')
    .eq('agenda_id', agendaId)
    .order('orden', { ascending: true });

  return data || [];
}

export async function generateStaticParams() {
  const supabase = createSupabaseAnon();
  const { data } = await supabase
    .from('agenda')
    .select('slug')
    .eq('activo', true)
    .not('slug', 'is', null);

  return (data || []).map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const taller = await getTaller(slug);

  if (!taller) {
    return { title: 'Taller no encontrado | Manso Club' };
  }

  const desc = descripcion(taller.descripcion) ?? `${taller.titulo} en Manso Club.`;

  return {
    title: `${taller.titulo} | Manso Club`,
    description: desc,
    openGraph: og({
      title: `${taller.titulo} | Manso Club`,
      description: desc,
      // La arma ./og: el flyer entero en 1200×630 (WhatsApp recorta lo vertical).
      images: [{ url: `/agenda/${taller.slug}/og`, width: 1200, height: 630, alt: taller.titulo }],
    }),
    twitter: { card: 'summary_large_image', title: taller.titulo, description: desc, images: [`/agenda/${taller.slug}/og`] },
  };
}

export default async function TallerPage({ params }: Props) {
  const { slug } = await params;

  const supabaseServer = await createSupabaseServer();
  const { data: { user } } = await supabaseServer.auth.getUser();

  let nivel: Nivel = 'publico';
  if (user) {
    const { data: profile } = await supabaseServer
      .from('user_profiles')
      .select('permisos_totales')
      .eq('id', user.id)
      .single();

    nivel = profile?.permisos_totales ? 'miembro' : 'registrado';
  }

  const taller = await getTaller(slug);
  if (!taller) notFound();

  const nivelesVisibles = NIVELES_VISIBLES[nivel];
  if (!nivelesVisibles.includes(taller.visibilidad)) notFound();

  const fotos = await getTallerFotos(taller.id);

  const precioLabel = !taller.precio || taller.precio === 0
    ? 'Gratis'
    : `$${taller.precio.toLocaleString('es-AR')}`;

  // Event solo para lo que tiene fecha, no terminó y dura como un taller o un
  // ciclo. El cowork está cargado de 2025 a 2029: declararlo evento de cuatro
  // años sería falso, y Google lo descarta igual.
  const hoy = new Date().toISOString().slice(0, 10);
  const fin = taller.fecha_fin ?? taller.fecha_inicio;
  const esEvento =
    !!taller.fecha_inicio &&
    !!fin &&
    fin >= hoy &&
    (Date.parse(fin) - Date.parse(taller.fecha_inicio)) / 86_400_000 <= 180;

  const evento = esEvento && {
    '@type': 'Event',
    name: taller.titulo,
    url: `${SITE_URL}/agenda/${taller.slug}`,
    ...(taller.descripcion && { description: descripcion(taller.descripcion, 500) }),
    startDate: taller.horario
      ? `${taller.fecha_inicio}T${taller.horario.slice(0, 5)}:00-03:00`
      : taller.fecha_inicio,
    ...(taller.fecha_fin && { endDate: taller.fecha_fin }),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    ...(fotos.length > 0 && { image: fotos.map(f => f.url) }),
    location: {
      '@type': 'Place',
      name: 'Manso Club',
      address: {
        '@type': 'PostalAddress',
        streetAddress: LUGAR.calle,
        postalCode: LUGAR.codigoPostal,
        addressLocality: LUGAR.ciudad,
        addressCountry: LUGAR.pais,
      },
      geo: { '@type': 'GeoCoordinates', latitude: LUGAR.latitud, longitude: LUGAR.longitud },
      hasMap: LUGAR.maps,
    },
    organizer: { '@id': ORG_ID },
    offers: {
      '@type': 'Offer',
      price: taller.precio ?? 0,
      priceCurrency: 'ARS',
      url: `${SITE_URL}/agenda/${taller.slug}`,
      availability: 'https://schema.org/InStock',
    },
  };

  return (
    <main className="min-h-screen bg-manso-black">
      {evento && <JsonLd data={evento} />}

      {/* Back button */}
      <div className="max-w-5xl mx-auto px-6 md:px-12 pt-28 pb-4">
        <Link
          href="/agenda"
          className="inline-flex items-center gap-2 text-manso-cream/60 hover:text-manso-cream transition-colors group"
        >
          <ArrowLeft size={16} className="group-hover:-translate-x-1 transition-transform" />
          <span className="text-[10px] font-black uppercase tracking-[0.4em]">Agenda</span>
        </Link>
      </div>

      {/* Carrusel */}
      {fotos.length > 0 && (
        <div className="max-w-6xl mx-auto px-6 md:px-12">
          <TallerCarousel fotos={fotos} />
        </div>
      )}

      <section className="max-w-6xl mx-auto px-6 md:px-12 py-10 md:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_1fr] gap-10 lg:gap-16">
          {/* Columna izquierda: fixed/sticky con la info clave */}
          <div className="lg:sticky lg:top-28 lg:self-start">
            {taller.categoria && (
              <p className="text-[10px] font-black uppercase tracking-[0.5em] text-manso-terra mb-3">
                {taller.categoria}
              </p>
            )}

            <h1 className="text-3xl md:text-5xl lg:text-5xl font-black uppercase italic tracking-tighter leading-none text-manso-cream mb-6">
              {taller.titulo}
            </h1>

            {taller.descripcion && (
              <p className="text-sm md:text-base text-manso-cream/60 leading-relaxed font-light mb-8">
                {taller.descripcion}
              </p>
            )}

            {/* Metadata */}
            <div className="flex flex-col gap-4 mb-8 pb-8 border-b border-manso-cream/10">
              {taller.frecuencia && (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-manso-cream/25 font-black mb-0.5">Frecuencia</p>
                  <p className="text-sm font-black uppercase tracking-wide text-manso-cream/70">{taller.frecuencia}</p>
                </div>
              )}
              {taller.duracion && (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-manso-cream/25 font-black mb-0.5">Duración</p>
                  <p className="text-sm font-black uppercase tracking-wide text-manso-cream/70">{taller.duracion}</p>
                </div>
              )}
              {taller.cupos_maximos ? (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-manso-cream/25 font-black mb-0.5">Cupos</p>
                  <p className="text-sm font-black uppercase tracking-wide text-manso-cream/70">{taller.cupos_maximos}</p>
                </div>
              ) : null}
              {taller.clases ? (
                <div>
                  <p className="text-[9px] uppercase tracking-widest text-manso-cream/25 font-black mb-0.5">Clases</p>
                  <p className="text-sm font-black uppercase tracking-wide text-manso-cream/70">{taller.clases}</p>
                </div>
              ) : null}
              <div>
                <p className="text-[9px] uppercase tracking-widest text-manso-cream/25 font-black mb-0.5">Precio</p>
                <p className="text-base font-black text-manso-cream">{precioLabel}</p>
              </div>
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={`/agenda/pagar?titulo=${encodeURIComponent(taller.titulo)}&precio=${taller.precio || 0}&frecuencia=${encodeURIComponent(taller.frecuencia || '')}&categoria=${encodeURIComponent(taller.categoria || '')}`}
                className="bg-manso-cream text-manso-black hover:bg-white px-6 py-3.5 rounded-full text-[10px] font-black uppercase tracking-widest transition-all"
              >
                Inscribirme
              </a>
              <WhatsAppShareButton
                title={`${taller.titulo} | Manso Club`}
                path={`/agenda/${taller.slug}`}
              />
              <ShareButton
                title={`${taller.titulo} | Manso Club`}
                url={`/agenda/${taller.slug}`}
              />
            </div>

            {/* Sólo si tiene fecha y no pasó: el cowork y lo recurrente quedan afuera. */}
            {taller.fecha_inicio && taller.fecha_inicio >= hoy && taller.visibilidad === 'publico' && (
              <div className="flex flex-wrap items-center gap-3 mt-3">
                <AgregarCalendario
                  evento={{
                    titulo: taller.titulo,
                    descripcion: taller.descripcion,
                    inicio: inicioDesdeFechaYHora(taller.fecha_inicio, taller.horario),
                    todoElDia: !taller.horario,
                    path: `/agenda/${taller.slug}`,
                  }}
                  icsPath={`/agenda/${taller.slug}/ics`}
                />
              </div>
            )}
          </div>

          {/* Columna derecha: contenido largo, se desplaza con el scroll de la página */}
          <div>
            {taller.contenido_detalle && (
              <ContenidoDetalle texto={taller.contenido_detalle} />
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
