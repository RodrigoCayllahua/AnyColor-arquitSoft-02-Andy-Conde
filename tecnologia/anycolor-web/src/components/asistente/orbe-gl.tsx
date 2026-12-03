'use client';
// =============================================================
// Orbe de Dyro en WebGL: cristal líquido rubí con brillo, borde fresnel y un humo de seda
// alrededor. Cambia según el estado, siempre de forma suave:
//   reposo → respira · escuchando → se abre · pensando → los colores giran · hablando → el humo late con la voz
// Si el navegador no tiene WebGL, se muestra una esfera rubí con CSS. Con "reducir movimiento" queda quieto.
// Fuera de pantalla deja de dibujar para no gastar batería.
// =============================================================
import { useEffect, useRef, useState } from 'react';

export type EstadoDyro = 'reposo' | 'escuchando' | 'pensando' | 'hablando';

const OBJETIVO: Record<EstadoDyro, { e: number; x: number; s: number }> = {
  reposo: { e: 0.12, x: 0, s: 1 },
  escuchando: { e: 0.35, x: 1, s: 1 },
  pensando: { e: 0.3, x: 0.3, s: 4 },
  hablando: { e: 0.6, x: 0.4, s: 1.6 },
};

/** Pulso de voz compartido: quien lee en voz alta lo sube en cada palabra para que el humo reaccione. */
export const pulsoDyro = { valor: 0, mic: 0 };

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;uniform vec2 r;uniform float t,e,x,s,v,f;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,o=0.;for(int i=0;i<4;i++){o+=a*n(p);p*=2.03;a*=.5;}return o;}
void main(){vec2 q=(gl_FragCoord.xy-.5*r)/(.5*min(r.x,r.y));float R=.64*(1.+x*.09+sin(t*1.2)*.012+v*.05);
float an=atan(q.y,q.x);float d=length(q);float px=2.5/min(r.x,r.y);float Rd=R*(1.+(n(vec3(cos(an)*1.1,sin(an)*1.1,f*.25))-.5)*(.025+e*.04+v*.05));
vec2 hp=q*1.5;float t2=t*.07+f*.035;
vec2 wq=vec2(fb(vec3(hp,t2)),fb(vec3(hp+vec2(5.2,1.3),t2)));
float ff=fb(vec3(hp*1.15+2.2*wq,t2*.8));
float plie=pow(sin(ff*7.+an*1.5+t*.35+v*1.2)*.5+.5,5.);
float banda=exp(-pow((d-Rd*(1.15+v*.04))/(.12+.03*e+.04*v),2.));
float hu=ff;float de=banda*smoothstep(.25,.7,ff)*(1.1+e*.4+v*.7);
float borde=smoothstep(.97,.78,d);de*=borde;float gl=exp(-max(d-Rd,0.)*(9.-e*3.))*.3*borde;
vec3 cH=(mix(vec3(.62,.07,.16),vec3(.95,.3,.4),smoothstep(.35,.8,ff))+vec3(1.,.72,.78)*plie*.45)*de+vec3(.86,.2,.29)*gl*.55;
float aH=clamp(de*.75+plie*de*.25+gl*.4,0.,.85);
if(d>Rd){gl_FragColor=vec4(cH,aH);return;}
float rr=d/Rd;float z=sqrt(max(1.-rr*rr,0.));vec3 nm=normalize(vec3(q/Rd,z));float tt=f*.18;vec3 w=nm*1.7+vec3(0.,0.,tt);
float f1=fb(w+vec3(tt*.7,-tt,0.));float f2=fb(w*1.3+vec3(f1*2.,f1,tt));float f=fb(w+vec3(f1,f2,0.)*1.6);
vec3 c=mix(vec3(.16,.01,.04),vec3(.5,.02,.1),smoothstep(.15,.45,f));c=mix(c,vec3(.86,.2,.29),smoothstep(.4,.62,f));c=mix(c,vec3(1.,.36,.55),smoothstep(.58,.75,f2));
c=mix(c,vec3(1.,.72,.6),smoothstep(.72,.86,f)*.7);float fr=pow(1.-z,2.4);c=mix(c,vec3(1.,.55,.65),fr*.6);
vec3 L=normalize(vec3(-.45,.55,.7));c+=vec3(1.)*pow(max(dot(reflect(-L,nm),vec3(0,0,1)),0.),38.)*.9;c*=.85+.3*z;c+=vec3(.86,.2,.29)*v*.25;
c+=vec3(1.,.62,.7)*smoothstep(.9,.985,rr)*(1.-smoothstep(.985,1.,rr))*.55;float ed=1.-smoothstep(Rd-px,Rd,d);gl_FragColor=vec4(c*ed+cH*(1.-ed),max(ed,aH));}`;

export function OrbeGL({ estado = 'reposo', className }: { estado?: EstadoDyro; className?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estadoRef = useRef(estado);
  const [sinGL, setSinGL] = useState(false);
  useEffect(() => { estadoRef.current = estado; }, [estado]);

  useEffect(() => {
    const cv = lienzo.current;
    if (!cv) return;
    const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: true });
    if (!gl) { setSinGL(true); return; }
    const sh = (tipo: number, src: string) => { const o = gl.createShader(tipo)!; gl.shaderSource(o, src); gl.compileShader(o); return o; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { setSinGL(true); return; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const lp = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(lp);
    gl.vertexAttribPointer(lp, 2, gl.FLOAT, false, 0, 0);
    const u = (k: string) => gl.getUniformLocation(pr, k);
    const U = { r: u('r'), t: u('t'), e: u('e'), x: u('x'), s: u('s'), v: u('v'), f: u('f') };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    let enVista = true;
    const io = new IntersectionObserver((es) => { enVista = es[0].isIntersecting; });
    io.observe(cv);
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cur = { ...OBJETIVO.reposo };
    let voz = 0, fase = 0, cuadro = 0;
    const t0 = performance.now();
    let previo = t0;
    const dibujar = (ahora: number) => {
      cuadro = requestAnimationFrame(dibujar);
      if (!enVista || !cv.offsetParent) return;
      const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 700 ? 1.5 : 2);
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (!w || !h) return;
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h);
      const est = estadoRef.current, obj = OBJETIVO[est];
      cur.e += (obj.e - cur.e) * 0.035; cur.x += (obj.x - cur.x) * 0.035; cur.s += (obj.s - cur.s) * 0.035;
      pulsoDyro.valor *= 0.93;
      const objetivo = est === 'hablando'
        ? 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(ahora * 0.003)) + 0.35 * pulsoDyro.valor
        : est === 'escuchando' ? Math.min(pulsoDyro.mic, 1) * 0.7 : 0;
      voz += (objetivo - voz) * 0.05;
      const dt = Math.min((ahora - previo) / 1000, 0.05);
      previo = ahora;
      fase += dt * cur.s * (1 + voz * 0.6);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.r, w, h);
      gl.uniform1f(U.t, quieto ? 2 : (ahora - t0) / 1000);
      gl.uniform1f(U.e, cur.e); gl.uniform1f(U.x, cur.x); gl.uniform1f(U.s, cur.s);
      gl.uniform1f(U.v, quieto ? 0 : voz);
      gl.uniform1f(U.f, quieto ? 2 : fase);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (quieto) cancelAnimationFrame(cuadro);
    };
    cuadro = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(cuadro);
      io.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    };
  }, []);

  return (
    <span className={`relative block ${className ?? ''}`} aria-hidden>
      {sinGL ? (
        <span className="absolute inset-[17%] rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffd2c0,#ff2a4d_35%,#a30d2c_65%,#2a0510)] shadow-[0_0_40px_rgb(255_42_77/0.5)]" />
      ) : (
        <canvas ref={lienzo} className="absolute inset-0 size-full" />
      )}
    </span>
  );
}
