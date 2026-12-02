import type { MetadataRoute } from 'next';
import { createSupabaseAnon } from '@/lib/supabase';
import { SITE_URL } from '@/lib/constants';

const BASE = SITE_URL;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Las rutas fijas no llevan lastModified: con `new Date()` todas decían
  // "cambió recién" en cada build, y Google aprende a ignorar un lastmod que
  // miente. Sin dato real, mejor ninguno.
  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE, changeFrequency: 'daily', priority: 1.0 },
    { url: `${BASE}/about`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/artistas`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/agenda`, changeFrequency: 'daily', priority: 0.9 },
    { url: `${BASE}/tienda`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${BASE}/membresias`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/mansocultural`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE}/nuestro-espacio`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${BASE}/multimedia`, changeFrequency: 'weekly', priority: 0.6 },
    { url: `${BASE}/manifiesto`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/presenta-tu-proyecto`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE}/trabaja-con-nosotros`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE}/calendario`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${BASE}/foro`, changeFrequency: 'daily', priority: 0.5 },
    { url: `${BASE}/streaming`, changeFrequency: 'weekly', priority: 0.5 },
  ];

  const supabase = createSupabaseAnon();
  // Solo lo público: lo que es para registrados o miembros da 404 a Google.
  const [{ data: artistas }, { data: agenda }, { data: membresias }, { data: productos }, { data: festival }, { data: festArtistas }, { data: festEscenarios }] = await Promise.all([
    supabase.from('artistas').select('slug, updated_at').eq('active', true),
    supabase
      .from('agenda')
      .select('slug, updated_at')
      .eq('activo', true)
      .eq('visibilidad', 'publico')
      .not('slug', 'is', null),
    supabase.from('membresias').select('slug, updated_at').eq('activo', true).not('slug', 'is', null),
    supabase.from('productos').select('id').eq('active', true).eq('visibilidad', 'publico'),
    // El RLS del festival devuelve vacío mientras no esté publicado: sin fila, no entra al sitemap.
    supabase.from('festival_config').select('publicado, lineup_visible, updated_at').eq('id', 1).maybeSingle(),
    supabase.from('festival_artistas').select('slug, escenario_id').eq('activo', true),
    supabase.from('festival_escenarios').select('id').eq('activo', true),
  ]);

  // Mismas reglas que leerLineup: line-up apagado o escenario oculto dan 404 en la página.
  const festivalPublico = festival?.publicado === true;
  const escenariosVisibles = new Set((festEscenarios ?? []).map((e) => e.id));
  // La última vez que se guardó el panel del festival: es lo que mueve el
  // contenido de todas sus páginas.
  const festivalMod = festival?.updated_at ? new Date(festival.updated_at) : undefined;
  const festivalRoutes: MetadataRoute.Sitemap = festivalPublico
    ? [
        { url: `${BASE}/blurfestival`, lastModified: festivalMod, changeFrequency: 'daily', priority: 0.9 },
        ...['vision', 'locacion', 'spots', 'charlas', 'tickets', 'info'].map((r) => ({
          url: `${BASE}/blurfestival/${r}`,
          lastModified: festivalMod,
          changeFrequency: 'weekly' as const,
          priority: r === 'tickets' ? 0.9 : 0.7,
        })),
        ...(festival?.lineup_visible
          ? [
              { url: `${BASE}/blurfestival/line-up`, lastModified: festivalMod, changeFrequency: 'daily' as const, priority: 0.8 },
              ...(festArtistas ?? [])
                .filter((a) => a.slug && escenariosVisibles.has(a.escenario_id))
                .map((a) => ({ url: `${BASE}/blurfestival/line-up/${a.slug}`, changeFrequency: 'weekly' as const, priority: 0.6 })),
            ]
          : []),
      ]
    : [];

  const artistRoutes: MetadataRoute.Sitemap = (artistas ?? []).map((a) => ({
    url: `${BASE}/artistas/${a.slug}`,
    lastModified: new Date(a.updated_at),
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const agendaRoutes: MetadataRoute.Sitemap = (agenda ?? []).map((a) => ({
    url: `${BASE}/agenda/${a.slug}`,
    lastModified: new Date(a.updated_at),
    changeFrequency: 'weekly',
    priority: 0.8,
  }));

  const membresiaRoutes: MetadataRoute.Sitemap = (membresias ?? []).map((m) => ({
    url: `${BASE}/membresias/${m.slug}`,
    lastModified: new Date(m.updated_at),
    changeFrequency: 'monthly',
    priority: 0.7,
  }));

  const productoRoutes: MetadataRoute.Sitemap = (productos ?? []).map((p) => ({
    url: `${BASE}/producto/${p.id}`,
    // Sin lastModified: la tabla no tiene updated_at y created_at no cambia
    // cuando se edita el producto.
    changeFrequency: 'weekly',
    priority: 0.6,
  }));

  return [...staticRoutes, ...agendaRoutes, ...membresiaRoutes, ...artistRoutes, ...productoRoutes, ...festivalRoutes];
}
