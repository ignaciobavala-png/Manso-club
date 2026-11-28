import type { NextConfig } from 'next';

// Cabeceras básicas para todo el sitio. CSP queda afuera a propósito: GTM,
// Ads, Supabase, Mercado Pago y los embeds de YouTube/SoundCloud necesitan una
// lista armada y probada, y una CSP mal hecha rompe el cobro sin avisar.
// Permissions-Policy solo apaga lo que el sitio no usa (cámara, micrófono,
// ubicación); no toca autoplay ni fullscreen, que piden los reproductores.
const CABECERAS_SEGURIDAD = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: CABECERAS_SEGURIDAD }];
  },
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: {
    "/api/mailing/**": [
      "./node_modules/.pnpm/@img+sharp-linux-x64@*/node_modules/@img/sharp-linux-x64/**/*",
      "./node_modules/.pnpm/@img+sharp-libvips-linux-x64@*/node_modules/@img/sharp-libvips-linux-x64/**/*",
    ],
  },
  turbopack: {
    root: __dirname,
  },
  // Las imágenes de los mails se sirven desde mansoclub.com.ar y no desde
  // *.supabase.co. Los filtros de spam penalizan que un mail cargue su
  // contenido desde un dominio ajeno al remitente ("Host images on the sending
  // domain" en el reporte de deliverability de Resend), y estas campañas son
  // casi enteramente imágenes, así que la señal pesa. El rewrite hace de proxy
  // hacia el bucket público "emails": la URL que ve el cliente de correo es del
  // dominio propio, el archivo sigue viviendo en Supabase Storage.
  // El festival se mudó dos veces: de /festival a /blur cuando se confirmó el
  // nombre, y de /blur a /blurfestival (12/11, pedido de Ana). Los mails de
  // compra ya enviados, las vueltas de Mercado Pago de preferencias viejas y lo
  // que Google ya indexó apuntan a las rutas viejas: siguen andando por acá.
  // Las imágenes de los mails enviados (/blur/marca/*.png) también pasan por
  // este redirect: por eso `public/blur` se mudó entero a `public/blurfestival`.
  async redirects() {
    return [
      // `/index` respondía 200 con la home y la home se canonizaba ahí.
      { source: "/index", destination: "/", permanent: true },
      { source: "/festival", destination: "/blurfestival", permanent: true },
      { source: "/festival/:path*", destination: "/blurfestival/:path*", permanent: true },
      { source: "/blur", destination: "/blurfestival", permanent: true },
      { source: "/blur/:path*", destination: "/blurfestival/:path*", permanent: true },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/email-assets/:path*",
        destination: `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/emails/:path*`,
      },
    ];
  },
  images: {
    // Next 16 solo sirve las calidades listadas: sin el 90, el `quality={90}`
    // del hero de /membresias caía en silencio al 75 por defecto.
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
      },
      {
        protocol: 'https',
        hostname: '*.supabase.in',
      },
    ],
  },
};
export default nextConfig;
