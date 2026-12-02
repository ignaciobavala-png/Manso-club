-- Festival: pago desde el exterior (USD por ACH o EUR por SEPA).
--
-- Es una perilla más del panel. El cobro vive en Manso Gestión (migración 058
-- de Gestión): allá están las cuentas, los precios en USD/EUR y el comprobante.
-- Prendida acá, la tabla de tickets ofrece "Pay from abroad" y lleva a
-- /registro/blur?pago=exterior; sin "Pago desde el exterior" prendido en el
-- evento de Gestión no aparece aunque esté prendida.
ALTER TABLE festival_config ADD COLUMN IF NOT EXISTS pago_exterior BOOLEAN NOT NULL DEFAULT false;
