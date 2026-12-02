import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ORDEN_REDES, REDES, type EstadoPago, type RedCripto } from '@/lib/cripto-redes';
import { leerTransferencias, normalizarHash, puntoDePartida, redesActivas, walletDe } from '@/lib/cripto-escaner';
import { EMAIL_FROM, getResend } from '@/lib/resend';
import { getMPPaymentClient, getMPPreferenceClient } from '@/lib/mercadopago';
import { confirmarEnGestion, exteriorEnGestion, liberarEnGestion, urlTransferenciaGestion } from '@/lib/gestion-entradas';
import QRCode from 'qrcode';
import { MARCA_MAIL, filaLogoMail, filaTexturaMail } from '@/lib/festival-mail-marca';
import { enviarPurchaseMeta } from '@/lib/meta-capi';
import type { FestivalConfig, MedioPago } from '@/lib/types/festival';

/**
 * Compra de entradas del festival. Tres medios, cada uno con su perilla en el
 * panel (`mediosDePago`):
 *
 *   - Mercado Pago: la orden arma una preferencia; el webhook
 *     `/api/festival/mp-webhook` (y la vuelta del comprador a su compra)
 *     confirman con `confirmarPagoMP`.
 *   - Transferencia: la compra muestra los datos de la cuenta y Ana la confirma
 *     desde el panel (`/api/festival/ordenes/[id]/confirmar`).
 *   - Cripto, directo a la wallet de Manso. Esquema y razones en
 *     `supabase/migration_festival_cripto.sql`:
 *
 *   1. `/api/festival/compra` crea la orden (sin red todavía).
 *   2. En `/blurfestival/compra/[id]` el comprador elige red → `elegirRed` le fija
 *      un monto único y desde qué bloque mirar.
 *   3. `sincronizarRed` lee la cadena y acredita la transferencia con ese monto
 *      exacto. La corren la pantalla de pago (cada pocos segundos, con freno)
 *      y el cron `/api/festival/conciliar`.
 *   4. Si el monto no coincide, `reclamarConHash` con el hash que pega el comprador.
 */

export interface ItemOrden {
  entrada_id: string;
  nombre: string;
  cantidad: number;
  precio_ars: number;
  entradas_por_unidad: number;
}

export interface OrdenFestival {
  id: string;
  nombre: string;
  email: string;
  items: ItemOrden[];
  cantidad_entradas: number;
  total_ars: number;
  /** Solo seguro en cripto: en pesos se guarda si dolarapi respondió. */
  total_usd: number | null;
  estado: 'pendiente' | 'pagada' | 'vencida';
  metodo: MedioPago;
  mp_preference_id: string | null;
  mp_payment_id: string | null;
  red: RedCripto | null;
  monto_esperado: number | null;
  bloque_inicio: number | null;
  vence_at: string | null;
  observacion: string | null;
  mail_enviado: boolean;
  /** Reservada en Manso Gestión (ver `lib/gestion-entradas`); null = venta anterior a conectarlo. */
  gestion_event_id: string | null;
  gestion_confirmada: boolean;
  /** Comprobante de la transferencia, en el bucket privado `festival-comprobantes`. */
  comprobante_path: string | null;
  comprobante_at: string | null;
  comprobante_aviso_at: string | null;
  /** La persona apretó "Ya transferí": una declaración, no un pago. */
  transferencia_declarada_at: string | null;
  /** Para la API de Conversiones de Meta, guardados al armar la orden (`lib/meta-capi.ts`). */
  meta_fbp: string | null;
  meta_fbc: string | null;
  meta_ip: string | null;
  meta_ua: string | null;
  meta_url: string | null;
  meta_enviado_at: string | null;
  created_at: string;
}

export interface TicketFestival {
  id: string;
  entrada_nombre: string;
  /** El token de Gestión si `en_gestion`; si no, el código propio de 12 caracteres. */
  codigo: string;
  usado: boolean;
  en_gestion: boolean;
  pack_pos: number | null;
  pack_size: number | null;
}

/** Lo que va adentro del QR: el formato del lector de Gestión, o el código pelado de las ventas viejas. */
export const contenidoQr = (t: Pick<TicketFestival, 'codigo' | 'en_gestion'>) =>
  t.en_gestion ? `manso-ticket|${t.codigo}` : t.codigo;

/** Lo que se lee al lado del QR: el token entero de Gestión es largo, alcanza con el principio. */
export const codigoVisible = (t: Pick<TicketFestival, 'codigo' | 'en_gestion'>) =>
  t.en_gestion ? t.codigo.replace(/-/g, '').slice(0, 10).toUpperCase() : t.codigo;

/** "Pack x3 · 2/3", o el nombre solo. */
export const nombreTicket = (t: Pick<TicketFestival, 'entrada_nombre' | 'pack_pos' | 'pack_size'>) =>
  t.pack_pos && t.pack_size ? `${t.entrada_nombre} · ${t.pack_pos}/${t.pack_size}` : t.entrada_nombre;

const COLUMNAS_TICKET = 'id, entrada_nombre, codigo, usado, en_gestion, pack_pos, pack_size';

export async function leerTickets(supabase: SupabaseClient, ordenId: string): Promise<TicketFestival[]> {
  const { data } = await supabase
    .from('festival_tickets')
    .select(COLUMNAS_TICKET)
    .eq('orden_id', ordenId)
    .order('posicion', { nullsFirst: false })
    .order('created_at');
  return (data as TicketFestival[] | null) ?? [];
}

interface PagoCripto {
  id: string;
  red: RedCripto;
  token: string;
  tx_hash: string;
  monto: string;
  bloque: number;
  orden_id: string | null;
}

/** Cuánto tiempo tiene el comprador para mandar el pago desde que elige red. */
const MINUTOS_PARA_PAGAR = 60;
/** Una orden vencida todavía se acredita si el pago llega dentro de este plazo. */
const HORAS_DE_GRACIA = 24;
/** Una transferencia que no avisó pago en este plazo vence y libera el cupo. */
const HORAS_TRANSFERENCIA_SIN_AVISO = 48;
/** La pantalla de pago consulta seguido; la cadena se lee como mucho cada tanto. */
const SEGUNDOS_ENTRE_LECTURAS = 10;

/** Service role: las tablas de la compra no tienen ninguna policy pública. */
export function adminFestival(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const urlSitio = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'https://mansoclub.com.ar';
export const urlCompra = (ordenId: string) => `${urlSitio()}/blurfestival/compra/${ordenId}`;

const normalizar = (o: OrdenFestival): OrdenFestival => ({
  ...o,
  total_ars: Number(o.total_ars),
  total_usd: o.total_usd === null ? null : Number(o.total_usd),
  monto_esperado: o.monto_esperado === null ? null : Number(o.monto_esperado),
  bloque_inicio: o.bloque_inicio === null ? null : Number(o.bloque_inicio),
});

/** Lo que ve la pantalla de pago: sin mail ni datos internos. */
export function estadoPublico(orden: OrdenFestival): EstadoPago {
  const activas = redesActivas();
  return {
    estado: orden.estado,
    totalUsd: orden.total_usd ?? 0,
    red: orden.red,
    monto: orden.monto_esperado,
    direccion: orden.red ? walletDe(orden.red) : null,
    venceAt: orden.vence_at,
    observacion: orden.observacion,
    redes: ORDEN_REDES.filter(r => activas.includes(r)),
  };
}

export async function leerOrden(supabase: SupabaseClient, id: string): Promise<OrdenFestival | null> {
  const { data } = await supabase.from('festival_ordenes').select('*').eq('id', id).maybeSingle();
  return data ? normalizar(data as OrdenFestival) : null;
}

/**
 * Fija red, monto único y punto de partida. También sirve para cambiar de red
 * o para reabrir una orden vencida. El índice único `(red, monto_esperado)`
 * entre pendientes es el que garantiza que el monto identifique a la orden:
 * si los centavos sorteados ya están tomados, se sortean otros.
 */
export async function elegirRed(supabase: SupabaseClient, orden: OrdenFestival, red: RedCripto) {
  if (orden.estado === 'pagada') throw new Error('La orden ya está pagada');
  if (orden.metodo !== 'cripto' || orden.total_usd === null) throw new Error('Esta compra no se paga en cripto');
  const bloqueInicio = await puntoDePartida(red);

  for (let intento = 0; intento < 20; intento++) {
    const centavos = 1 + Math.floor(Math.random() * 99);
    const monto = Math.round(orden.total_usd * 100 + centavos) / 100;
    const { error } = await supabase
      .from('festival_ordenes')
      .update({
        red,
        monto_esperado: monto,
        bloque_inicio: bloqueInicio,
        vence_at: new Date(Date.now() + MINUTOS_PARA_PAGAR * 60_000).toISOString(),
        estado: 'pendiente',
        observacion: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orden.id)
      .neq('estado', 'pagada');
    if (!error) return;
    if (error.code !== '23505') throw new Error(error.message);
  }
  throw new Error('No se pudo asignar un monto único; probá de nuevo.');
}

/** Órdenes que todavía pueden recibir un pago en esa red. */
async function ordenesAbiertas(supabase: SupabaseClient, red: RedCripto): Promise<OrdenFestival[]> {
  const gracia = new Date(Date.now() - HORAS_DE_GRACIA * 3600_000).toISOString();
  const { data } = await supabase
    .from('festival_ordenes')
    .select('*')
    .eq('red', red)
    .or(`estado.eq.pendiente,and(estado.eq.vencida,vence_at.gt.${gracia})`);
  return ((data as OrdenFestival[] | null) ?? []).map(normalizar);
}

/**
 * Lee la cadena desde el cursor (o desde la orden abierta más vieja) y
 * acredita lo que coincida. Sin órdenes abiertas no lee nada. Sin `forzar`,
 * respeta el freno entre lecturas: lo reclama con un UPDATE condicionado, así
 * dos compradores mirando a la vez no disparan dos lecturas.
 */
export async function sincronizarRed(supabase: SupabaseClient, red: RedCripto, { forzar = false } = {}) {
  if (!walletDe(red)) return;
  const abiertas = await ordenesAbiertas(supabase, red);
  if (abiertas.length === 0) return;

  let consulta = supabase.from('festival_cripto_redes').update({ escaneado_at: new Date().toISOString() }).eq('red', red);
  if (!forzar) {
    const limite = new Date(Date.now() - SEGUNDOS_ENTRE_LECTURAS * 1000).toISOString();
    consulta = consulta.or(`escaneado_at.is.null,escaneado_at.lt.${limite}`);
  }
  const { data: reclamada } = await consulta.select('cursor').maybeSingle();
  if (!reclamada) return;

  // Nada anterior a la orden abierta más vieja puede pagar ninguna, así que un
  // cursor viejo (semanas sin ventas) no obliga a leer todo lo del medio.
  const inicioMasViejo = Math.min(...abiertas.map(o => o.bloque_inicio ?? Infinity));
  const cursor = reclamada.cursor === null ? null : Number(reclamada.cursor);
  const desde = Math.max(cursor === null ? -Infinity : cursor + 1, inicioMasViejo);
  if (!Number.isFinite(desde)) return;

  const { transferencias, hasta } = await leerTransferencias(red, desde);
  if (transferencias.length > 0) {
    const { error } = await supabase
      .from('festival_cripto_pagos')
      .upsert(transferencias, { onConflict: 'red,tx_hash,log_index', ignoreDuplicates: true });
    if (error) throw new Error(`No se pudieron guardar las transferencias de ${red}: ${error.message}`);
  }
  await supabase
    .from('festival_cripto_redes')
    .update({ cursor: hasta })
    .eq('red', red)
    .or(`cursor.is.null,cursor.lt.${hasta}`);

  await acreditarCoincidencias(supabase, red, abiertas);
}

/** Cada transferencia suelta con el monto exacto de una orden abierta la paga. */
async function acreditarCoincidencias(supabase: SupabaseClient, red: RedCripto, abiertas: OrdenFestival[]) {
  const { data: sueltos } = await supabase
    .from('festival_cripto_pagos')
    .select('id, red, token, tx_hash, monto, bloque, orden_id')
    .eq('red', red)
    .is('orden_id', null)
    .gte('created_at', new Date(Date.now() - 2 * HORAS_DE_GRACIA * 3600_000).toISOString());

  for (const pago of (sueltos as PagoCripto[] | null) ?? []) {
    const candidatas = abiertas.filter(
      o => o.monto_esperado !== null && o.monto_esperado === Number(pago.monto) && (o.bloque_inicio ?? Infinity) <= Number(pago.bloque)
    );
    // Entre pendientes el monto es único por índice; una vencida puede
    // compartirlo con una pendiente nueva, y ahí gana la pendiente.
    const pendientes = candidatas.filter(o => o.estado === 'pendiente');
    const elegida = pendientes.length === 1 ? pendientes[0] : candidatas.length === 1 ? candidatas[0] : null;
    if (elegida) await acreditar(supabase, pago.id, elegida);
  }
}

async function acreditar(supabase: SupabaseClient, pagoId: string, orden: OrdenFestival): Promise<boolean> {
  const { data: ok, error } = await supabase.rpc('festival_acreditar_pago', { p_pago: pagoId, p_orden: orden.id });
  if (error) throw new Error(`No se pudo acreditar ${pagoId} a ${orden.id}: ${error.message}`);
  if (ok) await alCobrar(supabase, orden);
  return Boolean(ok);
}

export type ResultadoHash = { ok: true } | { ok: false; mensaje: string };

/**
 * Para cuando el monto no coincidió: el comprador pega el hash. Se acepta si
 * la transferencia entró a la wallet de Manso en la red de la orden, es
 * posterior a que eligiera red, no pagó otra orden y llegó al menos lo pedido.
 * Si llegó menos, queda anotado para que lo resuelva Ana.
 */
export async function reclamarConHash(
  supabase: SupabaseClient,
  orden: OrdenFestival,
  hashPegado: string
): Promise<ResultadoHash> {
  if (orden.estado === 'pagada') return { ok: true };
  if (!orden.red || orden.monto_esperado === null || orden.bloque_inicio === null) {
    return { ok: false, mensaje: 'Primero elegí la red en la que pagaste.' };
  }
  const red = orden.red;
  const hash = normalizarHash(hashPegado);
  if (!hash) return { ok: false, mensaje: `Ese no parece un hash de ${REDES[red].nombre}.` };

  await sincronizarRed(supabase, red, { forzar: true });

  const { data } = await supabase
    .from('festival_cripto_pagos')
    .select('id, red, token, tx_hash, monto, bloque, orden_id')
    .eq('red', red)
    .eq('tx_hash', hash);
  const pagos = (data as PagoCripto[] | null) ?? [];

  if (pagos.some(p => p.orden_id === orden.id)) return { ok: true };
  if (pagos.length === 0) {
    return {
      ok: false,
      mensaje: `Todavía no vemos esa transacción entrando a la wallet de Manso en ${REDES[red].nombre}. Si la acabás de mandar, esperá un minuto a que se confirme y probá de nuevo.`,
    };
  }
  const pago = pagos.find(p => p.orden_id === null);
  if (!pago) return { ok: false, mensaje: 'Esa transacción ya se usó para otra compra.' };
  if (Number(pago.bloque) < orden.bloque_inicio) {
    return { ok: false, mensaje: 'Esa transacción es anterior a tu compra.' };
  }

  const recibido = Number(pago.monto);
  if (recibido + 1e-6 < orden.monto_esperado) {
    const nota = `Llegaron ${recibido} ${pago.token} de ${orden.monto_esperado} (tx ${hash}).`;
    await supabase.from('festival_ordenes').update({ observacion: nota, updated_at: new Date().toISOString() }).eq('id', orden.id);
    return {
      ok: false,
      mensaje: `Recibimos ${recibido} ${pago.token} y la compra es de ${orden.monto_esperado}. Seguramente el exchange descontó la comisión de retiro. Escribinos y lo resolvemos.`,
    };
  }

  return (await acreditar(supabase, pago.id, orden))
    ? { ok: true }
    : { ok: false, mensaje: 'Esa transacción ya se usó para otra compra.' };
}

/**
 * Marca la orden pagada, emite los tickets y manda el mail. Para Mercado Pago y
 * transferencia; cripto pasa por `acreditar`, que además reclama la
 * transferencia en la cadena. Devuelve false si ya estaba pagada.
 */
export async function emitirOrden(supabase: SupabaseClient, orden: OrdenFestival): Promise<boolean> {
  const { data: ok, error } = await supabase.rpc('festival_emitir_orden', { p_orden: orden.id });
  if (error) throw new Error(`No se pudo emitir la orden ${orden.id}: ${error.message}`);
  if (ok) await alCobrar(supabase, orden);
  return Boolean(ok);
}

/**
 * Lo que sigue a emitir: avisar a Gestión que la orden se pagó, mandar el mail
 * y el Purchase a Meta (API de Conversiones; si falla lo reintenta el cron).
 */
async function alCobrar(supabase: SupabaseClient, orden: OrdenFestival) {
  await confirmarGestion(supabase, orden);
  await enviarMailTickets(supabase, orden);
  await enviarPurchaseMeta(supabase, orden);
}

/**
 * Pasa a pagadas las entradas de la orden en Gestión: desde ahí el lector de
 * la puerta las acepta. Si Gestión no responde, la orden queda pagada acá con
 * `gestion_confirmada = false` y el cron lo reintenta (`web_confirmar` es
 * idempotente). Un pago que llegó con la reserva vencida se confirma igual; si
 * eso pasó el aforo, queda anotado para Ana.
 */
export async function confirmarGestion(
  supabase: SupabaseClient,
  orden: Pick<OrdenFestival, 'id' | 'gestion_event_id' | 'gestion_confirmada'>
) {
  if (!orden.gestion_event_id || orden.gestion_confirmada) return;
  try {
    const { excede_cupo } = await confirmarEnGestion(orden.id);
    await supabase
      .from('festival_ordenes')
      .update({
        gestion_confirmada: true,
        ...(excede_cupo && {
          observacion: 'El pago llegó con la reserva vencida y, al confirmarla, el evento quedó por encima del aforo en Gestión.',
        }),
        updated_at: new Date().toISOString(),
      })
      .eq('id', orden.id);
  } catch (e) {
    console.error(`No se pudo confirmar en Gestión la orden ${orden.id}:`, e);
  }
}

/**
 * Ana descarta una orden que no se va a pagar (una transferencia que nunca
 * llegó): queda vencida y, si reservó en Gestión, libera el cupo. Si después
 * aparece el pago, todavía se puede confirmar.
 */
export async function descartarOrden(supabase: SupabaseClient, orden: OrdenFestival) {
  if (orden.estado === 'pagada') throw new Error('La orden ya está pagada');
  if (orden.gestion_event_id) await liberarEnGestion(orden.id);
  await supabase
    .from('festival_ordenes')
    .update({ estado: 'vencida', updated_at: new Date().toISOString() })
    .eq('id', orden.id)
    .neq('estado', 'pagada');
}

/**
 * Ana borra una orden que no es una venta (una prueba, un carrito abandonado):
 * libera el cupo en Gestión y elimina la fila. Una orden pagada no se borra
 * nunca: es plata que entró y tiene entradas emitidas.
 */
export async function borrarOrden(supabase: SupabaseClient, orden: OrdenFestival) {
  if (orden.estado === 'pagada') throw new Error('La orden ya está pagada');
  if (orden.gestion_event_id) await liberarEnGestion(orden.id);
  const { error } = await supabase.from('festival_ordenes').delete().eq('id', orden.id).neq('estado', 'pagada');
  if (error) throw error;
  // Un comprobante trae datos personales: si la orden se borra, el archivo también.
  if (orden.comprobante_path) await supabase.storage.from(BUCKET_COMPROBANTES).remove([orden.comprobante_path]);
}

// ── Comprobante de la transferencia ────────────────────────────────────────

export const BUCKET_COMPROBANTES = 'festival-comprobantes';
/** Vercel corta el cuerpo de una función en 4,5 MB; el bucket también lo limita a 4. */
export const TOPE_COMPROBANTE_BYTES = 4 * 1024 * 1024;
export const TIPOS_COMPROBANTE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

/**
 * Guarda el comprobante de una transferencia pendiente. Si la persona lo
 * reemplaza, se borra el archivo anterior. No avisa a Ana: eso lo hace
 * `declararTransferencia`. Tira `Error` con un mensaje para mostrar si la orden
 * no admite comprobante.
 */
export async function guardarComprobante(
  supabase: SupabaseClient,
  orden: OrdenFestival,
  archivo: { bytes: Buffer; tipo: string }
) {
  if (orden.metodo !== 'transferencia') throw new Error('Esta compra no se paga por transferencia');
  if (orden.estado === 'pagada') throw new Error('La compra ya está pagada');
  if (orden.estado === 'vencida') throw new Error('La reserva venció');
  const ext = TIPOS_COMPROBANTE[archivo.tipo];
  if (!ext) throw new Error('El comprobante tiene que ser una imagen o un PDF');
  if (archivo.bytes.length === 0 || archivo.bytes.length > TOPE_COMPROBANTE_BYTES) {
    throw new Error('El comprobante pesa demasiado (máximo 4 MB)');
  }

  const ruta = `${orden.id}/${crypto.randomUUID()}.${ext}`;
  const { error: errSubida } = await supabase.storage
    .from(BUCKET_COMPROBANTES)
    .upload(ruta, archivo.bytes, { contentType: archivo.tipo });
  if (errSubida) throw new Error(`No se pudo guardar el comprobante: ${errSubida.message}`);

  const { error } = await supabase
    .from('festival_ordenes')
    .update({ comprobante_path: ruta, comprobante_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', orden.id);
  if (error) {
    await supabase.storage.from(BUCKET_COMPROBANTES).remove([ruta]);
    throw new Error(`No se pudo guardar el comprobante: ${error.message}`);
  }

  // El anterior ya no se usa.
  if (orden.comprobante_path) await supabase.storage.from(BUCKET_COMPROBANTES).remove([orden.comprobante_path]);
}

/**
 * "Ya transferí": la persona declara que pagó. Exige el comprobante subido y una
 * reserva viva. No confirma nada: pasa la orden a "Por confirmar" de Ana y le
 * manda el mail. Declarar dos veces no repite el mail.
 */
export async function declararTransferencia(supabase: SupabaseClient, orden: OrdenFestival) {
  if (orden.metodo !== 'transferencia') throw new Error('Esta compra no se paga por transferencia');
  if (orden.estado === 'pagada') throw new Error('La compra ya está pagada');
  if (orden.estado === 'vencida') throw new Error('La reserva venció');
  if (!orden.comprobante_path) throw new Error('Primero subí el comprobante');
  if (orden.transferencia_declarada_at) return;

  const { data: marcada, error } = await supabase
    .from('festival_ordenes')
    .update({ transferencia_declarada_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('id', orden.id)
    .eq('estado', 'pendiente')
    .select('id')
    .maybeSingle();
  if (error) throw new Error(`No se pudo registrar el aviso: ${error.message}`);
  // Si el cron la venció (o Ana la resolvió) justo en este instante, no hay nada que avisar.
  if (!marcada) throw new Error('La reserva venció');

  await avisarComprobante(supabase, orden);
}

/**
 * Mail a Ana: una persona declaró que transfirió. Se reclama `comprobante_aviso_at` antes de
 * mandar (una sola vez por orden, aunque dos subidas coincidan); si Resend
 * falla se libera para que la próxima subida lo reintente. Un fallo del mail
 * nunca hace fallar el aviso: la orden ya quedó declarada y Ana la ve en el
 * panel igual.
 */
async function avisarComprobante(supabase: SupabaseClient, orden: Pick<OrdenFestival, 'id' | 'nombre' | 'email' | 'total_ars'>) {
  const { data: reclamada } = await supabase
    .from('festival_ordenes')
    .update({ comprobante_aviso_at: new Date().toISOString() })
    .eq('id', orden.id)
    .is('comprobante_aviso_at', null)
    .select('id')
    .maybeSingle();
  if (!reclamada) return;

  try {
    const { data } = await supabase.from('checkout_config').select('value').eq('key', 'email_notificaciones').maybeSingle();
    const destino = (data?.value as string | undefined)?.trim();
    if (!destino) throw new Error('Falta el email para notificaciones (Checkout → Email para notificaciones)');

    const codigo = orden.id.slice(0, 8).toUpperCase();
    const { error } = await getResend().emails.send({
      from: EMAIL_FROM,
      to: destino,
      subject: `Dice que ya transfirió: ${orden.nombre} — ${codigo}`,
      html: `<p><b>${escapar(orden.nombre)}</b> (${escapar(orden.email)}) marcó que ya transfirió y subió el comprobante.</p>
<p>Orden <b>${codigo}</b> · ${escapar(new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(orden.total_ars))}</p>
<p>Fijate que el monto haya entrado en la cuenta y confirmá el pago desde el panel (en "Por confirmar", con el comprobante a un clic): <a href="${urlSitio()}/mansoadm">${urlSitio()}/mansoadm</a> → Festival → Ventas.</p>`,
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    console.error(`No se pudo avisar del comprobante de la orden ${orden.id}:`, e);
    await supabase.from('festival_ordenes').update({ comprobante_aviso_at: null }).eq('id', orden.id);
  }
}

// ── Medios de pago ─────────────────────────────────────────────────────────

/**
 * Los que se ofrecen: prendidos en el panel y además configurados. Una perilla
 * prendida sin el dato que la sostiene (token de MP, CBU o alias, wallets) no
 * muestra el medio: sería un botón que falla.
 */
export async function mediosDePago(config: FestivalConfig): Promise<MedioPago[]> {
  const medios: MedioPago[] = [];
  if (config.pago_mercadopago && process.env.MP_ACCESS_TOKEN) medios.push('mercadopago');
  if (config.pago_transferencia && urlTransferenciaGestion()) {
    medios.push('transferencia');
  }
  if (config.pago_exterior && urlTransferenciaGestion() && (await exteriorEnGestion())) {
    medios.push('exterior');
  }
  if (config.pago_cripto && redesActivas().length > 0) medios.push('cripto');
  return medios;
}

/**
 * `external_reference` de las preferencias del festival. El prefijo las separa
 * de los pedidos de la tienda: si en el panel de MP hay un webhook global, la
 * tienda también recibe estos avisos y no debe confundirlos con un pedido.
 */
const REF_MP = 'festival:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Arma la preferencia de MP de una orden y devuelve a dónde mandar al comprador. */
export async function crearPreferenciaMP(supabase: SupabaseClient, orden: OrdenFestival): Promise<string> {
  const vuelta = urlCompra(orden.id);
  const preferencia = await getMPPreferenceClient().create({
    body: {
      items: orden.items.map(i => ({
        id: i.entrada_id,
        title: `Festival — ${i.nombre}`,
        quantity: i.cantidad,
        unit_price: i.precio_ars,
        currency_id: 'ARS',
      })),
      payer: { name: orden.nombre, email: orden.email },
      external_reference: `${REF_MP}${orden.id}`,
      back_urls: { success: vuelta, failure: vuelta, pending: vuelta },
      auto_return: 'approved',
      notification_url: `${urlSitio()}/api/festival/mp-webhook`,
      statement_descriptor: 'MANSO FESTIVAL',
    },
  });
  if (!preferencia.id || !preferencia.init_point) throw new Error('Mercado Pago no devolvió la preferencia');
  await supabase.from('festival_ordenes').update({ mp_preference_id: preferencia.id }).eq('id', orden.id);
  return preferencia.init_point;
}

/** El link de pago de una orden de MP que todavía no se pagó (para reintentar). */
export async function linkPagoMP(orden: OrdenFestival): Promise<string | null> {
  if (!orden.mp_preference_id) return null;
  try {
    return (await getMPPreferenceClient().get({ preferenceId: orden.mp_preference_id })).init_point ?? null;
  } catch {
    return null;
  }
}

/**
 * Confirma un pago de MP leyéndolo de la API de MP con nuestro token: el aviso
 * (webhook o el `payment_id` de la URL de vuelta) es solo el disparador y no
 * se le cree nada, así que no depende de `MP_WEBHOOK_SECRET`. Emite si está
 * aprobado, en pesos y por al menos el total. Devuelve la orden, o null si el
 * pago no es de una compra del festival.
 */
export async function confirmarPagoMP(supabase: SupabaseClient, paymentId: string): Promise<OrdenFestival | null> {
  const pago = await getMPPaymentClient().get({ id: paymentId });
  const ref = pago.external_reference ?? '';
  const ordenId = ref.slice(REF_MP.length);
  if (!ref.startsWith(REF_MP) || !UUID.test(ordenId)) return null;

  const orden = await leerOrden(supabase, ordenId);
  if (!orden || orden.estado === 'pagada' || pago.status !== 'approved') return orden;

  if (pago.currency_id !== 'ARS' || (pago.transaction_amount ?? 0) + 0.01 < orden.total_ars) {
    await supabase
      .from('festival_ordenes')
      .update({
        mp_payment_id: String(pago.id),
        observacion: `MP aprobó ${pago.currency_id} ${pago.transaction_amount} y la compra es de ARS ${orden.total_ars}.`,
        updated_at: new Date().toISOString(),
      })
      .eq('id', orden.id);
    return orden;
  }

  await supabase.from('festival_ordenes').update({ mp_payment_id: String(pago.id) }).eq('id', orden.id);
  await emitirOrden(supabase, orden);
  return leerOrden(supabase, orden.id);
}

/**
 * Las que eligieron transferencia y nunca apretaron "Ya transferí" (carritos
 * abandonados) vencen a las 48 h y devuelven el cupo a Gestión. Si el pago
 * aparece después, Ana todavía puede confirmarlas. Con un tope por corrida para
 * no demorar el cron: el resto sale en la siguiente.
 */
async function vencerTransferenciasSinAviso(supabase: SupabaseClient) {
  const { data } = await supabase
    .from('festival_ordenes')
    .select('*')
    .eq('estado', 'pendiente')
    .eq('metodo', 'transferencia')
    .is('transferencia_declarada_at', null)
    .lt('created_at', new Date(Date.now() - HORAS_TRANSFERENCIA_SIN_AVISO * 3600_000).toISOString())
    .limit(20);
  for (const fila of data ?? []) {
    try {
      await descartarOrden(supabase, normalizar(fila as OrdenFestival));
    } catch (e) {
      console.error(`No se pudo vencer la transferencia ${fila.id}:`, e);
    }
  }
}

/** Pasa a vencidas las pendientes cuyo plazo terminó (con un margen por la confirmación). */
export async function vencerOrdenes(supabase: SupabaseClient) {
  await vencerTransferenciasSinAviso(supabase);
  const margen = new Date(Date.now() - 20 * 60_000).toISOString();
  await supabase
    .from('festival_ordenes')
    .update({ estado: 'vencida', updated_at: new Date().toISOString() })
    .eq('estado', 'pendiente')
    .lt('vence_at', margen);
  // Las que nunca eligieron red no tienen vence_at.
  await supabase
    .from('festival_ordenes')
    .update({ estado: 'vencida', updated_at: new Date().toISOString() })
    .eq('estado', 'pendiente')
    // Mercado Pago no vence: un pago puede confirmarse tarde. La transferencia
    // sin aviso vence aparte, en `vencerTransferenciasSinAviso`.
    .eq('metodo', 'cripto')
    .is('red', null)
    .lt('created_at', new Date(Date.now() - HORAS_DE_GRACIA * 3600_000).toISOString());
}

/**
 * Mail con las entradas. Si la orden pasó por Gestión, cada QR va adentro como
 * imagen adjunta (`cid:`: Gmail bloquea los `data:`), que es lo que se escanea
 * en la puerta; si no, solo el link a la compra. Se reclama `mail_enviado`
 * antes de mandarlo para no duplicarlo si dos acreditaciones corren a la vez;
 * si Resend falla se libera, y el cron lo vuelve a intentar.
 */
export async function enviarMailTickets(supabase: SupabaseClient, orden: Pick<OrdenFestival, 'id' | 'nombre' | 'email' | 'cantidad_entradas'> & { total_ars?: number }) {
  // Las entradas gratis no llevan mail (pedido de Ana, para cuidar los 100/día
  // de Resend); las pagas sí. Se ven igual en /blurfestival/compra/[id].
  if (orden.total_ars !== undefined && Number(orden.total_ars) <= 0) return;
  const { data: reclamada } = await supabase
    .from('festival_ordenes')
    .update({ mail_enviado: true })
    .eq('id', orden.id)
    .eq('mail_enviado', false)
    .select('id')
    .maybeSingle();
  if (!reclamada) return;

  try {
    const link = urlCompra(orden.id);
    const tickets = (await leerTickets(supabase, orden.id)).filter(t => t.en_gestion);
    const qrs = await Promise.all(
      tickets.map(t => QRCode.toBuffer(contenidoQr(t), { width: 360, margin: 2, errorCorrectionLevel: 'M' }))
    );
    const { error } = await getResend().emails.send({
      from: EMAIL_FROM,
      to: orden.email,
      subject: tickets.length > 0 ? `Tus entradas — ${tickets.length === 1 ? '1 QR' : `${tickets.length} QR`}` : 'Tus entradas del festival',
      html: tickets.length > 0 ? htmlMailConQr(orden.nombre, tickets, link) : htmlMailConLink(orden, link),
      text: textoMailTickets(orden.nombre, tickets.length || orden.cantidad_entradas, link),
      attachments: tickets.map((t, i) => ({
        content: qrs[i].toString('base64'),
        filename: `entrada-${i + 1}.png`,
        contentType: 'image/png',
        contentId: `qr-${i}`,
      })),
    });
    if (error) throw new Error(error.message);
  } catch (e) {
    await supabase.from('festival_ordenes').update({ mail_enviado: false }).eq('id', orden.id);
    console.error(`No se pudo mandar el mail de la orden ${orden.id}:`, e);
  }
}

function textoMailTickets(nombre: string, cantidad: number, link: string) {
  return `${nombre}, ¡compra realizada con éxito!

Tus ${cantidad === 1 ? 'entrada' : `${cantidad} entradas`}: ${link}

Cada QR es una entrada. Sacales una captura: en el festival puede no haber señal.
Si perdés este mail, pedí tus entradas de nuevo en ${urlSitio()}/blurfestival/mis-entradas`;
}

function htmlMailConLink(orden: Pick<OrdenFestival, 'nombre' | 'cantidad_entradas'>, link: string) {
  const { fondo, texto, acento, negro } = MARCA_MAIL;
  const entradas = orden.cantidad_entradas === 1 ? 'tu entrada' : `tus ${orden.cantidad_entradas} entradas`;
  return `<!doctype html><html><body style="margin:0;background:${fondo}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${fondo}"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
${filaLogoMail()}
<tr><td style="padding:0 0 24px;font:15px/1.5 Helvetica,Arial,sans-serif;color:${texto}" align="center">
  <span style="font-weight:700;font-size:20px">${escapar(orden.nombre)}</span><br>Recibimos el pago
</td></tr>
<tr><td style="padding:0 0 24px;font:15px/1.5 Helvetica,Arial,sans-serif;color:${texto}">
  Acá está ${entradas}, cada una con su QR. Guardá este mail: el link es tu entrada.
</td></tr>
<tr><td align="center" style="padding:0 0 12px"><a href="${link}" style="display:inline-block;background:${acento};color:${negro};font:700 16px Helvetica,Arial,sans-serif;text-decoration:none;padding:14px 32px">Ver mis entradas</a></td></tr>
${filaTexturaMail()}
</table></td></tr></table></body></html>`;
}

/** Una pieza sola, en tablas e inline como piden los clientes de mail. */
export function htmlMailConQr(nombre: string, tickets: TicketFestival[], link: string) {
  const { fondo, texto, acento, negro } = MARCA_MAIL;
  const filas = tickets
    .map(
      (t, i) => `<tr><td style="padding:0 0 28px" align="center">
  <img src="cid:qr-${i}" width="260" height="260" alt="QR de la entrada ${i + 1}" style="display:block;border:0;background:#fff">
  <p style="margin:12px 0 0;font:700 15px Helvetica,Arial,sans-serif;color:${texto}">${escapar(nombreTicket(t))}</p>
  <p style="margin:4px 0 0;font:12px 'Courier New',monospace;letter-spacing:2px;color:${texto};opacity:.6">${i + 1} de ${tickets.length} · ${codigoVisible(t)}</p>
</td></tr>`
    )
    .join('');
  return `<!doctype html><html><body style="margin:0;background:${fondo}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">Tus entradas están acá: si no ves los QR, tocá "Ver mis entradas".</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${fondo}"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">
${filaLogoMail()}
<tr><td style="padding:0 0 24px;font:15px/1.5 Helvetica,Arial,sans-serif;color:${texto}" align="center">
  <span style="font-weight:700;font-size:20px">${escapar(nombre)}</span><br>¡Compra realizada con éxito!
</td></tr>
<tr><td align="center" style="padding:0 0 28px"><a href="${link}" style="display:inline-block;background:${acento};color:${negro};font:700 16px Helvetica,Arial,sans-serif;text-decoration:none;padding:14px 32px">Ver mis entradas</a>
  <p style="margin:10px 0 0;font:12px/1.4 Helvetica,Arial,sans-serif;color:${texto};opacity:.7">Si no ves los QR de abajo, este botón los abre en la web.</p></td></tr>
${filas}
<tr><td style="padding:8px 0 0;font:14px/1.5 Helvetica,Arial,sans-serif;color:${texto}">
  <p style="margin:0 0 12px;font-weight:700;font-size:16px" align="center">Algunos consejos</p>
  <ul style="margin:0;padding:0 0 0 20px">
    <li style="margin:0 0 8px">Presentá tu entrada en el acceso del evento con tu teléfono.</li>
    <li style="margin:0 0 8px">Guardá este mail: cada QR es una entrada.</li>
    <li style="margin:0 0 8px">Sacale una captura a cada QR: en el festival puede no haber señal.</li>
    <li>Si lo perdés, pedí tus entradas de nuevo en ${urlSitio()}/blurfestival/mis-entradas</li>
  </ul>
</td></tr>
${filaTexturaMail()}
</table></td></tr></table></body></html>`;
}

const escapar = (s: string) =>
  s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
