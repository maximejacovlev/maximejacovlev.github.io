(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const still = document.documentElement.classList.contains('still');
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const dpr = () => Math.min(devicePixelRatio || 1, 2);
const hash = i => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };
const fit = (c, r = dpr()) => { const w = Math.round(c.clientWidth * r), h = Math.round(c.clientHeight * r); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; return true; } return false; };
function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p); gl.useProgram(p);
  return p;
}

/* One loop drives everything; each item runs only while on screen. */
const items = [];
const seen = new IntersectionObserver(es => es.forEach(e => { const it = items.find(i => i.el === e.target); if (it) it.vis = e.isIntersecting; }), { rootMargin: '120px' });
const add = (el, draw) => { const it = { el, draw, vis: false }; items.push(it); seen.observe(el); };
let dt = .016, tp = 0;
const follow = (a, b, rate) => a + (b - a) * (1 - Math.exp(-dt * rate)); // same feel at 60 and 120 Hz
function loop(t) { dt = Math.min(.5, (t - tp) / 1000); tp = t; for (const i of items) if (i.vis) i.draw(t / 1000); if (!still) requestAnimationFrame(loop); }
const pinP = el => { const r = el.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };
const setStep = (steps, n) => steps.forEach((s, i) => { s.classList.toggle('on', i === n); s.classList.toggle('past', i < n); });

/* ---------- pixel field ---------- */
const mouse = { x: -9999, y: -9999 };
addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
$$('.pixels').forEach(c => {
  const gl = c.getContext('webgl', { antialias: false, alpha: false });
  if (!gl) return void c.remove();
  const p = program(gl, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}', `
precision highp float;uniform vec2 R,M;uniform float T,C,K;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float field(vec2 q){
  vec2 u=q/R;float y=1.-u.y,x=u.x-.5;
  float w=(n(vec2(u.x*2.2+T*.05,y*2.-T*.04))-.5)*.2+(n(vec2(u.x*5.-T*.06,y*4.+T*.05))-.5)*.08;
  y+=w;
  if(K>.5)return smoothstep(.08,.82,y+x*x*.5);
  float c=.5+x*x*-.35;
  return smoothstep(.0,.44,y-(c-.46))*(1.-smoothstep(.12,.42,y-c));
}
void main(){
  vec2 q=gl_FragCoord.xy,i=floor(q/C),l=fract(q/C);
  float f=field(q),g=field((i+.5)*C);
  float d=length((i+.5)*C-M)/(C*9.);
  float m=exp(-d*d)*.42;
  float r=h(i+7.),tw=.5+.5*sin(T*(.5+r*1.3)+r*40.);
  float on=step(.1+.8*r,g*.86+(tw-.5)*.34+m)*step(.02,g+m);
  float box=step(.07,l.x)*step(.07,l.y);
  vec3 W=vec3(1),L=vec3(.651,.949,.227),P=vec3(.79,.985,.47);
  vec3 col=mix(W,L,f*.82);
  float edge=1.-smoothstep(.8,1.,g);
  col=mix(col,mix(P,L,clamp(g*1.1+m,0.,1.)),on*box*(.28+.62*edge)*smoothstep(0.,.2,g+m));
  gl_FragColor=vec4(col,1);
}`);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); gl.useProgram(p);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const u = n => gl.getUniformLocation(p, n), U = { R: u('R'), M: u('M'), T: u('T'), C: u('C'), K: u('K') };
  let mx = -9999, my = -9999;
  add(c, t => {
    if (fit(c, 1)) gl.viewport(0, 0, c.width, c.height); // blocks stay crisp at 1x, and it costs 4x less on Retina
    const b = c.getBoundingClientRect(), r = c.width / b.width;
    const tx = (mouse.x - b.left) * r, ty = (b.bottom - mouse.y) * r;
    if (mx < -999) { mx = tx; my = ty; } mx = follow(mx, tx, 7); my = follow(my, ty, 7);
    gl.uniform2f(U.R, c.width, c.height); gl.uniform2f(U.M, mx, my);
    gl.uniform1f(U.T, still ? 8 : t + 8); gl.uniform1f(U.C, Math.round((innerWidth < 820 ? 12 : 16) * r));
    gl.uniform1f(U.K, c.dataset.field === 'contact' ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  });
});

/* ---------- hero logos fly off with scroll ---------- */
{
  const hero = $('.hero'), logos = $$('.fly img');
  const L = logos.map((el, i) => { const cs = getComputedStyle(el); return { el, i, x: +cs.getPropertyValue('--x'), r: +cs.getPropertyValue('--r') }; });
  const face = $('.portrait'); let t0 = 0;
  const back = x => 1 + 2.1 * (x - 1) ** 3 + 1.1 * (x - 1) ** 2; // slight overshoot
  if (!still) add(hero, t => {
    const phone = innerWidth < 821; if (!t0 && face.complete) t0 = t;
    const fr = phone ? face.getBoundingClientRect() : 0, hr = phone ? hero.getBoundingClientRect() : 0;
    const p = clamp(scrollY / (hero.offsetHeight * .8)), e = p * p * .7 + p * .3;
    const mx = mouse.x < -999 ? 0 : mouse.x / innerWidth - .5, my = mouse.x < -999 ? 0 : mouse.y / innerHeight - .5;
    for (const { el, i, x, r } of L) {
      const dir = x < 50 ? -1 : 1, k = .7 + hash(i + 3) * .8, depth = 10 + hash(i) * 22;
      const dx = dir * e * innerWidth * .42 * k + mx * depth;
      const dy = -e * innerHeight * (.25 + .75 * hash(i + 9)) + Math.sin(t * .7 + i * 1.9) * 7 + my * depth;
      if (phone) {
        const a = t0 ? clamp((t - t0 - .35 - i * .1) / 1.1) : 0, o = a > 0 ? back(a) : 0, w = el.offsetWidth;
        const bx = (fr.left - hr.left + fr.width * .5 - el.offsetLeft - w / 2) * (1 - o), by = (fr.top - hr.top + fr.height * .55 - el.offsetTop - w / 2) * (1 - o);
        el.style.opacity = a > 0 ? 1 : 0;
        el.style.transform = `translate3d(${(dx + bx).toFixed(1)}px,${(dy + by).toFixed(1)}px,0) rotate(${(r + dir * e * 150 * k - dir * 120 * (1 - o)).toFixed(1)}deg) scale(${((.4 + .6 * o) * (1 + e * .9 * k)).toFixed(3)})`;
        continue;
      }
      el.style.opacity = '';
      el.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) rotate(${(r + dir * e * 150 * k + Math.sin(t * .5 + i) * 2).toFixed(1)}deg) scale(${(1 + e * .9 * k).toFixed(3)})`;
    }
  });
}

/* ---------- words light up ---------- */
{
  const w = $('.words');
  const wrap = n => { [...n.childNodes].forEach(c => {
    if (c.nodeType === 3) { const f = document.createDocumentFragment(); c.data.split(/(\s+)/).forEach(s => { if (/\S/.test(s)) { const i = document.createElement('i'); i.textContent = s; f.append(i); } else f.append(s); }); c.replaceWith(f); } else wrap(c); }); };
  if (!still) {
    wrap(w); const ws = $$('i', w);
    add(w, () => { const r = w.getBoundingClientRect(), p = clamp((innerHeight * .86 - r.top) / (r.height + innerHeight * .36)); ws.forEach((el, i) => el.style.setProperty('--a', (.16 + .84 * clamp(p * ws.length * 1.08 - i)).toFixed(2))); });
  }
}

/* ---------- 3D ramp ---------- */
(() => {
  const pin = $('[data-pin=ramp]'), c = $('.ramp'), steps = $$('.step', pin), G = window.RAMP_GEO;
  const gl = c.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  const which = p => p < .2 ? 0 : p < .45 ? 1 : p < .72 ? 2 : 3;
  // the line reaches each point exactly when its argument appears
  const prog = $('.prog', pin), dots = $$('b', prog), K = [[.02, 0], [.2, .2], [.45, .6], [.72, 1]];
  const progress = p => {
    let f = p >= K[3][0] ? 1 : 0;
    for (let i = 0; i < 3; i++) if (p >= K[i][0] && p < K[i + 1][0]) f = K[i][1] + (p - K[i][0]) / (K[i + 1][0] - K[i][0]) * (K[i + 1][1] - K[i][1]);
    prog.style.setProperty('--f', f.toFixed(4));
    const s = which(p); dots.forEach((d, i) => { d.classList.toggle('done', i < s); d.classList.toggle('now', i === s - 1); });
  };
  if (!gl || !G) { add(pin, () => { const t = pinP(pin); setStep(steps, which(t)); progress(t); }); return; }
  const pr = program(gl, `attribute vec3 a,b;uniform mat4 V;uniform vec3 O;uniform float S;varying vec3 N,W,L;
void main(){L=a*S;W=L+O;N=b;gl_Position=V*vec4(W,1);}`, `precision highp float;varying vec3 N,W,L;uniform vec3 A,E;uniform float H,Q;
float h(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){vec3 n=normalize(N),v=normalize(E-W);if(dot(n,v)<0.)n=-n;
 if(Q>.9){ // polished steel: a soft studio reflected in the pipe
  vec3 q=reflect(-v,n);float u=q.z;
  float e=.16+.75*smoothstep(.1,.55,u)*(1.-smoothstep(.72,.98,u))+.35*smoothstep(-.75,-.45,u)*(1.-smoothstep(-.4,-.1,u));
  e+=.5*pow(1.-max(dot(n,v),0.),4.);
  gl_FragColor=vec4(vec3(.86,.9,.94)*e+.05,1);return;}
 vec3 k=normalize(vec3(-.55,-.75,1.)),r=normalize(vec3(.7,.8,.25));
 float d=max(dot(n,k),0.),b=max(dot(n,r),0.),s=pow(max(dot(n,normalize(k+v)),0.),mix(22.,70.,Q));
 float f=pow(1.-max(dot(n,v),0.),3.);
 float ao=mix(.62,1.,smoothstep(-.1,1.1,W.z));
 float r0=length(L.xz-vec2(0.,1.8));
 float grain=abs(n.y)>.9?(L.z>1.2||r0<1.801?n2(vec2((L.x>1.7?L.z:r0)*260.,3.)):n2(vec2(L.z*60.,L.x*2.2))*.7+n2(vec2(L.z*150.,L.x*5.))*.3):n2(vec2(L.y*46.,(L.x+L.z)*2.2))*.65+n2(vec2(L.y*130.,(L.x+L.z)*5.))*.35;
 float wood=Q<.1?.86+.26*grain:1.;
 vec3 c=A*wood*(.2+.82*d+.22*b)*ao+vec3(1.,.97,.9)*s*mix(.1,.75,Q)+vec3(.65,.95,.23)*f*(.1+.2*H);
 gl_FragColor=vec4(pow(c,vec3(.92)),1);}`);
  const dec = (s, T) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); };
  const P = dec(G.pos, Int16Array), N = dec(G.nor, Int8Array), nv = P.length / 3, SC = 2.4;
  const ball = []; const A = 28, B = 16, pt = (i, j) => { const u = i / A * 6.2832, v = j / B * 3.1416; return [Math.sin(v) * Math.cos(u), Math.sin(v) * Math.sin(u), Math.cos(v)]; };
  for (let i = 0; i < A; i++) for (let j = 0; j < B; j++) ball.push(...pt(i, j), ...pt(i + 1, j), ...pt(i + 1, j + 1), ...pt(i, j), ...pt(i + 1, j + 1), ...pt(i, j + 1));
  const pos = new Float32Array(P.length + ball.length), nor = new Float32Array(pos.length);
  for (let i = 0; i < P.length; i++) { pos[i] = P[i] / 32767; nor[i] = N[i] / 127; }
  pos.set(ball.map(x => x * .085 / SC), P.length); nor.set(ball, P.length);
  for (const [n, d] of [['a', pos], ['b', nor]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    const l = gl.getAttribLocation(pr, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 0, 0);
  }
  const u = {}; ['V', 'O', 'S', 'A', 'E', 'H', 'Q'].forEach(n => u[n] = gl.getUniformLocation(pr, n));
  gl.enable(gl.DEPTH_TEST);
  const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function view(E, C, fov, asp, sx, sy) {
    const z = norm(E.map((x, i) => x - C[i])), x = norm(cross([0, 0, 1], z)), y = cross(z, x), f = 1 / Math.tan(fov / 2), n = .1, F = 40;
    const a = [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]], t = [-dot(x, E), -dot(y, E), -dot(z, E)], o = new Float32Array(16);
    for (let i = 0; i < 4; i++) { const r = i < 3 ? [a[i * 3], a[i * 3 + 1], a[i * 3 + 2]] : t; o[i * 4] = r[0] * f / asp - sx * r[2]; o[i * 4 + 1] = r[1] * f - sy * r[2]; o[i * 4 + 2] = r[2] * (F + n) / (n - F) + (i === 3 ? 2 * F * n / (n - F) : 0); o[i * 4 + 3] = -r[2]; }
    return o;
  }
  const wood = { deck: [.86, .7, .48], ribs: [.66, .49, .3], studs: [.52, .34, .2], coping: [.62, .65, .66] }, lime = [.6, .9, .2];
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  let sp = still ? .4 : 0;
  add(c, t => {
    if (fit(c)) gl.viewport(0, 0, c.width, c.height);
    const target = still ? .4 : pinP(pin); sp = still ? target : follow(sp, target, 8);
    if (!still) { setStep(steps, which(target)); progress(target); }
    const ex = ss(.17, .36, sp) * (1 - ss(.7, .85, sp)), ex2 = ss(.42, .58, sp) * (1 - ss(.7, .84, sp));
    const hd = ss(.2, .32, sp) * (1 - ss(.42, .5, sp)), hs = ss(.47, .56, sp) * (1 - ss(.68, .76, sp)), end = ss(.84, .94, sp);
    const mob = innerWidth < 821, asp = c.width / c.height;
    const yaw = -2.15 + sp * 1.0 + (still ? 0 : Math.sin(t * .25) * .04), el = .42 - .1 * ex, D = (mob ? 6.9 / Math.min(1, asp * 1.35) : 5.7 / Math.min(1, asp * .72)) * (1 + (mob ? .24 : .16) * ex);
    const C = [1.1, .6, .6 + .12 * ex], E = [C[0] + D * Math.cos(yaw) * Math.cos(el), C[1] + D * Math.sin(yaw) * Math.cos(el), C[2] + D * Math.sin(el)];
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(u.V, false, view(E, C, .52, asp, mob || still ? 0 : .3 + .05 * ex, mob && !still ? .27 : 0));
    gl.uniform3f(u.E, ...E); gl.uniform1f(u.S, SC);
    for (const [n, s, k, cx, cy, cz] of G.parts) {
      let o = [0, 0, 0], h = 0;
      if (n === 'deck') { o = [-.42 * ex, 0, .52 * ex + .1 * ex2]; h = hd; }
      if (n === 'ribs') { const q = cy < .6 ? -1 : 1; o = [0, q * (.1 * ex + .42 * ex2), 0]; }
      if (n === 'studs') { const a = norm([-cx, 0, 1.8 - cz]); o = a.map(x => x * .17 * ex2); h = hs; }
      if (n === 'coping') o = [-.42 * ex, 0, .52 * ex + .1 * ex2]; // stays seated where curve and platform meet
      gl.uniform3f(u.O, ...o); gl.uniform3f(u.A, ...mix(wood[n], lime, h * .92)); gl.uniform1f(u.H, h); gl.uniform1f(u.Q, n === 'coping' ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, s, k);
    }
    if (end > .01 && !still) { // a ball rolls the transition like a skater
      const th = .62 + .5 * Math.sin(t * 1.9), R = 1.8 - .085 - .022;
      gl.uniform3f(u.O, R * Math.sin(th), .6, 1.8 - R * Math.cos(th) + (1 - end) * 1.2);
      gl.uniform3f(u.A, ...lime); gl.uniform1f(u.H, 1); gl.uniform1f(u.Q, .3); gl.drawArrays(gl.TRIANGLES, nv, ball.length / 3);
    }
  });
})();

/* ---------- 2,559 pixels ---------- */
(() => {
  const pin = $('[data-pin=dots]'), c = $('.dots'), x = c.getContext('2d'), steps = $$('.step', pin), N = 2559;
  const ord = [...Array(N).keys()].sort((a, b) => hash(a + .5) - hash(b + .5)), kind = new Uint8Array(N), rnd = Float32Array.from({ length: N }, (_, i) => hash(i * 1.7 + 3));
  ord.slice(0, 748).forEach(i => kind[i] = 1); ord.slice(0, 16).forEach(i => kind[i] = 2);
  const idx = [0, 1, 2].map(k => [...kind.keys()].filter(i => kind[i] === k));
  let sp = -1, last = -1;
  add(c, () => {
    const rs = fit(c), target = still ? 1 : pinP(pin);
    if (!still) setStep(steps, target < .3 ? 0 : target < .64 ? 1 : 2);
    if (sp < 0) sp = target; sp = follow(sp, target, 9); if (Math.abs(sp - last) < 1e-4 && !rs) return; last = sp;
    const W = c.width, H = c.height; let cols = Math.ceil(Math.sqrt(N * W / H)); while (Math.floor(H / (W / cols)) * cols < N) cols++;
    const s = W / cols, acc = ss(.26, .46, sp), rep = ss(.58, .76, sp);
    x.clearRect(0, 0, W, H);
    const put = (i, z) => { const q = s * z; x.rect(clamp((i % cols + .5) * s - q / 2, 0, W - q), clamp((Math.floor(i / cols) + .5) * s - q / 2, 0, H - q), q, q); };
    const wave = (i, a) => clamp(a * 1.8 - rnd[i] * .8);
    x.fillStyle = '#c9cec2'; x.beginPath(); idx[0].forEach(i => put(i, .74 - .42 * wave(i, acc))); x.fill();
    x.beginPath(); for (const k of [1, 2]) idx[k].forEach(i => { if (wave(i, acc) <= 0) put(i, .74); }); x.fill();
    x.fillStyle = `rgb(${130 + 64 * rep | 0},${216 + 18 * rep | 0},${22 + 130 * rep | 0})`; x.beginPath(); for (const k of [1, 2]) idx[k].forEach(i => { const v = wave(i, acc); if (v > 0) put(i, .74 + .16 * v - .2 * rep); }); x.fill();
    if (rep > 0) { x.fillStyle = '#121410'; x.beginPath(); idx[2].forEach(i => put(i, 2.3 * wave(i, rep))); x.fill(); }
  });
})();

/* ---------- tools drop onto the desk, then lift off with scroll ---------- */
if (!still) {
  const pin = $('[data-pin=tools]'), stage = $('.stage', pin), li = $$('li', pin), h = $('h2', pin), n = li.length;
  const T = li.map(el => ({ el, img: $('img', el), tag: $('span', el) })), FALL = .52, GAP = .15, LIFE = 1.15;
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.className = 'dust'; c.setAttribute('aria-hidden', 'true'); stage.prepend(c);
  // height above the desk: free fall, then two small bounces
  const height = u => {
    if (u < FALL) return 1 - (u / FALL) ** 2;
    u = (u - FALL) / .3; if (u < 1) return .4 * u * (1 - u);
    u = (u - 1) * .3 / .18; return u < 1 ? .09 * u * (1 - u) : 0;
  };
  let t0 = 0, sp = 0, dirty = false;
  add(pin, t => {
    const top = pin.getBoundingClientRect().top, goal = pinP(pin);
    if (!t0 && top < innerHeight * .42) { t0 = goal > .3 ? t - 9 : t; sp = goal; }
    if (t0 && top > innerHeight * .98) t0 = 0; // left by the top: it plays again next time
    sp = follow(sp, goal, 10);
    const e = t0 ? t - t0 : -1, out = ss(.42, .98, sp), phone = innerWidth < 821;
    const ul = li[0].parentNode, at = T.map(({ el, img }) => [ul.offsetLeft + el.offsetLeft + el.offsetWidth / 2, ul.offsetTop + el.offsetTop + img.offsetHeight / 2]);
    h.style.opacity = (1 - ss(.55, .85, sp)).toFixed(3);
    T.forEach(({ el, img, tag }, i) => {
      const u = e - i * GAP, hit = u - FALL, dir = i % 2 ? 1 : -1, z = u < 0 ? 1 : height(u);
      let hop = 0;
      if (hit > 0) for (let j = i + 1; j < n; j++) { // a landing shakes the tiles already there
        const q = e - j * GAP - FALL; if (q > 0 && q < .24) hop += 7 * Math.exp(-Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1]) / 190) * Math.sin(q / .24 * Math.PI);
      }
      const sq = hit > 0 ? .1 * Math.exp(-hit * 9) * Math.cos(hit * 26) : 0;
      const o = ss(hash(i + 5) * .3, .7 + hash(i + 5) * .3, out), side = at[i][0] / stage.clientWidth - .5;
      const px = side * innerWidth * .7 * o, py = -z * innerHeight * .34 - hop - o * innerHeight * (.75 + .3 * hash(i + 9)), k = 1 + z * (phone ? 1.1 : 1.5) + o * .7;
      img.style.transform = `perspective(900px) translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) rotateX(${(z * 38 - o * 30).toFixed(1)}deg) rotateZ(${(dir * (z * 34 + o * 70)).toFixed(1)}deg) scale(${(k * (1 + sq)).toFixed(3)},${(k * (1 - sq)).toFixed(3)})`;
      img.style.opacity = (clamp(u / .14) * (1 - ss(.7, 1, o))).toFixed(3);
      const lift = Math.min(1, z + o * 1.6);
      el.style.setProperty('--sh', (clamp(u / FALL) * (1 - lift) ** 1.4 * (1 - ss(0, .3, o))).toFixed(3)); el.style.setProperty('--sw', (1 + lift * .7).toFixed(3));
      const l = ss(.02, .4, hit) * (1 - ss(0, .3, o)); tag.style.opacity = l.toFixed(3); tag.style.transform = `translateY(${((1 - l) * 8).toFixed(1)}px)`;
    });
    // each landing sends a ring of pixels across the desk
    const live = e > 0 && e < n * GAP + FALL + LIFE;
    if (!live && !dirty) return;
    fit(c, 1); x.clearRect(0, 0, c.width, c.height); dirty = live; if (!live) return;
    const C = phone ? 12 : 16, S = phone ? 170 : 300;
    for (let i = 0; i < n; i++) {
      const q = (e - i * GAP - FALL) / LIFE; if (q <= 0 || q >= 1) continue;
      const R = S * (1 - (1 - q) ** 3), W = 34 + 40 * q, [cx, cy] = at[i];
      for (let gy = Math.floor((cy - R - W) / C); gy * C < cy + R + W; gy++) for (let gx = Math.floor((cx - R - W) / C); gx * C < cx + R + W; gx++) {
        const d = Math.abs(Math.hypot((gx + .5) * C - cx, (gy + .5) * C - cy) - R) / W, r = hash(gx * 13 + gy * 57 + i * 7); if (d > 1 || r > .62) continue;
        x.fillStyle = `rgba(166,242,58,${((1 - d) * (1 - q) ** 1.3 * (.4 + r)).toFixed(3)})`; x.fillRect(gx * C + 1, gy * C + 1, C - 1, C - 1);
      }
    }
  });
}

/* ---------- charts ---------- */
const D = window.CHARTS;
const onSeen = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); onSeen.unobserve(e.target); } }), { threshold: .25 });
function chart(id, render) {
  const fig = $('#' + id), plot = $('.plot', fig), tip = document.createElement('div'); tip.className = 'tip'; let w0 = 0;
  const api = { tip(px, py, html) { tip.innerHTML = html; tip.style.opacity = 1; const w = tip.offsetWidth, W = plot.clientWidth; tip.style.transform = `translate(${clamp(px - w / 2, 0, W - w)}px,${py - tip.offsetHeight - 14}px)`; }, hide() { tip.style.opacity = 0; } };
  new ResizeObserver(() => { const w = plot.clientWidth; if (!w || w === w0) return; w0 = w; plot.innerHTML = ''; render(plot, w, api); plot.append(tip); }).observe(plot);
  plot.addEventListener('pointerleave', api.hide); onSeen.observe(plot);
}
const at = (e, plot) => { const r = plot.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

chart('pareto', (plot, W, api) => {
  const s = W < 600, H = s ? 400 : 500, L = 34, R = 12, T = 34, B = 48, X = v => L + (v - 96) / 34 * (W - L - R), Y = v => H - B - (v - 3.5) / 4.8 * (H - T - B);
  const rec = [109.4, 5.03], con = [119.6, 4.93], pts = D.pareto.filter(d => d[0] < 130);
  let o = '';
  for (const y of [4, 5, 6, 7, 8]) o += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}"/><text x="0" y="${Y(y) + 5}">${y}</text>`;
  for (const x of [100, 110, 120, 130]) o += `<text x="${X(x)}" y="${H - 20}" text-anchor="${x === 130 ? 'end' : 'middle'}">${x} kg</text>`;
  o += `<text x="0" y="12">Reliability index β</text>`;
  o += `<line x1="${L}" x2="${W - R}" y1="${Y(3.8)}" y2="${Y(3.8)}" stroke="#a0a798" stroke-dasharray="3 5"/><text x="${W - R}" y="${Y(3.8) + 19}" text-anchor="end">Safety target 3.8</text>`;
  pts.forEach(d => o += `<circle class="draw" style="--d:${((d[0] - 96) / 34 * .9).toFixed(2)}s" cx="${X(d[0]).toFixed(1)}" cy="${Y(d[1]).toFixed(1)}" r="${s ? 3.5 : 4.5}" fill="#7d8675" fill-opacity=".75"/>`);
  o += `<g class="draw" style="--d:1s"><line x1="${X(con[0]) - 12}" x2="${X(rec[0]) + 16}" y1="${Y(con[1])}" y2="${Y(rec[1])}" stroke="#a6f23a" stroke-width="2"/><path d="M${X(rec[0]) + 23} ${Y(rec[1]) - 6}l-8 6 8 6" fill="none" stroke="#a6f23a" stroke-width="2"/>
  <rect x="${X(con[0]) - 8}" y="${Y(con[1]) - 8}" width="16" height="16" rx="3" fill="#f3f6ee"/><circle cx="${X(rec[0])}" cy="${Y(rec[1])}" r="10" fill="#a6f23a" stroke="#0b0d0a" stroke-width="3"/>
  <text class="k" x="${X(con[0]) + (s ? 8 : 18)}" y="${Y(con[1]) + (s ? 30 : 5)}" text-anchor="${s ? 'middle' : 'start'}">Conventional${s ? '' : ', 119.6 kg'}</text><text class="k" x="${X(rec[0]) + (s ? -4 : 12)}" y="${Y(rec[1]) + 30}" text-anchor="${s ? 'middle' : 'start'}">Recommended${s ? '' : ', 109.4 kg'}</text></g>
  <circle class="hit" r="9" fill="none" stroke="#f3f6ee" stroke-width="2" opacity="0"/>`;
  plot.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Reliability against mass for ${pts.length} candidate designs. The recommended ramp matches the conventional build's reliability while weighing 10 kg less.">${o}</svg>`;
  const ring = $('.hit', plot), all = [...pts.map(d => [d[0], d[1], d[2] + ' candidate']), [...rec, 'Recommended, yellow birch'], [...con, 'Conventional, yellow birch']];
  plot.onpointermove = e => { const [x, y] = at(e, plot); let b = null, m = 1600; for (const d of all) { const q = (X(d[0]) - x) ** 2 + (Y(d[1]) - y) ** 2; if (q <= m) { m = q; b = d; } }
    if (!b) { api.hide(); ring.setAttribute('opacity', 0); return; } ring.setAttribute('cx', X(b[0])); ring.setAttribute('cy', Y(b[1])); ring.setAttribute('opacity', 1); api.tip(X(b[0]), Y(b[1]), `<b>${b[2]}</b><br>${b[0].toFixed(1)} kg, β ${b[1].toFixed(1)}`); };
});

chart('backtest', (plot, W, api) => {
  const d = D.backtest, s = W < 600, H = s ? 320 : 400, L = 34, R = 16, T = 46, B = 36, n = 6, X = i => L + 16 + i * (W - L - R - 32) / (n - 1), Y = v => H - B - (v - 30) / 50 * (H - T - B);
  let o = `<g><rect x="0" y="4" width="22" height="12" rx="3" fill="#a6f23a" fill-opacity=".5"/><line x1="0" x2="22" y1="10" y2="10" stroke="#4a9600" stroke-width="2"/><text x="30" y="15">${s ? 'Forecast, 90% band' : 'Forecast, with 90% band'}</text><circle cx="${s ? 186 : 222}" cy="10" r="5" fill="#121410"/><text x="${s ? 198 : 234}" y="15">What happened</text></g>`;
  for (const y of [30, 40, 50, 60, 70, 80]) o += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(y)}" y2="${Y(y)}"/><text x="0" y="${Y(y) + 5}">${y}</text>`;
  d.weeks.forEach((w, i) => { if (!s || i % 2 === 0) o += `<text x="${X(i)}" y="${H - 8}" text-anchor="middle">${w}</text>`; });
  const ln = a => a.map((v, i) => `${X(i).toFixed(1)} ${Y(v).toFixed(1)}`);
  o += `<path class="draw" d="M${ln(d.hi).join('L')}L${ln(d.lo).reverse().join('L')}Z" fill="#a6f23a" fill-opacity=".42"/><path class="line" pathLength="1" d="M${ln(d.mid).join('L')}" fill="none" stroke="#4a9600" stroke-width="2.5" stroke-linejoin="round"/><line class="cur" y1="${T - 8}" y2="${H - B}" stroke="#121410" opacity="0"/>`;
  d.truth.forEach((v, i) => o += `<circle class="draw" style="--d:${.5 + i * .16}s" cx="${X(i)}" cy="${Y(v)}" r="7" fill="#121410" stroke="#f4f6f1" stroke-width="2"/>`);
  plot.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Weekly acceptances, forecast against observed. Five of six weeks fall inside the 90 percent band.">${o}</svg>`;
  const cur = $('.cur', plot);
  plot.onpointermove = e => { const i = clamp(Math.round((at(e, plot)[0] - X(0)) / (X(1) - X(0))), 0, n - 1); cur.setAttribute('x1', X(i)); cur.setAttribute('x2', X(i)); cur.setAttribute('opacity', .25); api.tip(X(i), Y(d.hi[i]), `<b>Week of ${d.weeks[i]}</b><br>Observed ${d.truth[i]}<br>Forecast ${d.mid[i]} (${d.lo[i]} to ${d.hi[i]})`); };
  plot.onpointerout = () => cur.setAttribute('opacity', 0);
});
$('#bt-table').innerHTML = '<tr><th>Week of</th><th>Observed</th><th>Forecast</th><th>90% band</th></tr>' + D.backtest.weeks.map((w, i) => `<tr><td>${w}</td><td>${D.backtest.truth[i]}</td><td>${D.backtest.mid[i]}</td><td>${D.backtest.lo[i]} to ${D.backtest.hi[i]}</td></tr>`).join('');

chart('seniority', (plot, W, api) => {
  // 50 blocks per row, 2 points each, so a full row is 100%
  const d = D.seniority, N = 50, g = W < 400 ? 2 : 3, q = (W - g * (N - 1)) / N, bh = Math.max(16, q * 1.5), RH = bh + 44, H = d.length * RH - 16; let o = '';
  d.forEach(([n, v], i) => { const y = i * RH, k = Math.round(v), full = k / 2; o += `<text x="0" y="${y + 14}" class="k">${n}</text><text class="k" x="${W}" y="${y + 14}" text-anchor="end">${k}%</text>`;
    for (let j = 0; j < N; j++) { const r = `x="${(j * (q + g)).toFixed(2)}" y="${y + 24}" width="${q.toFixed(2)}" height="${bh.toFixed(1)}" rx="${Math.min(2.5, q / 3).toFixed(1)}"`; o += `<rect ${r} fill="#e3e7dd"/>`; if (j < full) o += `<rect class="draw" style="--d:${(i * .09 + j * .03).toFixed(3)}s" ${full - j < 1 ? r.replace(/width="[^"]*"/, `width="${(q * (full - j)).toFixed(2)}"`) : r} fill="${i ? '#7d8675' : '#4a9600'}"/>`; } });
  plot.innerHTML = `<svg height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Acceptance rate by seniority: ${d.map(r => r[0] + ' ' + Math.round(r[1]) + '%').join(', ')}.">${o}</svg>`;
  plot.onpointermove = e => { const i = clamp(Math.floor(at(e, plot)[1] / RH), 0, d.length - 1), r = d[i]; api.tip(r[1] / 100 * W, i * RH + 24, `<b>${r[0]}: ${r[1].toFixed(1)}%</b><br>95% interval ${r[2].toFixed(1)} to ${r[3].toFixed(1)}%<br>${r[4]} people`); };
});

/* ---------- top bar ---------- */
const bar = $('.bar'), dark = $('.dark');
const onScroll = () => { bar.classList.toggle('solid', scrollY > 40); const r = dark.getBoundingClientRect(); bar.classList.toggle('night', r.top < 40 && r.bottom > 40); };
addEventListener('scroll', onScroll, { passive: true }); onScroll();

if (still) { const once = () => { items.forEach(i => i.draw(0)); }; once(); addEventListener('resize', once); addEventListener('load', once); }
else requestAnimationFrame(loop);
})();
