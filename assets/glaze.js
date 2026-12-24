/**
 * The hero jar. Whipped butter turns to liquid gold where you touch it, and pours down the jar as you scroll.
 * Two matching renders are blended on the GPU. Two helper pictures say when each spot turns and where
 * the gold is (flow), and which way the surface faces, for the moving highlights (face).
 * Without WebGL, or with "reduce motion" on, it is a plain picture that turns gold when tapped.
 */
(function () {
    'use strict';
    const P = 'assets/pack/hero-';
    const VERT = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
    const FRAG = `precision highp float;varying vec2 v;uniform sampler2D A,B,D,N_,T;uniform float p,t;uniform vec2 l;
float h(vec2 q){q=fract(q*vec2(123.34,456.21));q+=dot(q,q+45.32);return fract(q.x*q.y);}
float n(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1.,0.)),f.x),mix(h(i+vec2(0.,1.)),h(i+1.),f.x),f.y);}
void main(){
  float x=clamp(v.x,.004,.996)*.5;
  float tm=texture2D(D,vec2(x,v.y)).g, gm=smoothstep(.2,.8,texture2D(D,vec2(x+.5,v.y)).g);
  vec3 N=normalize(texture2D(N_,v).rgb*2.-1.);
  float swirl=1.-smoothstep(.46,.56,tm);
  float touch=texture2D(T,v).r*mix(.35*smoothstep(.45,.7,p),1.,swirl);
  float wob=(n(v*vec2(9.,11.)+t*.10)-.5)+(n(v*vec2(23.,27.)-t*.06)-.5)*.45;
  float f=max(p*1.10-tm+wob*.13*swirl*(1.-smoothstep(.85,1.,p)), touch*1.15-.40+(wob*.50+(N.y-.45)*.12)*smoothstep(.18,.85,touch));
  float w=mix(.06,.010,gm), on=smoothstep(-w,w,f);
  vec4 a=texture2D(A,v);
  vec2 o=N.xy*.0075*vec2(sin(t*.9+tm*11.),cos(t*.7+tm*8.))*gm;
  vec4 b=texture2D(B,v+o);
  float s=max(dot(N,normalize(vec3(l,.9))),0.);
  vec3 gold=b.rgb+gm*b.a*(pow(s,46.)*vec3(1.,.95,.72)*.62);
  float lip=gm*on*(1.-smoothstep(.004,.030,f))*smoothstep(-.004,.008,f)*(1.-smoothstep(.97,1.,p));
  gold=mix(gold,vec3(1.,.94,.70)*b.a,lip*.55);
  vec3 cream=a.rgb*(1.-gm*.22*(1.-smoothstep(0.,.07,-f))*step(f,0.))+gm*swirl*a.a*pow(s,60.)*.16;
  gl_FragColor=vec4(mix(cream,gold,on),mix(a.a,b.a,on));
}`;
    window.HerbanGlaze = function (box, opts = {}) {
        const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        const load = f => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = P + f + '.webp'; });
        const at = e => { const r = box.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
        const told = () => { if (opts.onTouch) opts.onTouch(); };

        function plain() {                                  // no WebGL or reduced motion: tap to swap
            load('gold').then(img => {
                img.alt = ''; img.className = 'plain-gold'; box.append(img);
                box.addEventListener('click', e => { const [x, y] = at(e); img.style.setProperty('--x', x * 100 + '%'); img.style.setProperty('--y', y * 100 + '%'); img.classList.toggle('on'); told(); });
            }).catch(() => {});
        }
        const cv = document.createElement('canvas');
        const gl = !calm && cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' });
        if (!gl) return plain();

        const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn('Glaze shader:', gl.getProgramInfoLog(pr)); return plain(); }
        gl.useProgram(pr);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        const U = k => gl.getUniformLocation(pr, k), up = U('p'), ut = U('t'), ul = U('l');
        const tex = (unit, name) => { const x = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, x); for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE); for (const k of ['MIN', 'MAG']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_${k}_FILTER`], gl.LINEAR); gl.uniform1i(U(name), unit); };
        const put = (unit, src, pre) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); };

        // Touches are kept as a list of growing, fading dabs, drawn into a tiny height map each frame.
        const TW = 48, TH = 55, map = new Uint8Array(TW * TH);
        const putMap = () => { gl.activeTexture(gl.TEXTURE3); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, TW, TH, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, map); };
        let dabs = [], light = [0, 0], aim = null, p = 0, floor = 0, touched = false, on = true, raf = 0, last = 0, start = 0;
        const drop = (x, y, r) => { dabs.push({ x, y, r, at: performance.now() }); if (dabs.length > 90) dabs.shift(); };

        const pour = () => {                                // 0 at the top of the page, 1 once the jar has risen to the upper third
            const r = box.getBoundingClientRect(), mid = r.top + scrollY + r.height * .5;
            return Math.max(0, Math.min(1, scrollY / Math.max(420, mid - innerHeight * .28)));
        };
        function size() {
            const w = Math.min(1140, Math.round(box.clientWidth * Math.min(devicePixelRatio || 1, 2.5)));
            if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * 1302 / 1140); gl.viewport(0, 0, cv.width, cv.height); }
        }
        function frame(now) {
            raf = on ? requestAnimationFrame(frame) : 0;
            const goal = Math.max(floor, pour()), busy = dabs.length || Math.abs(goal - p) > .001;
            if (!busy && now - last < 32) return;           // idle shimmer runs at half speed to save battery
            const dt = Math.min(60, now - last || 16); last = now;
            p += (goal - p) * (1 - Math.exp(-dt / 130));
            if (dabs.length) {
                map.fill(0);
                dabs = dabs.filter(d => now - d.at < 3800);
                for (const d of dabs) {
                    const a = (now - d.at) / 3800, R = d.r * (.3 + .7 * (1 - Math.pow(1 - Math.min(1, a * 3), 3))) * TW, k = 255 * (a < .5 ? 1 : 1 - (a - .5) / .5);
                    const X = d.x * TW, Y = d.y * TH, x1 = Math.min(TW - 1, X + R), y1 = Math.min(TH - 1, Y + R);
                    for (let y = Math.max(0, Math.ceil(Y - R)); y <= y1; y++) for (let x = Math.max(0, Math.ceil(X - R)); x <= x1; x++) { const v = (1 - Math.hypot(x - X, y - Y) / R) * k, i = y * TW + x; if (v > map[i]) map[i] = v; }
                }
                putMap();
            }
            const s = (now - start) / 1000, want = aim || [Math.sin(s * .55) * .75, .35 + Math.cos(s * .43) * .45];
            light[0] += (want[0] - light[0]) * .06; light[1] += (want[1] - light[1]) * .06;
            gl.uniform1f(up, p); gl.uniform1f(ut, s); gl.uniform2f(ul, light[0], light[1]);
            gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            if (opts.onPour) opts.onPour(p);
        }
        Promise.all(['cream', 'gold', 'flow', 'face'].map(load)).then(([a, b, d, f]) => {
            ['A', 'B', 'D', 'T', 'N_'].forEach((k, i) => tex(i, k));
            put(0, a, true); put(1, b, true); put(2, d, false); put(4, f, false); putMap();
            size(); cv.className = 'live'; cv.setAttribute('aria-hidden', 'true'); box.append(cv);
            new ResizeObserver(size).observe(box);
            start = last = performance.now();
            const run = v => { on = v; if (v && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
            new IntersectionObserver(e => run(e[0].isIntersecting && !document.hidden)).observe(box);
            document.addEventListener('visibilitychange', () => run(!document.hidden && box.getBoundingClientRect().bottom > 0));
            cv.addEventListener('webglcontextlost', () => { on = false; cv.remove(); });
            box.classList.add('ready');

            // Opening move: the tip turns, then an unseen finger draws one stroke so people know they can.
            setTimeout(() => { floor = .10; }, 500);
            const stroke = Array.from({ length: 15 }, (_, i) => { const k = i / 14; return [.22 + .55 * k, .37 - .05 * Math.sin(k * Math.PI) + .03 * k, 0.17 + .04 * Math.sin(k * 6)]; });
            stroke.forEach((s, i) => setTimeout(() => { if (!touched && scrollY < 200) drop(...s); }, 1500 + i * 62));

            let px = -1, py = -1;
            const move = (e, big) => {
                const [x, y] = at(e); aim = [(x - .5) * 2.2, (.42 - y) * 2.2];
                if (y > .52 && !big) return;
                if (big || Math.hypot(x - px, y - py) > .022) { drop(x, y, big ? .34 : .19); px = x; py = y; }
                if (!touched) { touched = true; setTimeout(told, 500); }
            };
            box.addEventListener('pointerdown', e => move(e, true));
            box.addEventListener('pointermove', e => move(e, false));
            box.addEventListener('pointerleave', () => { aim = null; });
        }).catch(() => { /* the plain picture underneath stays */ });
    };
})();
