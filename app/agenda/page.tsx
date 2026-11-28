import { createSupabaseAnon } from '@/lib/supabase';
import { AgendaCliente, type AgendaItem, type EventoFecha } from './AgendaCliente';

// Misma ventana que la home: lo que se cargue en el panel aparece solo.
export const revalidate = 30;

/** Lo que ve cualquiera sin sesión. El resto lo suma el cliente si hay login. */
export default async function AgendaPage() {
  const supabase = createSupabaseAnon();
  const [agendaRes, todasRes, eventosRes] = await Promise.all([
    supabase
      .from('agenda')
      .select('*')
      .eq('activo', true)
      .eq('visibilidad', 'publico')
      .order('created_at', { ascending: true }),
    supabase.from('agenda').select('visibilidad').eq('activo', true),
    supabase.from('eventos').select('*').eq('activo', true).order('fecha', { ascending: true }),
  ]);

  const todas = (todasRes.data || []) as { visibilidad: string }[];

  return (
    <AgendaCliente
      itemsIniciales={(agendaRes.data || []) as AgendaItem[]}
      eventosIniciales={(eventosRes.data || []) as EventoFecha[]}
      hayOcultosInicial={todas.some(i => i.visibilidad !== 'publico')}
    />
  );
}
