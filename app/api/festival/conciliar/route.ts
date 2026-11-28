import { NextResponse } from 'next/server';
import { ORDEN_REDES } from '@/lib/cripto-redes';
import { adminFestival, confirmarGestion, enviarMailTickets, sincronizarRed, vencerOrdenes } from '@/lib/festival-compra';
import { reintentarPurchasesMeta } from '@/lib/meta-capi';

export const maxDuration = 60;

/**
 * Cron del cobro en cripto. La pantalla de pago ya lee la cadena mientras el
 * comprador la tiene abierta; esto cubre al que la cerró apenas mandó la
 * transferencia: lee cada red con órdenes abiertas, vence las que pasaron su
 * plazo y reintenta los mails que fallaron. También reintenta las órdenes
 * pagadas que Manso Gestión no llegó a confirmar (sin eso el lector de la
 * puerta las rechaza).
 */
export async function GET(request: Request) {
  if (request.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = adminFestival();
  const redes: Record<string, string> = {};
  for (const red of ORDEN_REDES) {
    try {
      await sincronizarRed(supabase, red, { forzar: true });
      redes[red] = 'ok';
    } catch (e) {
      redes[red] = e instanceof Error ? e.message : String(e);
      console.error(`Conciliación de ${red}:`, e);
    }
  }

  await vencerOrdenes(supabase);

  // Conteo de visitas: borra lo que pasó la retención del panel.
  const { error: errorConteo } = await supabase.rpc('festival_conteo_purgar');
  if (errorConteo) console.error('Limpieza del conteo:', errorConteo.message);

  const { data: sinConfirmar } = await supabase
    .from('festival_ordenes')
    .select('id, gestion_event_id, gestion_confirmada')
    .eq('estado', 'pagada')
    .not('gestion_event_id', 'is', null)
    .eq('gestion_confirmada', false)
    .limit(20);
  for (const orden of sinConfirmar ?? []) await confirmarGestion(supabase, orden);

  const { data: sinMail } = await supabase
    .from('festival_ordenes')
    .select('id, nombre, email, cantidad_entradas, total_ars')
    .eq('estado', 'pagada')
    .eq('mail_enviado', false)
    .gt('total_ars', 0)
    .limit(20);
  for (const orden of sinMail ?? []) await enviarMailTickets(supabase, orden);

  // Purchases que Meta no recibió (API de Conversiones caída o sin token en su momento).
  const meta = await reintentarPurchasesMeta(supabase);

  return NextResponse.json({ ok: true, redes, gestion: sinConfirmar?.length ?? 0, mails: sinMail?.length ?? 0, meta });
}
