# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Start dev server (webpack, port 3000) — NOT Turbopack
pnpm build        # Production build
pnpm start        # Start production server
pnpm email        # React Email preview server for the templates in emails/
pnpm mails:preview # Render the institucionales set to one static HTML file
npx tsc --noEmit  # Type check
pnpm lint         # Lint (eslint .)
```

`pnpm lint` ahora corre `eslint .` (Next 16 sacó `next lint`). Línea base al 08/11/2026: 223 errores y 14 warnings, casi todos `no-explicit-any` y `no-unused-vars`; se bajan por fases, no de golpe.

## Architecture

**Stack:** Next.js (App Router) + React 19 + TypeScript + Tailwind CSS v4 + Supabase + Framer Motion + Zustand

### Routing & Pages

- `app/` — App Router pages. Public routes: `/`, `/about`, `/artistas/[slug]`, `/agenda`, `/tienda`, `/membresias`, `/checkout`, `/ticket/[codigo]`
- `app/mansoadm/` — Protected admin dashboard (requires admin role). Tab-based UI with CRUD for artists, events, products, gallery, about us, orders, checkout config
- `app/api/` — API routes for checkout (Mercado Pago), orders, tickets, ISR revalidation, and a daily cron ping

### Auth & Middleware

`proxy.ts` (antes `middleware.ts`, renombrado en Next 16; exporta `proxy`) protects `/mansoadm/*`. It uses Supabase SSR to check session, then calls an RPC (`get_user_roles`) to verify admin role. Login at `/login` redirects based on role.

### Key Directories

- `components/Home/` — Page sections (Hero, Gallery, Eventos, Membresias, Tienda preview)
- `components/Layout/` — Navbar, Footer, GlobalMusicPlayer
- `components/admin/` — 20+ admin components; each follows a `Form*` + `*List` pattern
- `lib/` — Supabase client, TypeScript types, static config (gallery, hero slides, site config)
- `store/useCart.ts` — Zustand cart store with localStorage persistence
- `hooks/` — `useAdminForm.ts` (generic CRUD with Supabase), `useArtistTrack.ts`
- `supabase/` — SQL migration files (source of truth for DB schema)

`agenda.dia_semana` es un `smallint` 0-6 (0 = lunes) y no puede representar un
rango. Para "Lunes a Viernes" está `agenda.dias_semana` (array); el calendario
expande una ocurrencia por cada día que contenga, y `dia_semana` se mantiene con
el primer día del rango para no romper lo viejo.

### Styling

Tailwind CSS v4 via PostCSS. Custom color palette — always use these tokens:
- `manso-black` (#000000 — negro puro; era #1D1D1B hasta que Ana pidió sacarle el gris), `manso-blue` (#030044), `manso-terra` (#BC2915)
- `manso-olive` (#868229), `manso-cream` (#FFFCDC), `manso-brown` (#542C1B)

Font: Helvetica Neue Pro (defined in global CSS). El título del hero del home
usa **Neue Montreal** (`font-montreal` / `TYPE.hero`): es paga y los `.woff2`
no están versionados — ver `public/fonts/README.md`. Sin los archivos cae a
Helvetica sin romper nada.

El hero (`HeroCarousel`) va centrado y sin tag ni descripción desde que Ana
pidió "que sea sólo el título": el carrusel sigue rotando imagen/video y
título, pero el copy largo no se muestra aunque esté cargado en el panel.

### Data Flow

- Content (artists, events, products, gallery) lives in Supabase and is fetched server-side in page components
- Admin mutations go through `useAdminForm` hook → Supabase JS client directly
- Cart state is client-side only (Zustand + localStorage)
- Payment flow: cart → `/checkout` → `/api/checkout/config` (Mercado Pago preference) → webhook at `/api/checkout/notify`
- ISR revalidation is triggered via `/api/revalidate/*` after admin saves

### Emails

Two families of templates live in `emails/`, and they are built for different
authors:

- `campania-generica.tsx` — the campaign template. The admin draws the piece as
  blocks (`BloqueMailing`) in `FormMailingCampania`, and the template renders
  whatever came out of the panel. Used by `lib/mailing-send.ts`,
  `/api/mailing/preview` and `/api/mailing/send-test`.
- `institucionales/` — fixed transactional pieces (`bienvenida`, `fecha`,
  `curso`, `descuento`). The design is closed in `layout/Institucional.tsx`
  (black 560px piece on a white page, banner + footer image, white pill button)
  and each template only supplies copy and a CTA, so they stay ~15 lines. Change
  the identity in the layout, not in the four templates.

The institucionales are **not wired to any send path yet** — they render and
preview, but nothing calls them. `emails/bienvenida.tsx` at the root is the older
standalone version, also unused; `institucionales/bienvenida.tsx` supersedes it.

`pnpm mails:preview` (`scripts/preview-institucionales.tsx`) renders the four
pieces with sample data into a single HTML file (default
`~/Escritorio/mails-manso.html`, or pass a path), each inside its own `srcdoc`
iframe so the styles can't bleed. Banner and footer point at the public URL, so
the script inlines them from `public/assets/emails/` as base64 to make the file
work offline.

### Cowork (solicitudes de inscripción)

El alta al cowork **no cobra nada**: todo entra como solicitud y Ana aprueba a
mano desde el panel. `/membresias/pagar` y el flujo de Mercado Pago siguen
existiendo pero ya no los linkea nadie.

Un único formulario (`components/ui/CoworkForm.tsx`) servido en un modal
(`CoworkModal.tsx`) con dos entradas:

- El botón `SELECCIONAR` de cada `MembresiaCard` — guarda `membresia_id` (para
  agrupar) y `membresia_nombre` (snapshot: no sigue los renombres del plan).
- El botón `OPEN COWORK` de `/membresias`, entre las cards y la galería —
  encuentro gratuito con cupo, la persona elige fecha en un acordeón.

El modal se puede abrir por link: `?form=open-cowork` o `?form=<membresia_id>`.
El parámetro se lee de `window.location.search` y **no** con `useSearchParams`,
porque `/membresias` se prerenderiza estática y el hook obligaría a un Suspense.

**Tablas** (`supabase/migration_cowork_solicitudes.sql`): `cowork_fechas` y
`cowork_solicitudes`. RLS: insertar es público (el formulario no pide login),
leer es solo admin — ahí hay mail y teléfono de gente real. Como el acordeón
público necesita mostrar los cupos restantes sin poder leer las solicitudes, el
conteo sale de `cowork_cupos()`, una función `security definer` que expone solo
números. Ocupan cupo las pendientes y aprobadas; una rechazada lo libera.

**Panel** (`MembresiasAdmin` → sección *Solicitudes*): dos pestañas porque son
dos circuitos distintos.

- `CoworkOpenCowork.tsx` — se ordena **por fecha**: cada encuentro es un bloque
  con sus cupos y sus anotados adentro. Filtro de ventana temporal (próximas /
  último mes / dos meses / todas) porque el archivo de fechas crece rápido. Las
  fechas se editan inline y **no se pueden borrar si tienen anotados** (la FK es
  `SET NULL`: no se perdería a la persona pero sí el dato de para qué día se
  anotó); para eso está *Ocultar*.
- `CoworkMembresias.tsx` — se ordena **por card**, con filtro por plan. No hay
  estado "pagado": para Ana pagado es *tener la membresía activa*, así que cada
  solicitud cruza el mail contra `user_profiles` y muestra la verdad (sin cuenta
  / registrado / membresía activa). Otorgar reusa `UsuarioDrawer`; si la persona
  no tiene cuenta, el botón ofrece copiar el link de registro.

### Festival — Subreal (`/blurfestival`)

Sitio chico de un festival que nace de Manso pero con **identidad propia**:
`ChromeManso` (en el root layout) le saca navbar, footer y flotantes. La
estructura copia basilarfestival.com (pedido de Ana): un menú `> HOME > VISIÓN >
LOCACIÓN > SPOTS > LINE UP > CHARLAS > TICKETS > INFO & FAQ` en `app/blurfestival/layout.tsx` y una
página por sección. Todas leen por `lib/festival.ts` (cacheado por request).

- `/blurfestival` — el hero a pantalla completa (la foto `fixed` y **sin filtros**:
  `banner_url`, o `public/blurfestival/hero-cabina.jpg` si el panel no tiene banner;
  el título BLUR difuso, el `lema` debajo y una franja con fecha, horario y `lugar`) y después
  scrollea por un adelanto de secciones, cada una con su link: fotos
  (`locacion_fotos` + `home_fotos`, las extra que Ana sume desde el panel),
  Visión y line-up. Las secciones tienen fondo propio y suben por encima de la
  foto. El título dice **BLUR** (`TITULO_HERO`) con el filtro difuso de
  `TituloDifuso` (Ana lo prefirió al logo de la diseñadora, 04/11); el logo SVG
  (`LogoBlur`, en `public/blurfestival/marca/`) queda en el pie y los mails. No es
  `config.nombre`, que sigue siendo "Subreal" y es el que sale en la pestaña y
  el pie. Todos los textos salen del panel: el código
  no lleva copy fijo.
- `/vision` — texto del panel por `TextoResaltado`: `*así*` va en
  `color_resalte` y `**así**` en `color_acento`. No es Markdown, a propósito.
  `/locacion` no muestra su texto del panel (repetía la barra de datos): solo
  la barra (lugar, fecha, horario) y las fotos (`GaleriaLocacion`), enteras y
  sin recorte, en renglones justificados: el servidor lee la proporción de cada
  foto por su cabecera (`lib/medida-imagen.ts`) y elige dónde cortar cada
  renglón para que llene el ancho. El mosaico de Basilar recortaba las
  verticales del celular a una franja. Salen de `festival_config.locacion_fotos`
  (text[], ordenado desde el panel). `foto_url` quedó obsoleta.
- `/spots` — los lugares de la fiesta (`festival_spots`: título, descripción,
  `fotos` text[]), cada uno con el mismo mosaico que Locación. No se cruza con
  `festival_escenarios` a propósito.
- Las fotos de Locación, Spots y del artista se amplían con `VisorFotos`. En el
  panel, las galerías van por `GaleriaFotosAdmin` (varias de una, se reordenan).
- `/line-up` (y el home) — `LineupCorrido`, a la soundit.es: Helvetica bold
  grande, un nombre (o un B2B) por renglón, sin fecha ni símbolos. Al pasar el
  mouse por un nombre toda la página sortea un color de la paleta (pisa las
  `--fest-*` del `[data-fest-raiz]` del layout) y vuelve al salir o al
  navegar. Cada nombre lleva a `/line-up/[slug]`, que copia la
  estructura de `/speakers/[slug]` de la bitconf, con la foto al natural (sin
  marco ni filtro) y un video de YouTube embebido (`youtube_url`). Un B2B son dos filas de
  `festival_artistas` y la segunda tiene `b2b = true` ("con el de arriba").
  `festival_escenarios.artistas` (text[]) quedó obsoleta.
- `/charlas` — el panel de charlas (expositores, 12.12 de 15 a 18 hs), con los
  elementos de la placa de portada de la diseñadora (zip "PANEL DE CHARLA"):
  arriba fecha y horario en Space Mono y PANEL DE CHARLAS gigante sobre una
  mancha naranja; debajo los cuatro en columnas (foto vertical 4:5, no en
  círculo como la placa; nombre en mono, título en Helvetica bold **en minúsculas, como vino**, y su texto).
  Pensada para verse entera sin scrollear en escritorio (Ignacio, 02/12); en
  el celular cada charla es una fila. Las fotos **no se clickean** (no
  abren visor). **Es la excepción a "todo sale del panel"**: los
  datos están fijos en `lib/festival-charlas.ts` (pedido de Ignacio, 02/12),
  con la traducción al inglés de cada charla en `en` (`charlasEnIdioma`), y
  las imágenes en Storage (`flyers/festival/charlas`). La versión editable
  (tabla `festival_charlas` + `FestivalCharlasAdmin`) espera en la rama
  `festival/charlas-panel`; la tabla **ya existe en producción** con los mismos
  datos, pero main no la lee.
- `/tickets` — tabla de venta (modelo Passline): `en_venta` muestra contador; el
  resto, su estado. Los packs son una fila con `entradas_por_unidad` > 1.
- `/info` — `festival_faq` en tres columnas.
- `/ya` — compra rápida, para el QR de los vendedores: video, la misma
  `TablaTickets`, otro video. `noindex` (para Google está `/tickets`). Los videos
  están en Storage (`flyers/festival/ya`, pasados a H.264); URLs en
  `lib/festival-ya.ts`. El segundo video no baja nada hasta que entra en
  pantalla. `/ya/qr` da el QR (PNG y SVG para imprenta, copiar link, WhatsApp),
  siempre apuntando a producción. Un solo link para todos: no se mide por
  vendedor.

Identidad (desde el 04/11, con los recursos de la diseñadora — PDF "BLUR -
paleta" y `public/blurfestival/marca/`): paleta `#003009` verde profundo (fondo del
panel), `#FFFCDC` crema (texto), `#F65200` naranja (acento), `#FFA7FE` rosa
(resalte), más `#EAEAEA`, `#005B15`, `#2F3A1E` y `#1A1A1A`. El panel guarda
fondo/texto/acento/resalte; el resto vive en `SeccionMarca`, que alterna una
**franja de color por sección o página** (verde = el del panel, gris, naranja,
crema, rosa) pisando las `--fest-*` solo adentro: Locación gris, Visión
naranja, Spots crema, Info rosa, Tickets crema, line-up verde. El tema verde
**hereda** de la raíz a propósito: el hover del line-up cambia esas variables
ahí, y una franja que las fijara se quedaría quieta. Las ilustraciones
(figuras bailando, notas, texturas) salen de `DECO` en `SeccionMarca.tsx` y se
animan con `fest-flota`/`fest-baila`/`fest-brisa` (solo `transform`, respeta
`prefers-reduced-motion`). Las figuras en color son verde oscuro: sobre fondo
verde no se ven, ahí va la silueta blanca. Los mails (`lib/festival-mail-marca.ts`)
llevan logo y textura en PNG por URL pública: los clientes de mail no leen SVG.
Las pantallas de pago (`/blurfestival/compra/[id]`) siguen en verde a propósito.

Diseño: fusión Basilar + Manso. (Lo anterior, fondo `#1C1410` y terra
`#E2532B`, quedó reemplazado por la paleta de arriba.)
Tipografía: **Archivo** variable en ancho (ancha para el nombre del festival y
del artista, angosta para el menú y el line-up; clases `fest-*` en
`festival.css`), Helvetica para el texto corrido y Plex Mono para los datos.
El menú y el botón TICKETS van en **Space Mono** Bold (`.fest-menu`), con el
estilo del menú de Basilar (chevron dibujado con una máscara SVG en
`.fest-chevron`) pero más chico: 18px en escritorio en vez de sus 23,3px. Basilar en realidad usa Space Grotesk; el
equipo eligió la Mono.
El título del hero conserva el BLUR difuso (`TituloDifuso`), no el logo de la
diseñadora: Ana lo eligió. Las galerías (`GaleriaLocacion`) van **sin separación**
entre fotos, también pedido de Ana. Neue Montreal, que usa la diseñadora, es de uso
personal y **no se compra**: seguimos con Helvetica.
COMPRAR y los botones de pago van en la tipografía de TICKETS (`.fest-menu`),
un poco más grandes que él, no en Archivo a 24px.

**No publicada por RLS, no por código**: mientras `festival_config.publicado`
sea false, las tablas del festival (`supabase/migration_festival*.sql`) solo las lee un
admin, así que la página —que usa el cliente con cookies— da 404 a cualquier
otro. Desde el 08/10 está publicada y el navbar principal la enlaza como
`festival` (en el lugar de `tienda`, que pasó al menú "más"); desde el 05/11 está
**indexada** (pedido de Ana, para potenciar el festival): todo sale de
`lib/festival-seo.ts` — metadata del layout (título `BLUR · Subreal`, OG y Twitter
propios, `index` solo si `publicado`), descripciones por página, `MusicEvent`
JSON-LD en la home (solo con fecha futura) y las rutas en el sitemap (solo si está
publicado; el line-up y sus artistas, solo con `lineup_visible`). Las pantallas de
compra siguen `noindex`.

**Cobro: Mercado Pago, transferencia y cripto**, cada uno con su perilla en el
panel (Festival → Cobro). Se ofrece un medio solo si está prendido *y*
configurado (`mediosDePago` en `lib/festival-compra.ts`): MP necesita
`MP_ACCESS_TOKEN`, transferencia un CBU o alias en `checkout_config`, cripto las
wallets. Los tres terminan en `festival_emitir_orden` (marca pagada + un ticket
por persona) y el mismo mail con el link a `/blurfestival/compra/[id]`.

- **Mercado Pago**: la API crea la preferencia con `external_reference =
  festival:<orden>` (el prefijo la separa de los pedidos de la tienda). Confirman
  `/api/festival/mp-webhook` y la vuelta del comprador (`?payment_id=`), leyendo
  el pago de la API de MP con nuestro token; por eso no depende de
  `MP_WEBHOOK_SECRET`, que no está cargado en Vercel.
- **Transferencia**: la compra muestra alias/CBU y un botón de WhatsApp con el
  código (8 primeros caracteres de la orden). Ana confirma en Festival → Ventas
  (`/api/festival/ordenes/[id]/confirmar`). No vencen.
- **Cripto** (apagado hasta tener wallet), directo a la wallet de Manso. **Solo
USDT, en BNB Smart Chain (BEP20) y Ethereum (ERC20)**: Ana pidió una sola forma
para no marear (07/10). Ethereum está porque Bitso saca USDT solo por ERC20 o
TRC20; BEP20 porque es la barata y Lemon/Binance la tienen. Verificado
leyendo la blockchain: sin pasarela, sin servidor propio y sin comisiones
(Bitcart se descartó porque necesita un VPS). Esquema y razones en
`supabase/migration_festival_cripto.sql` (y `_cripto_dos_redes.sql`, que sacó
Tron, Polygon, Base y USDC).

1. COMPRAR pide nombre y mail → `/api/festival/compra` arma la orden en
   `festival_ordenes` (pesos del panel ÷ blue, resuelto en el servidor).
2. `/blurfestival/compra/[id]` (`PagoCripto`): el comprador elige red (BSC o
   Ethereum) y recibe un **monto único** —total + 1 a 99 centavos— que no
   comparte con ninguna otra pendiente de esa red (índice único). Es lo que
   permite reconocer el pago sin pedirle nada.
3. `sincronizarRed` (`lib/festival-compra.ts`) lee las transferencias que
   entraron a la wallet (`lib/cripto-escaner.ts`: `eth_getLogs`, sin
   librerías) y acredita la de monto exacto. La disparan
   la pantalla de pago (cada 8 s, con freno de 10 s por red) y el cron
   `/api/festival/conciliar` (cada 10 min).
4. Si el monto no coincide (el exchange descontó la comisión), el comprador
   pega el hash: se acepta si llegó al menos lo pedido; si llegó menos queda en
   `observacion` para que lo resuelva Ana.

- `festival_acreditar_pago` reclama la transferencia, marca la orden y crea
  los tickets (uno por persona: un pack x3 da tres) en una sola transacción.
- Los contratos de `lib/cripto-redes.ts` están verificados contra la cadena.
  **No editarlos de memoria**: el de USDC en Base se escribió mal de memoria
  (`4a71` por `4f71`) y apuntaba a una dirección vacía.
- Sin `FESTIVAL_WALLET_EVM` cripto no se ofrece aunque la perilla esté
  prendida. La misma dirección 0x sirve en las dos redes.
- `/blurfestival/compra/demo` muestra la pantalla con datos inventados (sin API ni
  cadena, y con una "dirección" que no es una dirección) para enseñarla sin
  wallets; `?estado=pagada` muestra las entradas.
- Una orden vence a los 60 min de elegir red, pero un pago exacto que llegue
  dentro de las 24 h igual la acredita.

**Entradas contra Manso Gestión** (`lib/gestion-entradas.ts`,
`supabase/migration_festival_gestion.sql`). La puerta usa el lector de
Gestión, que solo acepta `manso-ticket|<token>` de su `ticket_registrations`.
Por eso, con las tres variables `GESTION_*` / `FESTIVAL_GESTION_EVENT_ID`, el
evento, los tipos y el stock salen de Gestión (contrato en
`manso-gestion/docs/WEB-API-ENTRADAS.md`) y `festival_entradas` deja de usarse:
el panel muestra los tipos de Gestión sin editarlos.

- Al armar la orden, `web_reservar` con `order_ref` = id de la orden; los
  tokens quedan en `festival_ordenes.gestion_tickets`. MP y cripto reservan
  60 min; la transferencia no vence hasta que Ana la confirme o la
  **descarte** en Ventas (`web_liberar`). Si no entra, la orden se borra.
- Al cobrar, `festival_emitir_orden` crea los tickets con esos tokens
  (`en_gestion`) y después `web_confirmar`. Si Gestión no responde, la orden
  queda con `gestion_confirmada = false` y la reintenta el cron de conciliar.
- El mail lleva los QR adentro como adjuntos `cid:`.
- Una orden sin `gestion_event_id` es de antes de conectarlo: QR con el código
  pelado, que el lector no reconoce. Esas se cargaron a mano en Gestión.

**Píxel de BLUR y API de Conversiones** (`lib/pixel-blur.ts`, `lib/meta-capi.ts`,
`supabase/migration_festival_meta_capi.sql`). El píxel 999072999344305 corre
junto al de Manso, con `trackSingle` para no mezclar. El Purchase sale dos
veces con el mismo `event_id` (id de la orden) y Meta deduplica: del navegador
(`PixelCompra`, una vez por orden) y del servidor en `alCobrar` (MP y cripto),
que es el confiable. `_fbp`, `_fbc` (o el `?fbclid=` guardado por `PixelBlur`),
IP y user agent se guardan en la orden en `/api/festival/compra`, porque el
webhook de MP no los trae. Si Meta falla, lo reintenta el cron de conciliar
dentro de los 7 días que acepta. La transferencia se cobra en Gestión y **no
manda Purchase**. `autoConfig` va en false: los eventos automáticos de Meta
contaban cada click como Lead.

**Recuperar las entradas** (`/blurfestival/mis-entradas`, `lib/festival-recuperar.ts`):
la persona pone su mail y recibe un mail con el link a cada compra pagada. Si el
mail **no tiene compra pagada** se le dice ("No tenemos entradas con ese mail",
pedido de Ana, 23/11; el API responde 404 `sin_compra`). Eso permite sondear qué
mails compraron: lo acotan los frenos por IP. El mail sale solo a la casilla de la compra. Frenos en la base
(`festival_bot_permitir`): por IP, por casilla (3/día) y general (30/día, para no
gastar los 100/día de Resend). La búsqueda usa `ilike` con `_` y `%` escapados:
son comodines y `_` es común en un mail. La compra pagada (`CompraPagada`) muestra
el QR grande, en pantalla completa sobre blanco para la puerta (`QrEntrada`), con
guardar imagen y copiar/compartir el link. El mail de compra lleva un botón al
link arriba (por si el cliente bloquea imágenes) y versión en texto plano. Un
rebote de Outlook no se detecta: `mail_enviado` se marca antes de enviar;
`pnpm festival:auditar` cruza las órdenes con el historial de Resend.

**La URL es `/blurfestival`** desde el 12/11 (a Ana no le gustaba `/blur`
solo). Antes fue `/festival` y después `/blur`: las dos redirigen (308) desde
`next.config.ts`, porque hay mails de compra enviados, vueltas de Mercado Pago y
páginas indexadas con las rutas viejas. Los redirects corren **antes** que los
archivos de `public/`, así que `public/blur` se mudó entero a
`public/blurfestival`: las imágenes de los mails ya enviados
(`/blur/marca/*.png`) llegan por el redirect. El conteo de visitas guarda la
ruta de cada pantalla: `supabase/migration_festival_blurfestival.sql` pasa las
viejas a la ruta nueva. El slug `blur` de `FESTIVAL_GESTION_SLUG` es de Manso
Gestión y no cambia.

**Chat del festival** (`BotBlur`, la burbuja de `/blurfestival`): asistente
público que contesta cómo llegar, horarios, entradas y lo básico de Manso. Usa
el mismo DeepSeek que el asistente del panel (`getModeloIA`), pero es otro
circuito a propósito:

- **El modelo no tiene herramientas ni lee la base.** `/api/festival/bot` le
  arma en cada pregunta una ficha con lo público (`fichaBot` en
  `lib/festival-bot.ts`: las fichas de los dos `llms.txt` —`lib/festival-ficha.ts`
  y `lib/manso-ficha.ts`— más horarios por artista y lanchas) y esa es su única
  fuente. Es el freno contra filtrar datos internos: no hay mails ni órdenes a
  su alcance. Para que sepa algo nuevo, sumarlo a la ficha; no darle una
  herramienta de lectura.
- Responde entero, sin streaming; el "se está escribiendo" es un efecto del
  navegador (`Escrito`).
- Freno de uso en la base (`festival_bot_permitir`, topes en `LIMITES_BOT`):
  por IP (ráfaga y día) y general por día. La IP no se guarda, solo un hash que
  cambia cada día. Si la base no contesta, el chat corta en vez de quedar sin freno.
- Cada pregunta queda en `festival_bot_consultas` (sin IP ni cuenta). No tiene
  pantalla: Ana la consulta por el asistente del panel, que la tiene en
  `TABLAS_LEGIBLES`.
- La burbuja solo aparece con el festival publicado y `DEEPSEEK_API_KEY`
  cargada. En el celular va arriba del TICKETS fijo.

### Organización de BLUR (`/org`)

Herramienta interna de la organización del festival, que coordinaba con dos HTML
sueltos (sin hosting ni base). Los dos mapas de experiencia viven ahora en
Supabase y se editan desde la web. **No está enlazada desde ningún lado**, no
lleva navbar (`ChromeManso`), es `noindex` y está en el `disallow` de robots.

- **Acceso**: una clave compartida en `ORG_PASS` (entorno, nunca en el repo).
  `/api/org/login` la compara con `timingSafeEqual` y deja una cookie httpOnly
  firmada con HMAC (30 días). Como la clave es corta, frena la fuerza bruta: 5
  errores en 15 min por IP (`org_intentos`, solo un hash de la IP que cambia
  cada día). Sin `ORG_PASS` cargada la sección queda cerrada para todos.
- **Datos** (`supabase/migration_org.sql`): `org_mapas` → `org_fases` →
  `org_espacios` (las columnas) → `org_items` (las filas: staff, señalética,
  touchpoints, necesidades, herramientas, desafíos, dolor, emociones). RLS
  prendida y **sin ninguna policy**: solo el servidor (service role, `lib/org.ts`)
  las toca, después de validar la cookie.
- **Qué se puede hacer**: tildar ítems como resueltos, editarlos con un click,
  sumar y borrar. Es anónimo (una clave para todos): no queda registro de quién
  cambió qué.
- **Plan de tareas** (tercera pestaña, `org_tareas`): lista de tareas por zona con
  área (Diseño, Producción, Técnica, Comunicación, Operaciones), prioridad
  (Alta/Media/Baja) y si está hecha. Se filtra por zona, área y prioridad o se
  busca por texto; tildar, editar con un click, cambiar la prioridad tocando su
  etiqueta, sumar y borrar. La zona es texto (con su orden) y no una FK a los
  espacios de los mapas: el plan trae zonas que ahí no están (p. ej. la Carpa
  Beduina). Se carga con `scripts/org-importar-tareas.mjs`.
- **Comida** (cuarta pestaña, `org_comida`): `/org/comida/<código>` es la **única
  página pública** de `/org` (sin clave, para mandar el link a toda la org por
  WhatsApp). El código (`tokenComida()`, un HMAC de `ORG_PASS`) hace que la
  dirección no se pueda adivinar: sin él, 404 y la API rechaza; cambiar la clave
  lo rota.
  Es el HTML "Hospitality artistas" que mandó la producción y **es solo para
  artistas** (no hay formulario para el resto de la org): elige su nombre del
  line-up (`LINEUP_HOSP` en `lib/org-tipos.ts`, con escenario y horario; si cambia el
  line-up se edita ahí), si come antes o después del set, dieta, bebida y qué quiere
  en cabina. `POST /api/org/comida`
  pide el código (valida contra las listas de `lib/org-tipos.ts`, honeypot, tope de 500
  filas, y si el artista ya estaba actualiza); `GET`/`DELETE` piden la cookie. La
  pestaña da el link (copiar / WhatsApp), conteo de cuándo comen, dieta y bebida,
  alergias aparte y CSV. Imágenes en `public/org/`.
- **Ojo con los imports**: `lib/org.ts` usa `next/headers` (solo servidor). Lo
  que necesite el navegador (constantes, tipos) va en `lib/org-tipos.ts`; si un
  componente de cliente importa un valor de `lib/org.ts`, el build falla.
- **Carga inicial**: `scripts/org-importar.mjs` lee los dos HTML originales
  (generan el SQL de carga). Son dos mapas separados a propósito: se superponen
  en seis espacios con datos que a veces se contradicen (p. ej. dónde quedan los
  baños) y eso lo resuelve la organización, no el código.

### Precios de la tienda

Cada producto guarda su **moneda de referencia** en `productos.moneda`
(`'USD' | 'ARS'`, default `'USD'` para lo que ya estaba cargado). El número que
se escribe en el panel es el que queda fijo; el precio en la otra moneda se
calcula con el blue al mostrarlo o al cobrar. Toda la conversión y el formato
pasan por `lib/precios.ts` — no multiplicar por la cotización a mano.

El cobro siempre es en pesos y la cotización se resuelve en el servidor
(`lib/dolar.ts`), nunca con la que manda el navegador. Si dolarapi no responde,
un carrito enteramente en pesos igual puede comprar; con un producto en dólares
adentro, el checkout devuelve 503.

### SEO

El dominio oficial es **mansoclub.com.ar** (`SITE_URL` en `lib/constants.ts`).
`manso.club` aparecía en el código pero nunca fue de Manso: da 404.

- Canonical: el root layout pone `canonical: './'` con `metadataBase`, así que
  cada ruta se canoniza sola. No poner una URL fija ahí. **Excepción: la home**,
  donde `./` se resuelve a `/index`; `app/page.tsx` fija `canonical: '/'` y
  `/index` redirige a `/` (`next.config.ts`).
- Lo que tiene que leer Google se resuelve en el servidor: `/producto/[id]` y
  `/agenda` eran `'use client'` con fetch en `useEffect` y el HTML traía
  "Cargando…". Ahora `page.tsx` trae los datos y le pasa props al componente
  cliente (`ProductoDetalle`, `AgendaCliente`); en la agenda el cliente solo
  vuelve a pedir si hay sesión, para sumar lo de registrados y miembros.
- El sitemap no lleva `lastModified` inventado: sin fecha real (rutas fijas,
  productos), ninguna. El festival usa `festival_config.updated_at`.
- Cabeceras de seguridad en `next.config.ts` (sin CSP a propósito: GTM, Ads,
  Mercado Pago y los embeds necesitan una lista probada).
- Open Graph: usar `og({ title, description })` de `lib/seo.ts`. Next
  **reemplaza** el `openGraph` del layout en vez de mezclarlo, y sin el helper
  la página pierde imagen, siteName y url al compartirse.
- Descripciones que vienen de la DB pasan por `descripcion()` (limpia saltos de
  línea y corta en ~160).
- Datos estructurados con `<JsonLd>` (escapa `<`): LocalBusiness en el layout,
  Person en artistas, Service en planes, Product en productos, y Event en
  `/agenda/[slug]` solo si tiene fecha, no terminó y dura ≤ 180 días.
- `/llms.txt` (resumen para asistentes de IA) y el sitemap salen de la DB y
  solo incluyen lo público.

### Image Uploads

Images are stored in Supabase Storage. `ImageUploader` and `CompactImageUploader` components handle upload; products support an array of image URLs.

### Environment Variables

Required vars are documented in `ENVIRONMENT_VARIABLES.md`. Key ones: Supabase URL/keys, Mercado Pago credentials + webhook secret (HMAC-SHA256 verified), Resend API key for email notifications.
