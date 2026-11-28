import { cache } from 'react';
import { createSupabaseAnon } from '@/lib/supabase';

/**
 * El layout (metadata y JSON-LD) y la página (la ficha) piden el mismo
 * producto: `cache` hace una sola consulta por request.
 */
export const getProducto = cache(async (id: string) => {
  const supabase = createSupabaseAnon();
  const { data } = await supabase
    .from('productos')
    .select('*')
    .eq('id', id)
    .eq('active', true)
    .maybeSingle();
  return data;
});
