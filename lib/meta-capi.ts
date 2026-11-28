import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { PIXEL_BLUR } from '@/lib/pixel-blur';
import { SITE_URL } from '@/lib/constants';

/**
 * API de Conversiones de Meta para el píxel de BLUR. Solo servidor.
 *
 * El Purchase del navegador (`PixelCompra`) depende de que el comprador vuelva
 * a la web y de que nada bloquee el píxel. Este sale cuando se confirma el
 * cobro (`alCobrar`), con `event_id` = id de la orden: el mismo `eventID` que
 * usa el navegador, así Meta cuenta una sola venta aunque lleguen las dos.
 *
 * Sin `META_CAPI_TOKEN` no hace nada. `META_TEST_EVENT_CODE` manda todo a
 * "Probar eventos" del Administrador de eventos; sacarla al terminar de probar.
 */

const VERSION = process.env.META_GRAPH_VERSION || 'v24.0';
/** Meta rechaza eventos con `event_time` de más de 7 días. */
const DIAS_QUE_ACEPTA = 7;

const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

export interface OrdenParaMeta {
  id: string;
  nombre: string;
  email: string;
  total_ars: number;
  items: { entrada_id: string; cantidad: number; precio_ars: number }[];
  meta_fbp?: string | null;
  meta_fbc?: string | null;
  meta_ip?: string | null;
  meta_ua?: string | null;
  meta_url?: string | null;
  pagada_at?: string | null;
}

export const capiActiva = () => Boolean(process.env.META_CAPI_TOKEN);

/** Nombre y apellido para `fn`/`ln`: la primera palabra y el resto. */
function partirNombre(nombre: string): { fn?: string; ln?: string } {
  const partes = nombre.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return { fn: partes[0], ln: partes.length > 1 ? partes.slice(1).join(' ') : undefined };
}

function cuerpoPurchase(orden: OrdenParaMeta) {
  const email = orden.email.trim().toLowerCase();
  const { fn, ln } = partirNombre(orden.nombre);
  const pagada = orden.pagada_at ? Date.parse(orden.pagada_at) : Date.now();
  const evento = {
    event_name: 'Purchase',
    event_time: Math.floor((Number.isFinite(pagada) ? pagada : Date.now()) / 1000),
    event_id: orden.id,
    action_source: 'website',
    event_source_url: orden.meta_url || `${SITE_URL}/blurfestival/tickets`,
    user_data: {
      em: [sha256(email)],
      ...(fn && { fn: [sha256(fn)] }),
      ...(ln && { ln: [sha256(ln)] }),
      country: [sha256('ar')],
      // El mail identifica al comprador entre compras: no hay cuentas.
      external_id: [sha256(email)],
      ...(orden.meta_ip && { client_ip_address: orden.meta_ip }),
      ...(orden.meta_ua && { client_user_agent: orden.meta_ua }),
      ...(orden.meta_fbp && { fbp: orden.meta_fbp }),
      ...(orden.meta_fbc && { fbc: orden.meta_fbc }),
    },
    custom_data: {
      currency: 'ARS',
      value: orden.total_ars,
      content_type: 'product',
      content_ids: orden.items.map(i => i.entrada_id),
      contents: orden.items.map(i => ({ id: i.entrada_id, quantity: i.cantidad, item_price: i.precio_ars })),
      num_items: orden.items.reduce((n, i) => n + i.cantidad, 0),
    },
  };
  return {
    data: [evento],
    ...(process.env.META_TEST_EVENT_CODE && { test_event_code: process.env.META_TEST_EVENT_CODE }),
  };
}

/**
 * Manda el Purchase de una orden pagada, una sola vez: reclama
 * `meta_enviado_at` antes de mandar y lo libera si Meta no lo acepta, para que
 * lo reintente el cron. Nunca tira: un fallo de Meta no puede frenar el cobro.
 */
export async function enviarPurchaseMeta(supabase: SupabaseClient, orden: OrdenParaMeta): Promise<void> {
  const token = process.env.META_CAPI_TOKEN;
  if (!token || !(orden.total_ars > 0)) return;

  const { data: reclamada } = await supabase
    .from('festival_ordenes')
    .update({ meta_enviado_at: new Date().toISOString() })
    .eq('id', orden.id)
    .is('meta_enviado_at', null)
    .select('id')
    .maybeSingle();
  if (!reclamada) return;

  try {
    const res = await fetch(`https://graph.facebook.com/${VERSION}/${PIXEL_BLUR}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpoPurchase(orden)),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text().catch(() => '')}`);
  } catch (e) {
    console.error(`Meta CAPI, Purchase de la orden ${orden.id}:`, e);
    await supabase.from('festival_ordenes').update({ meta_enviado_at: null }).eq('id', orden.id);
  }
}

/** Reintenta las pagadas que Meta no recibió, dentro de los días que todavía acepta. */
export async function reintentarPurchasesMeta(supabase: SupabaseClient): Promise<number> {
  if (!capiActiva()) return 0;
  const desde = new Date(Date.now() - (DIAS_QUE_ACEPTA * 24 - 1) * 3600_000).toISOString();
  const { data } = await supabase
    .from('festival_ordenes')
    .select('id, nombre, email, total_ars, items, meta_fbp, meta_fbc, meta_ip, meta_ua, meta_url, pagada_at')
    .eq('estado', 'pagada')
    .is('meta_enviado_at', null)
    .gt('total_ars', 0)
    .gt('pagada_at', desde)
    .limit(20);
  for (const fila of data ?? []) {
    await enviarPurchaseMeta(supabase, { ...(fila as OrdenParaMeta), total_ars: Number(fila.total_ars) });
  }
  return data?.length ?? 0;
}

