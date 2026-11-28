-- API de Conversiones de Meta (píxel de BLUR, 999072999344305).
--
-- El Purchase del navegador (`PixelCompra`) se pierde cuando la persona paga en
-- la app de Mercado Pago y no vuelve, o con Safari/adblock. Desde el servidor,
-- al cobrar (`alCobrar` en lib/festival-compra.ts), sale el mismo Purchase con
-- `event_id` = id de la orden, y Meta deduplica contra el del navegador.
--
-- Lo que Meta usa para atribuir la venta al anuncio solo existe en el navegador
-- del comprador, y el webhook de MP llega desde los servidores de MP: por eso
-- se guarda en la orden al armarla (`/api/festival/compra`).

ALTER TABLE festival_ordenes
  ADD COLUMN IF NOT EXISTS meta_fbp TEXT,           -- cookie _fbp
  ADD COLUMN IF NOT EXISTS meta_fbc TEXT,           -- cookie _fbc, o armada desde ?fbclid=
  ADD COLUMN IF NOT EXISTS meta_ip TEXT,            -- IP del comprador (Meta la pide sin hashear)
  ADD COLUMN IF NOT EXISTS meta_ua TEXT,            -- user agent
  ADD COLUMN IF NOT EXISTS meta_url TEXT,           -- página desde la que compró
  -- Se reclama antes de mandar (como mail_enviado) para no mandar dos veces si
  -- dos confirmaciones corren juntas; si Meta falla se libera y lo reintenta el
  -- cron de conciliar, solo dentro de los 7 días que Meta acepta.
  ADD COLUMN IF NOT EXISTS meta_enviado_at TIMESTAMPTZ;

-- Lo cobrado antes de esto no se manda: no tiene fbp/fbc ni IP, y una parte ya
-- salió por el navegador fuera de la ventana de deduplicación de Meta (48 h).
UPDATE festival_ordenes SET meta_enviado_at = now()
WHERE estado = 'pagada' AND meta_enviado_at IS NULL;
