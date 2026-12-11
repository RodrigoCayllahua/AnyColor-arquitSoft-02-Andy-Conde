'use client';
/* eslint-disable @next/next/no-img-element */
// =============================================================
// Inicio AnyColor 10 años: intro cinematográfica, Dyro protagonista, ofertas y servicios reales,
// gift cards, resultados y sedes. Los botones de reserva llevan a /reservar (con el servicio elegido),
// y Dyro abre la reserva con el asistente.
// =============================================================
import { Hanken_Grotesk, Montserrat } from 'next/font/google';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { OrbeGL } from '@/components/asistente/orbe-gl';
import { ahorro, enOferta } from '@/components/sitio/precio';
import { useSedes } from '@/components/sitio/sedes';
import { api, precioFinal, soles, type Servicio } from '@/lib/api';
import { iniciarIntro } from './escena-intro';
import './inicio.css';

// Fuentes variables (un solo archivo por fuente, todos los grosores)
const mo = Montserrat({ subsets: ['latin'], variable: '--f-mo', display: 'swap' });
const hk = Hanken_Grotesk({ subsets: ['latin'], variable: '--f-hk', display: 'swap' });

const WHATSAPP = '51991441340';
const wa = (texto: string) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`;
const duracion = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`);
const IMG = '/inicio';
const fotoCategoria = (c: string) => {
  const x = c.toLowerCase();
  if (/mecha|balayage/.test(x)) return `${IMG}/r2.jpg`;
  if (/color|tinte/.test(x)) return `${IMG}/r3.jpg`;
  if (/uña|mani|pedi/.test(x)) return `${IMG}/r4.jpg`;
  if (/corte|peina|cepill/.test(x)) return `${IMG}/r5.jpg`;
  return `${IMG}/r1.jpg`;
};

export function InicioAniversario({ serviciosIniciales = null }: { serviciosIniciales?: Servicio[] | null }) {
  const router = useRouter();
  const raiz = useRef<HTMLDivElement>(null);
  const cabecera = useRef<HTMLElement>(null);
  const [servicios, setServicios] = useState<Servicio[] | null>(serviciosIniciales);
  const [categoria, setCategoria] = useState('');
  const [menu, setMenu] = useState(false);
  const [elegido, setElegido] = useState('');
  const sedes = useSedes();

  // Se refresca en el navegador (precios al día); si la API tarda, ya se ve el catálogo del servidor
  useEffect(() => { api.servicios().then(setServicios).catch(() => setServicios((s) => s ?? [])); }, []);
  // Intro con scroll y red neuronal
  useEffect(() => (raiz.current ? iniciarIntro(raiz.current, cabecera.current) : undefined), []);
  // Las secciones aparecen suavemente al llegar a ellas
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('ver'); io.unobserve(x.target); } }), { threshold: 0.12 });
    raiz.current?.querySelectorAll('.rev').forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [servicios, sedes]);

  const categorias = useMemo(() => [...new Set((servicios ?? []).map((s) => s.categoria))], [servicios]);
  const catActual = categoria || categorias[0] || '';
  const ofertas = useMemo(() => (servicios ?? []).filter(enOferta).sort((a, b) => ahorro(b) - ahorro(a)).slice(0, 3), [servicios]);

  const reservar = (servicioId?: string) => router.push(servicioId ? `/reservar?servicio=${encodeURIComponent(servicioId)}` : '/reservar');
  const dyro = () => router.push('/reservar?dyro=1');

  return (
    <div ref={raiz} className={`ac2 ${mo.variable} ${hk.variable}`}>
      <header ref={cabecera} className="ac2-header sobre">
        <div className="env">
          <a className="marca" href="#inicio" aria-label="AnyColor Salón, inicio">
            <img className="ic" src={`${IMG}/isoc.png`} alt="" /><img className="io" src={`${IMG}/iso.png`} alt="" />
            <span>ANY<b>COLOR</b><small>SALÓN</small></span>
          </a>
          <nav id="nav" className={menu ? 'abierto' : ''} aria-label="Principal" onClick={() => setMenu(false)}>
            <a href="#ofertas">Ofertas</a><a href="#servicios">Servicios</a><a href="#resultados">Resultados</a><a href="#sedes">Sedes</a>
          </nav>
          <div className="acc">
            <Link className="btn borde ing" href="/ingresar">Ingresar</Link>
            <button className="btn rojo" onClick={() => reservar()}>Reservar cita</button>
            <button className="menu" aria-label="Abrir menú" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
            </button>
          </div>
        </div>
      </header>

      <main id="inicio">
        {/* Intro cinematográfica */}
        <section className="intro" aria-label="AnyColor Salón, 10 años">
          <div className="escena">
            <canvas className="seda" aria-hidden="true" />
            <div className="vela" aria-hidden="true" />
            <div className="s1"><img src={`${IMG}/logo.png`} alt="AnyColor Salón" /><p>ESPECIALISTAS EN COLOR · LIMA</p></div>
            <div className="s2" aria-hidden="true"><h2><span className="ln"><span>Una década</span></span><span className="ln"><span>creando <em>color</em></span></span><small>2016 — 2026</small></h2></div>
            <div className="aniv">
              <div className="aniv-grid">
                <div className="arco"><img src={`${IMG}/aniversario.jpg`} alt="Clienta de AnyColor con balayage" /></div>
                <div className="aniv-tx">
                  <div className="neon-diez" role="img" aria-label="10 años"><b>10</b><span>AÑOS</span></div>
                  <span className="lovers">GRACIAS, ANY LOVERS ♥</span>
                  <h2>Diez años haciendo brillar <b>tu color</b></h2>
                  <p>Cada mecha, cada balayage y cada sonrisa al mirarte al espejo nos trajo hasta aquí. Este aniversario es tuyo: ven a celebrarlo con nosotras.</p>
                  <button className="btn rojo" onClick={() => reservar()}>Reservar mi cita de aniversario</button>
                </div>
              </div>
            </div>
            <div className="grano" aria-hidden="true" />
            <div className="fin" aria-hidden="true" />
            <div className="baja" aria-hidden="true">DESLIZA</div>
          </div>
        </section>

        {/* Dyro protagonista */}
        <section className="hero">
          <div className="bruma" aria-hidden="true"><i /><i /><i /></div>
          <div className="env">
            <div>
              <span className="sello"><i>1</i>Especialistas en color y mechas</span>
              <h1>El color que te hace <em>sentir tú</em>.</h1>
              <p className="lead">Mechas, balayage y coloración con estilistas que aman lo que hacen. Elige tu servicio, tu estilista y tu hora en un minuto.</p>
              <div className="ctas"><button className="btn rojo" onClick={() => reservar()}>Reservar cita</button><button className="btn borde ing" onClick={dyro}>Hablar con Dyro</button></div>
              <div className="datos"><div><strong>10</strong>años de trayectoria</div><div><strong>{sedes?.length ?? 3}</strong>sedes en Lima</div><div><strong>1 min</strong>para reservar</div><div><strong>24/7</strong>asistente Dyro</div></div>
            </div>
            <div className="dyro-hero">
              <span className="anillo" aria-hidden="true" /><span className="anillo a2" aria-hidden="true" />
              <button className="orbe-hero" onClick={dyro} aria-label="Hablar con Dyro, tu asistente virtual"><OrbeGL className="size-full" /></button>
              <button className="burbuja bz1" onClick={dyro}><b>Hola, soy Dyro 👋</b>Tu asistente virtual de AnyColor.</button>
              <button className="burbuja bz2" onClick={dyro}><b>Te ayudo a reservar</b>Servicio, estilista y hora en un minuto.</button>
              <button className="burbuja bz3" onClick={dyro}>“¿Mechas o balayage? Te recomiendo según tu cabello.”</button>
              <button className="burbuja bz4" onClick={dyro}><span className="pt" />Disponible 24/7 · por voz o texto</button>
            </div>
          </div>
        </section>

        {/* Reserva rápida */}
        <div className="rapida env">
          <form aria-label="Reserva rápida" onSubmit={(e) => { e.preventDefault(); reservar(elegido || undefined); }}>
            <div className="campo"><label htmlFor="r-serv">¿Qué te quieres hacer?</label>
              <select id="r-serv" value={elegido} onChange={(e) => setElegido(e.target.value)}>
                <option value="">Elige un servicio</option>
                {(servicios ?? []).map((s) => <option key={s.id} value={s.id}>{s.nombre} · {soles(precioFinal(s))}</option>)}
              </select>
            </div>
            <button className="btn rojo" type="submit">Ver horarios</button>
          </form>
        </div>

        {ofertas.length > 0 && (
          <section className="sec" id="ofertas">
            <div className="env">
              <div className="cab rev"><div><span className="linea-roja" /><h2>Ofertas de la semana</h2><p>Precios rebajados por tiempo limitado. Elige una y reserva en un minuto.</p></div></div>
              <div className="grid3">
                {ofertas.map((s) => (
                  <article key={s.id} className="oferta rev">
                    <span className="pct">−{ahorro(s)}%</span><small>{s.categoria}</small><h3>{s.nombre}</h3>
                    <p className="nota">{duracion(s.duracionMin)} · ahorras {soles(s.precio - precioFinal(s))}</p>
                    <div className="precio"><strong>{soles(precioFinal(s))}</strong><s>{soles(s.precio)}</s></div>
                    <button className="btn rojo" onClick={() => reservar(s.id)}>Reservar con descuento</button>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Gift cards */}
        <section className="sec" id="regalos">
          <div className="env">
            <div className="cab rev"><div><span className="linea-roja" /><h2>Regala color</h2><p>Gift cards para mamá, tu amiga o quien quieras consentir. Ella elige el servicio y la fecha, y la canjea al reservar.</p></div></div>
            <div className="regalos rev">
              <a className="gift" href={wa('Hola AnyColor, quiero una gift card de S/ 100')} target="_blank" rel="noopener noreferrer"><img src={`${IMG}/iso.png`} alt="" /><div><small>GIFT CARD</small><strong>S/ 100</strong><span>Corte, cepillado o tratamiento</span></div></a>
              <a className="gift" href={wa('Hola AnyColor, quiero una gift card de S/ 250')} target="_blank" rel="noopener noreferrer"><img src={`${IMG}/iso.png`} alt="" /><div><small>GIFT CARD · 10 AÑOS</small><strong>S/ 250</strong><span>Mechas o balayage</span></div></a>
              <a className="gift" href={wa('Hola AnyColor, quiero una gift card de monto libre')} target="_blank" rel="noopener noreferrer"><img src={`${IMG}/isoc.png`} alt="" /><div><small>GIFT CARD</small><strong>Tú eliges</strong><span>Desde S/ 50 hasta S/ 800</span></div></a>
            </div>
            <div className="como rev"><div><b>1. Elige y paga</b>Escoge el modelo y el monto. Te la enviamos por WhatsApp.</div><div><b>2. Regálala</b>Llega con su nombre y un código único, lista para compartir.</div><div><b>3. Ella la canjea</b>Presenta el código en su cita y el monto se descuenta.</div></div>
          </div>
        </section>

        <section className="sec pasos">
          <div className="env">
            <div className="cab rev"><div><span className="linea-roja" /><h2>Reservar es simple</h2><p>Tres pasos y tu turno queda guardado. O díselo a Dyro y él lo hace contigo.</p></div><button className="btn rojo" onClick={() => reservar()}>Empezar ahora</button></div>
            <div className="grid3">
              <div className="paso rev"><div className="n">1</div><h3>Elige tu servicio</h3><p>Con precio y duración a la vista.</p></div>
              <div className="paso rev"><div className="n">2</div><h3>Estilista y horario</h3><p>Solo quienes pueden atenderte y solo horarios libres de verdad.</p></div>
              <div className="paso rev"><div className="n">3</div><h3>Confirma y listo</h3><p>Te llega la confirmación al instante.</p></div>
            </div>
          </div>
        </section>

        {categorias.length > 0 && (
          <section className="sec" id="servicios">
            <div className="env">
              <div className="cab rev"><div><span className="linea-roja" /><h2>Nuestros servicios</h2><p>Toca <b>+</b> para reservarlo.</p></div></div>
              <div className="cats">
                {categorias.slice(0, 4).map((c) => (
                  <button key={c} className="cat" aria-pressed={c === catActual} onClick={() => setCategoria(c)}><img src={fotoCategoria(c)} alt="" loading="lazy" /><span>{c}</span></button>
                ))}
              </div>
              <div className="tabs" role="tablist">
                {categorias.map((c) => <button key={c} className="tab" role="tab" aria-selected={c === catActual} onClick={() => setCategoria(c)}>{c}</button>)}
              </div>
              <div className="lista">
                {(servicios ?? []).filter((s) => s.categoria === catActual).map((s) => (
                  <div key={s.id} className="item">
                    <div><h3>{s.nombre}</h3><small>{duracion(s.duracionMin)}{enOferta(s) && <> · <span style={{ color: 'var(--rojo)', fontWeight: 600 }}>oferta</span></>}</small></div>
                    <div className="der"><strong>{soles(precioFinal(s))}</strong><button className="mas" onClick={() => reservar(s.id)} aria-label={`Reservar ${s.nombre}`}>+</button></div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="sec" id="resultados" style={{ paddingTop: 0 }}>
          <div className="env">
            <div className="cab rev"><div><span className="linea-roja" /><h2>Resultados reales</h2><p>Trabajos hechos en nuestras sedes.</p></div></div>
            <div className="galeria">
              {[['r1', 'Mechas'], ['r2', 'Balayage'], ['r3', 'Iluminación'], ['r4', 'Uñas'], ['r5', 'Peinado']].map(([f, t]) => (
                <figure key={f}><img src={`${IMG}/${f}.jpg`} alt={t} loading="lazy" /><figcaption>{t}</figcaption></figure>
              ))}
            </div>
          </div>
        </section>

        <section className="sec pasos">
          <div className="env">
            <div className="cab rev"><div><span className="linea-roja" /><h2>Por qué AnyColor</h2></div></div>
            <div className="por">
              <div className="rev"><h3>Especialistas en color</h3><p>Mechas, balayage y coloración son nuestra especialidad desde hace 10 años.</p></div>
              <div className="rev"><h3>Hecho con pasión</h3><p>El corazón de nuestra marca es el cariño con que te atendemos, como en casa.</p></div>
              <div className="rev"><h3>Reserva en un minuto</h3><p>Ves horarios reales, eliges a tu estilista y recibes tu confirmación al instante.</p></div>
            </div>
          </div>
        </section>

        <section className="sec" id="sedes">
          <div className="env">
            <div className="cab rev"><div><span className="linea-roja" /><h2>Nuestras sedes</h2><p>Lunes a sábado de 10:00 a 20:00 y domingo de 10:00 a 17:00. Escríbenos por WhatsApp al <a className="wa" href={`https://wa.me/${WHATSAPP}`}>991 441 340</a>.</p></div></div>
            <div className="grid3">
              {(sedes ?? []).map((s) => (
                <article key={s.id} className="sede rev"><h3>{s.nombre}</h3><p>{s.direccion} · {s.distrito}</p><a href={s.mapsUrl} target="_blank" rel="noopener noreferrer">Cómo llegar →</a></article>
              ))}
            </div>
          </div>
        </section>

        <section className="env" style={{ paddingBottom: 20 }}>
          <div className="final rev">
            <div><span className="lovers" style={{ margin: '0 0 14px' }}>TE ESTAMOS ESPERANDO</span><h2>Mereces un momento <em>solo para ti</em></h2><p>Relájate, conversa con tu estilista y sal del salón sintiéndote tú. Tu cita está a un clic.</p></div>
            <button className="btn rojo" onClick={() => reservar()}>Reservar mi cita</button>
          </div>
        </section>
      </main>

      <footer className="ac2-footer">
        <div className="env">
          <div><a className="marca" href="#inicio"><img src={`${IMG}/isoc.png`} alt="" /><span>ANY<b>COLOR</b><small>SALÓN</small></span></a><p style={{ marginTop: 14, maxWidth: 300 }}>10 años como especialistas en color y mechas. Surco · San Borja · Miraflores.</p></div>
          <div><h4>Salón</h4><ul><li><a href="#servicios">Servicios</a></li><li><a href="#ofertas">Ofertas</a></li><li><a href="#resultados">Resultados</a></li></ul></div>
          <div><h4>Tu cuenta</h4><ul><li><Link href="/ingresar">Ingresar</Link></li><li><Link href="/mis-citas">Mis citas</Link></li><li><Link href="/reservar">Reservar</Link></li></ul></div>
          <div><h4>Ayuda</h4><ul><li><a className="wa" href={`https://wa.me/${WHATSAPP}`}>WhatsApp 991 441 340</a></li><li><a href="#sedes">Sedes y horarios</a></li></ul></div>
          <div className="legal"><span>© 2026 AnyColor Salón</span></div>
        </div>
      </footer>

      <button className="dyro-btn" onClick={dyro} aria-label="Hablar con Dyro, tu asistente"><span className="tip">Pregúntale a Dyro</span><OrbeGL className="size-full" /></button>
    </div>
  );
}
