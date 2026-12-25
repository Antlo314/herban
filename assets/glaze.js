/**
 * Body butter that turns to liquid gold where you touch it, and pours across as you scroll.
 * Two matching renders are blended on the GPU. A small helper picture (sea-map) says how high each spot is, so gold
 * runs through the valleys first and climbs the ridges last, and which way it leans, for the moving highlights.
 * Without WebGL, or with "reduce motion" on, it is a plain picture that turns gold when tapped.
 */
(function () {
    'use strict';
    const P = 'assets/3d/sea-', RATIO = 1920 / 1080;
    const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
    const FRAG = `precision highp float;varying vec2 v;uniform sampler2D A,B,M,T;uniform float p,t;uniform vec2 l,k;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
void main(){
  vec2 u=(v-.5)*k+.5;
  vec3 m=texture2D(M,u).rgb;vec2 N=m.xy*2.-1.;float z=m.z;
  float touch=texture2D(T,v).r;
  float wob=(n(u*vec2(11.,7.)+t*.07)-.5)+(n(u*vec2(29.,18.)-t*.05)-.5)*.4;
  float turn=.10+.60*(v.x*.42+v.y*.58)+.30*z;
  float f=max(p*1.16-turn+wob*.10*(1.-smoothstep(.9,1.,p)),touch*1.22-(.20+.46*z)+wob*.20*smoothstep(.1,.6,touch));
  float on=smoothstep(-.010,.010,f);
  vec3 a=texture2D(A,u).rgb;
  vec3 b=texture2D(B,u+N*.011*vec2(sin(t*.8+z*9.),cos(t*.6+z*7.))).rgb;
  float s=max(dot(normalize(vec3(N,.85)),normalize(vec3(l,.9))),0.);
  b+=pow(s,54.)*vec3(1.,.94,.70)*.42;
  a+=pow(s,70.)*.10;
  a*=1.-.24*(1.-smoothstep(0.,.10,-f))*step(f,0.);
  float lip=(1.-smoothstep(.006,.045,f))*(1.-smoothstep(.96,1.,p));
  b=mix(b,vec3(1.,.95,.74),lip*.62);
  gl_FragColor=vec4(mix(a,b,on),1.);
}`;
    window.HerbanGlaze = function (box, opts = {}) {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const load = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = P + f + '.webp'; });
        const at = e => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
        const told = () => { if (opts.onTouch) opts.onTouch(); };

        function plain() {                                  // no WebGL or reduced motion: tap to swap
            Promise.all([load('cream'), load('gold')]).then(([a, b]) => {
                [a, b].forEach(i => { i.alt = ''; }); b.className = 'plain-gold'; box.prepend(a, b);
                box.addEventListener('click', e => { const [x, y] = at(e); b.style.setProperty('--x', x * 100 + '%'); b.style.setProperty('--y', y * 100 + '%'); b.classList.toggle('on'); told(); });
            }).catch(() => {});
        }
        const cv = document.createElement('canvas');
        const gl = !calm && cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
        if (!gl) return plain();

        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Glaze shader:', gl.getProgramInfoLog(pr)); return plain(); }
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const U = k => gl.getUniformLocation(pr, k), up = U('p'), ut = U('t'), ul = U('l'), uk = U('k');
        const tex = (unit, name) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE); for (const k of ['MIN', 'MAG']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}_FILTER`], gl.LINEAR); gl.uniform1i(U(name), unit); };
        const put = (unit, src) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };

        // Touches are kept as a list of growing, fading dabs, drawn into a tiny map each frame.
        const LIFE = 5200; let TW = 48, TH = 64, map = new Uint8Array(TW * TH);
        const putMap = () => { gl.activeTexture(gl.TEXTURE3); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, TW, TH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, map); };
        let dabs = [], light = [0, 0], aim = null, p = 0, floor = 0, touched = false, on = false, raf = 0, last = 0, start = 0, short = 1;
        const drop = (x, y, r) => { dabs.push({ x, y, r, at: performance.now() }); if (dabs.length > 110) dabs.shift(); };

        const pour = () => {                                // 0 while it comes in at the bottom of the screen, 1 as it leaves at the top
            const r = box.getBoundingClientRect(), a = innerHeight * .36, b = -r.height * .66;
            return Math.max(0, Math.min(1, (a - r.top) / (a - b)));
        };
        function size() {
            const w0 = box.clientWidth, h0 = box.clientHeight; if (!w0 || !h0) return;
            const d = Math.min(devicePixelRatio || 1, 2, 1500 / w0), w = Math.round(w0 * d), h = Math.round(h0 * d);
            if (cv.width !== w || cv.height !== h) {
                cv.width = w; cv.height = h; gl.viewport(0, 0, w, h);
                const r = w / h; gl.uniform2f(uk, Math.min(1, r / RATIO), Math.min(1, RATIO / r)); // fill the box, like object-fit: cover
                short = Math.min(1, r); TW = 56; TH = Math.max(16, Math.min(120, Math.round(56 / r))); map = new Uint8Array(TW * TH); putMap();
            }
        }
        function frame(now) {
            raf = on ? requestAnimationFrame(frame) : 0;
            const goal = Math.max(floor, pour()), busy = dabs.length || Math.abs(goal - p) > .001;
            if (!busy && now - last < 32) return;           // idle shimmer runs at half speed to save battery
            const dt = Math.min(60, now - last || 16); last = now;
            p += (goal - p) * (1 - Math.exp(-dt / 150));
            if (dabs.length) {
                map.fill(0);
                dabs = dabs.filter(d => now - d.at < LIFE);
                for (const d of dabs) {
                    const a = (now - d.at) / LIFE, R = d.r * (.3 + .7 * (1 - Math.pow(1 - Math.min(1, a * 3.4), 3))) * TW, k = 255 * (a < .6 ? 1 : 1 - (a - .6) / .4);
                    const X = d.x * TW, Y = d.y * TH, x1 = Math.min(TW - 1, X + R), y1 = Math.min(TH - 1, Y + R);
                    for (let y = Math.max(0, Math.ceil(Y - R)); y <= y1; y++) for (let x = Math.max(0, Math.ceil(X - R)); x <= x1; x++) { const v = (1 - Math.hypot(x - X, y - Y) / R) * k, i = y * TW + x; if (v > map[i]) map[i] = v; }
                }
                putMap();
            }
            const s = (now - start) / 1000, want = aim || [Math.sin(s * .5) * .8, .3 + Math.cos(s * .37) * .5];
            light[0] += (want[0] - light[0]) * .06; light[1] += (want[1] - light[1]) * .06;
            gl.uniform1f(up, p); gl.uniform1f(ut, s % 600); gl.uniform2f(ul, light[0], light[1]);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
        function go() {
            Promise.all(['cream', 'gold', 'map'].map(load)).then(([a, b, m]) => {
                ['A', 'B', 'M', 'T'].forEach((k, i) => tex(i, k));
                gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
                put(0, a); put(1, b); put(2, m); size();
                cv.setAttribute('aria-hidden', 'true'); box.prepend(cv);
                new ResizeObserver(size).observe(box);
                start = last = performance.now(); p = pour();
                const run = v => { on = v; if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
                const inView = () => { const r = box.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
                new IntersectionObserver(e => run(e[e.length - 1].isIntersecting && !document.hidden)).observe(box);
                document.addEventListener('visibilitychange', () => run(!document.hidden && inView()));
                cv.addEventListener('webglcontextlost', () => { on = false; cv.remove(); });
                box.classList.add('ready');

                // The first time it is on screen, an unseen finger draws one stroke so people know they can.
                new IntersectionObserver((e, o) => {
                    if (!e[0].isIntersecting) return; o.disconnect(); floor = .06;
                    for (let i = 0; i < 17; i++) { const k = i / 16; setTimeout(() => { if (!touched) drop(.16 + .66 * k, .66 - .16 * Math.sin(k * 3) + .05 * k, .15 + .04 * Math.sin(k * 6)); }, 700 + i * 58); }
                }, { threshold: .55 }).observe(box);

                let px = -1, py = -1;
                const move = (e, big) => {
                    const [x, y] = at(e); aim = [(x - .5) * 2.2, (.5 - y) * 2.2];
                    if (big || Math.hypot(x - px, y - py) > .02) { drop(x, y, big ? .36 : .2); px = x; py = y; }
                    if (!touched) { touched = true; setTimeout(told, 350); }
                };
                box.addEventListener('pointerdown', e => move(e, true));
                box.addEventListener('pointermove', e => move(e, false));
                box.addEventListener('pointerleave', () => { aim = null; });
            }).catch(() => { /* the small picture underneath stays */ });
        }
        new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); go(); } }, { rootMargin: '900px 0px' }).observe(box);
    };
})();
