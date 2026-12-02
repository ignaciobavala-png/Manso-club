'use client';

import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { FestivalCharla } from '@/lib/types/festival';
import { CompactImageUploader } from './CompactImageUploader';
import {
  AYUDA,
  BOTON_AGREGAR,
  BOTON_GUARDAR,
  BOTON_ICONO,
  CARD,
  INPUT,
  LABEL,
  TITULO,
  moverFila,
  siguienteOrden,
} from './festivalComun';

const CARPETA = 'festival/charlas';

/**
 * Panel de charlas de /blurfestival/charlas: una fila por expositor con el
 * título de su charla, una bajada opcional y el texto. Los textos se guardan
 * con el botón; las imágenes y el orden, solos (como en Spots).
 *
 * Dos imágenes: el retrato del círculo (conviene cuadrado y con la cara al
 * centro) y la placa entera de Instagram, que se abre al tocar el círculo.
 * El horario del panel vive en `festival_config.charlas_horario`.
 */
export function FestivalCharlasAdmin() {
  const [charlas, setCharlas] = useState<FestivalCharla[]>([]);
  const [horario, setHorario] = useState('');
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const [{ data }, { data: config }] = await Promise.all([
      supabase.from('festival_charlas').select('*').order('orden', { ascending: true }),
      supabase.from('festival_config').select('charlas_horario').eq('id', 1).maybeSingle(),
    ]);
    setCharlas((data as FestivalCharla[] | null) ?? []);
    setHorario((config as { charlas_horario: string | null } | null)?.charlas_horario ?? '');
    setCargando(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    cargar();
  }, [cargar]);

  const editar = (id: string, campos: Partial<FestivalCharla>) =>
    setCharlas(prev => prev.map(c => (c.id === id ? { ...c, ...campos } : c)));

  const guardar = async (id: string, campos: Partial<FestivalCharla>) => {
    setGuardando(id);
    const { error } = await supabase.from('festival_charlas').update(campos).eq('id', id);
    setGuardando(null);
    if (error) alert(error.message);
  };

  const guardarHorario = async () => {
    setGuardando('horario');
    const { error } = await supabase
      .from('festival_config')
      .update({ charlas_horario: horario.trim() || null })
      .eq('id', 1);
    setGuardando(null);
    if (error) alert(error.message);
  };

  const agregar = async () => {
    const { error } = await supabase
      .from('festival_charlas')
      .insert({ nombre: 'Expositor nuevo', orden: siguienteOrden(charlas) });
    if (error) return alert(error.message);
    cargar();
  };

  const borrar = async (charla: FestivalCharla) => {
    if (!confirm(`¿Borrar la charla de "${charla.nombre}"? No se puede deshacer.`)) return;
    const { error } = await supabase.from('festival_charlas').delete().eq('id', charla.id);
    if (error) return alert(error.message);
    cargar();
  };

  const mover = async (indice: number, delta: number) => {
    setGuardando(charlas[indice].id);
    await moverFila('festival_charlas', charlas, indice, delta);
    setGuardando(null);
    cargar();
  };

  const imagen = (charla: FestivalCharla, campo: 'foto_url' | 'placa_url', url: string | null) => {
    editar(charla.id, { [campo]: url });
    guardar(charla.id, { [campo]: url });
  };

  return (
    <section className="space-y-4">
      <div>
        <h3 className={TITULO}>Panel de charlas</h3>
        <p className={AYUDA}>
          Los expositores de /blurfestival/charlas, en este orden. El título va tal cual se escribe (en
          minúsculas, como en las placas). La fecha es la del festival.
        </p>
      </div>

      <div className={CARD}>
        <label className={LABEL}>Horario de las charlas</label>
        <div className="flex gap-2">
          <input
            type="text"
            value={horario}
            onChange={e => setHorario(e.target.value)}
            placeholder="Ej: 15 a 18 hs"
            className={INPUT}
          />
          <button type="button" onClick={guardarHorario} disabled={guardando === 'horario'} className={BOTON_GUARDAR}>
            {guardando === 'horario' ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            Guardar
          </button>
        </div>
      </div>

      {cargando ? (
        <div className="flex items-center gap-2 text-[13px] text-manso-cream/62">
          <Loader2 size={14} className="animate-spin" />
          Cargando charlas…
        </div>
      ) : (
        charlas.length === 0 && <p className="text-[13px] text-manso-cream/62">Sin charlas todavía.</p>
      )}

      {charlas.map((charla, i) => (
        <div key={charla.id} className={CARD}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] font-black uppercase tracking-widest text-manso-cream/62 truncate">
              {charla.nombre || `Charla ${i + 1}`}
              {!charla.activo && ' · oculta'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button type="button" onClick={() => mover(i, -1)} disabled={i === 0} className={BOTON_ICONO} title="Subir">
                <ArrowUp size={13} />
              </button>
              <button type="button" onClick={() => mover(i, 1)} disabled={i === charlas.length - 1} className={BOTON_ICONO} title="Bajar">
                <ArrowDown size={13} />
              </button>
              <button
                type="button"
                onClick={() => {
                  editar(charla.id, { activo: !charla.activo });
                  guardar(charla.id, { activo: !charla.activo });
                }}
                className={BOTON_ICONO}
                title={charla.activo ? 'Ocultar' : 'Mostrar'}
              >
                {charla.activo ? <Eye size={13} /> : <EyeOff size={13} />}
              </button>
              <button type="button" onClick={() => borrar(charla)} className={`${BOTON_ICONO} hover:text-manso-terra`} title="Borrar">
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {(
              [
                ['foto_url', 'Retrato (círculo)', 'Cuadrado, con la cara al centro.'],
                ['placa_url', 'Placa entera', 'Se abre en grande al tocar el círculo. Opcional.'],
              ] as const
            ).map(([campo, etiqueta, ayuda]) => (
              <div key={campo}>
                <label className={LABEL}>{etiqueta}</label>
                <CompactImageUploader
                  // Al quitar la imagen, el uploader vuelve a nacer vacío.
                  key={charla[campo] ?? 'vacio'}
                  folder={CARPETA}
                  height="h-40"
                  initialPreview={charla[campo]}
                  onUpload={url => imagen(charla, campo, url)}
                />
                <div className="flex items-center justify-between gap-2">
                  <p className={AYUDA}>{ayuda}</p>
                  {charla[campo] && (
                    <button
                      type="button"
                      onClick={() => imagen(charla, campo, null)}
                      className="mt-1 flex items-center gap-1 text-[12px] text-manso-cream/62 hover:text-manso-terra"
                    >
                      <X size={12} /> Quitar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {(
            [
              ['nombre', 'Nombre', 'Ej: Emilse Garzón', false],
              ['titulo', 'Título de la charla', 'Ej: del panóptico al hacktivismo', false],
              ['titulo_en', 'Título (English)', '', false],
              ['bajada', 'Bajada (opcional)', 'Ej: ¿cómo hackear el sistema que nos observa?', false],
              ['bajada_en', 'Bajada (English)', '', false],
              ['texto', 'Texto', 'De qué va la charla y quién la da.', true],
              ['texto_en', 'Texto (English)', '', true],
            ] as const
          ).map(([campo, etiqueta, ejemplo, largo]) => (
            <div key={campo}>
              <label className={LABEL}>{etiqueta}</label>
              {largo ? (
                <textarea
                  value={charla[campo] ?? ''}
                  onChange={e => editar(charla.id, { [campo]: e.target.value })}
                  placeholder={ejemplo}
                  rows={4}
                  className={`${INPUT} resize-y`}
                />
              ) : (
                <input
                  type="text"
                  value={charla[campo] ?? ''}
                  onChange={e => editar(charla.id, { [campo]: e.target.value })}
                  placeholder={ejemplo}
                  className={INPUT}
                />
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={() =>
              guardar(charla.id, {
                nombre: charla.nombre.trim(),
                titulo: charla.titulo.trim(),
                bajada: charla.bajada?.trim() || null,
                texto: charla.texto.trim(),
                titulo_en: charla.titulo_en?.trim() || null,
                bajada_en: charla.bajada_en?.trim() || null,
                texto_en: charla.texto_en?.trim() || null,
              })
            }
            disabled={guardando === charla.id}
            className={BOTON_GUARDAR}
          >
            {guardando === charla.id ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />}
            Guardar
          </button>
        </div>
      ))}

      <button type="button" onClick={agregar} className={BOTON_AGREGAR}>
        <Plus size={12} />
        Agregar charla
      </button>
    </section>
  );
}
