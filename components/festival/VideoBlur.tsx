'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * El video de /blurfestival/ya: arranca solo, mudo y en loop (es la única forma
 * de que el navegador lo reproduzca sin un toque) y tiene un botón para
 * prenderle el sonido.
 *
 * `diferido`: no baja nada hasta que entra en pantalla. Es para el segundo
 * video de la página, para que no compita con el primero en el celular.
 */
export function VideoBlur({ src, poster, diferido = false }: { src: string; poster: string; diferido?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [mudo, setMudo] = useState(true);
  const [visible, setVisible] = useState(!diferido);

  useEffect(() => {
    if (!diferido || visible) return;
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '300px' });
    obs.observe(el);
    return () => obs.disconnect();
  }, [diferido, visible]);

  useEffect(() => {
    if (visible) ref.current?.play().catch(() => {});
  }, [visible]);

  const alternarSonido = () => {
    const el = ref.current;
    if (!el) return;
    el.muted = !el.muted;
    setMudo(el.muted);
    if (!el.muted) el.play().catch(() => {});
  };

  return (
    <div className="relative w-full aspect-video max-h-[62vh] bg-black overflow-hidden">
      <video
        ref={ref}
        src={visible ? src : undefined}
        poster={poster}
        muted
        loop
        playsInline
        autoPlay={visible}
        preload={visible ? 'auto' : 'none'}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <button
        type="button"
        onClick={alternarSonido}
        aria-label={mudo ? 'Activar sonido' : 'Silenciar'}
        className="absolute left-3 bottom-3 fest-menu text-[13px] leading-none uppercase bg-black/60 text-white px-2.5 py-2 backdrop-blur-sm hover:bg-black/80 transition-colors"
      >
        {mudo ? '🔇 Sonido' : '🔊 Silenciar'}
      </button>
    </div>
  );
}
