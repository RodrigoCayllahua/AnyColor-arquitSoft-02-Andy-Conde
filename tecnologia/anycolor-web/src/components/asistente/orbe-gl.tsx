'use client';
// =============================================================
// Orbe de Dyro en WebGL: cristal líquido rubí con brillo, borde fresnel y un aro de humo rojo
// que gira alrededor. Cambia según el estado:
//   reposo → respira · escuchando → se expande · pensando → los colores giran rápido · hablando → late con la voz
// Si el navegador no tiene WebGL, se muestra una esfera rubí con CSS. Con "reducir movimiento" queda quieto.
// =============================================================
import { useEffect, useRef, useState } from 'react';

export type EstadoDyro = 'reposo' | 'escuchando' | 'pensando' | 'hablando';

const OBJETIVO: Record<EstadoDyro, { e: number; x: number; s: number }> = {
  reposo: { e: 0.12, x: 0, s: 1 },
  escuchando: { e: 0.35, x: 1, s: 1 },
  pensando: { e: 0.3, x: 0.3, s: 4 },
  hablando: { e: 0.6, x: 0.4, s: 1.6 },
};

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FS = `precision highp float;uniform vec2 r;uniform float t,e,x,s,v;
float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fb(vec3 p){float a=.5,o=0.;for(int i=0;i<4;i++){o+=a*n(p);p*=2.03;a*=.5;}return o;}
void main(){vec2 q=(gl_FragCoord.xy-.5*r)/(.5*min(r.x,r.y));
float R=.66*(1.+x*.09+sin(t*1.2)*.012+v*.05);
float an=atan(q.y,q.x);float d=length(q);float px=2.5/min(r.x,r.y);
float Rd=R*(1.+(n(vec3(cos(an)*1.1,sin(an)*1.1,t*.25*s))-.5)*(.025+e*.04+v*.05));
float a2=an+t*(.18+s*.06)+v*.6;vec3 sp3=vec3(cos(a2)*1.8,sin(a2)*1.8,d*3.5-t*(.25+v*.5));
float humo=fb(sp3+fb(sp3*1.7+t*.1));
float dens=exp(-pow((d-Rd*1.16)/(.085+.05*e+.05*v),2.))*smoothstep(.38,.78,humo)*(.55+e*.6+v*.9);
float glow=exp(-max(d-Rd,0.)*(9.-e*3.))*.35;
vec3 cH=mix(vec3(.75,.05,.18),vec3(1.,.45,.55),humo)*dens+vec3(1.,.16,.3)*glow*.6;
float aH=clamp(dens*.85+glow*.45,0.,1.);
if(d>Rd){gl_FragColor=vec4(cH,aH);return;}
float rr=d/Rd;float z=sqrt(max(1.-rr*rr,0.));vec3 nm=normalize(vec3(q/Rd,z));float tt=t*.18*s;
vec3 w=nm*1.7+vec3(0.,0.,tt);float f1=fb(w+vec3(tt*.7,-tt,0.));float f2=fb(w*1.3+vec3(f1*2.,f1,tt));float f=fb(w+vec3(f1,f2,0.)*1.6);
vec3 crim=vec3(.55,.02,.12),ruby=vec3(1.,.16,.3),rose=vec3(1.,.3,.6),peach=vec3(1.,.7,.54),teal=vec3(.09,.82,.76),deep=vec3(.18,.02,.08);
vec3 c=mix(deep,crim,smoothstep(.15,.45,f));c=mix(c,ruby,smoothstep(.4,.62,f));c=mix(c,rose,smoothstep(.58,.75,f2));
c=mix(c,peach,smoothstep(.72,.86,f)*.8);c+=teal*smoothstep(.78,.92,f2)*.55;
float fr=pow(1.-z,2.4);c=mix(c,vec3(1.,.55,.65),fr*.65);c+=teal*pow(1.-z,6.)*.35;
vec3 L=normalize(vec3(-.45,.55,.7));c+=vec3(1.)*pow(max(dot(reflect(-L,nm),vec3(0,0,1)),0.),38.)*.9;
c*=.85+.3*z;c+=ruby*v*.25;c+=vec3(1.,.62,.7)*smoothstep(.9,.985,rr)*(1.-smoothstep(.985,1.,rr))*.55;
float edge=1.-smoothstep(Rd-px,Rd,d);gl_FragColor=vec4(c*edge+cH*(1.-edge),max(edge,aH));}`;

export function OrbeGL({ estado = 'reposo', className }: { estado?: EstadoDyro; className?: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const estadoRef = useRef(estado);
  const [sinGL, setSinGL] = useState(false);
  useEffect(() => { estadoRef.current = estado; }, [estado]);

  useEffect(() => {
    const cv = lienzo.current;
    const gl = cv?.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
    if (!cv || !gl) { setSinGL(true); return; }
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
    const U = { r: u('r'), t: u('t'), e: u('e'), x: u('x'), s: u('s'), v: u('v') };
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const cur = { ...OBJETIVO.reposo };
    let voz = 0;
    let cuadro = 0;
    const t0 = performance.now();
    const dibujar = (ahora: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(cv.clientWidth * dpr), h = Math.round(cv.clientHeight * dpr);
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h);
      const obj = OBJETIVO[estadoRef.current];
      cur.e += (obj.e - cur.e) * 0.06; cur.x += (obj.x - cur.x) * 0.06; cur.s += (obj.s - cur.s) * 0.06;
      const vozObj = estadoRef.current === 'hablando' ? 0.35 + 0.65 * Math.abs(Math.sin(ahora * 0.013) * Math.sin(ahora * 0.0047)) : 0;
      voz += (vozObj - voz) * 0.25;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(U.r, w, h);
      gl.uniform1f(U.t, quieto ? 2 : (ahora - t0) / 1000);
      gl.uniform1f(U.e, cur.e); gl.uniform1f(U.x, cur.x); gl.uniform1f(U.s, cur.s);
      gl.uniform1f(U.v, quieto ? 0 : voz);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      cuadro = requestAnimationFrame(dibujar);
    };
    cuadro = requestAnimationFrame(dibujar);
    return () => {
      cancelAnimationFrame(cuadro);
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
