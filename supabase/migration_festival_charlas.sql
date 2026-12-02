-- Festival: "Panel de charlas" (/blurfestival/charlas).
--
-- Los expositores del festival, cada uno con su charla. Sale de las placas de
-- la diseñadora (zip "PANEL DE CHARLA", 30/11): nombre en mono, título de la
-- charla en minúsculas tal como lo escribieron, una bajada opcional (la de
-- Emilse: "¿cómo hackear el sistema que nos observa?") y un texto corrido.
--
-- Dos imágenes por charla, las dos en Storage (flyers/festival/charlas):
--   foto_url  — el retrato cuadrado para el círculo de la lista (un recorte de
--               la placa: la diseñadora mandó las piezas con el texto encima).
--   placa_url — la placa entera de Instagram (1080×1350), que se abre en
--               grande al tocar el círculo. Opcional.
--
-- No se cruza con festival_artistas a propósito: un expositor no toca, no
-- tiene escenario ni horario de set, y no tiene que aparecer en el line-up.
CREATE TABLE IF NOT EXISTS festival_charlas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre TEXT NOT NULL,
  titulo TEXT NOT NULL DEFAULT '',
  bajada TEXT,
  texto TEXT NOT NULL DEFAULT '',
  titulo_en TEXT,
  bajada_en TEXT,
  texto_en TEXT,
  foto_url TEXT,
  placa_url TEXT,
  orden INT NOT NULL DEFAULT 0,
  activo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS festival_charlas_orden_idx ON festival_charlas (orden);

ALTER TABLE festival_charlas ENABLE ROW LEVEL SECURITY;

-- Mismo criterio que el resto del festival: sin publicar, solo lo lee un admin.
DROP POLICY IF EXISTS festival_charlas_read ON festival_charlas;
CREATE POLICY festival_charlas_read
  ON festival_charlas FOR SELECT TO public
  USING (EXISTS (SELECT 1 FROM festival_config WHERE publicado) OR public.is_admin());
DROP POLICY IF EXISTS festival_charlas_admin_write ON festival_charlas;
CREATE POLICY festival_charlas_admin_write
  ON festival_charlas FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- El horario del panel ("15 a 18 hs") es otro que el del festival (14 a 04):
-- va aparte, como texto libre igual que `horario`. La fecha es la del festival.
ALTER TABLE festival_config ADD COLUMN IF NOT EXISTS charlas_horario TEXT;

-- Carga inicial, tal como vino en las placas. Solo si la tabla está vacía,
-- para que volver a correr el archivo no duplique ni pise lo editado en el panel.
UPDATE festival_config SET charlas_horario = '15 a 18 hs' WHERE id = 1 AND charlas_horario IS NULL;

INSERT INTO festival_charlas (nombre, titulo, bajada, texto, foto_url, placa_url, orden)
SELECT * FROM (VALUES
  ('Emilse Garzón', 'del panóptico al hacktivismo', '¿cómo hackear el sistema que nos observa?',
   'Emilse es periodista de investigación especializada en tecnología, ciberseguridad e IA, divulgadora y docente.',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/emilse-garzon-retrato.webp',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/emilse-garzon-placa.webp', 0),
  ('Mateo Tiscornia', 'volver a nosotros en tiempos de redes sociales', NULL,
   'Una charla experiencial para mirar de frente qué buscamos en las redes y qué nos perdemos mientras tanto.',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/mateo-tiscornia-retrato.webp',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/mateo-tiscornia-placa.webp', 1),
  ('Majo Gómez', '¿estamos cultivando espacio para crear?', NULL,
   'El cuerpo como puerta de entrada, la pausa frente al hacer, y por qué a veces, para crear algo nuevo, primero hay que hacer espacio. Majo es profesora de yoga e instructora de meditación.',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/majo-gomez-retrato.webp',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/majo-gomez-placa.webp', 2),
  ('Matt Cianfo', 'la gestión cultural como práctica comunicacional', NULL,
   'Cómo comunicar deja de ser lo que pasa después y se vuelve parte del ADN de un proyecto. Matt es gestor cultural y coordinador artístico de Artlab y MUTEK Argentina.',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/matt-cianfo-retrato.webp',
   'https://aspnovivoxrkpshltvfi.supabase.co/storage/v1/object/public/flyers/festival/charlas/matt-cianfo-placa.webp', 3)
) AS v(nombre, titulo, bajada, texto, foto_url, placa_url, orden)
WHERE NOT EXISTS (SELECT 1 FROM festival_charlas);
