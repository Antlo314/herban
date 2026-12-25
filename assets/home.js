/** The landing page: hero, scent panels, quiz, skin tones, ingredients, shelf and story. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H;
    const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    /* ---------- hero ---------- */
    const hint = $('#hint');
    if (!((H.config || {}).siteImages || {}).hero && window.HerbanGlaze) HerbanGlaze($('#jar'), { onTouch: () => { hint.textContent = 'That’s alchemy.'; } });

    /* ---------- scent panels ---------- */
    const PLACES = [[/lenox/i, 'Buckhead'], [/peachtree/i, 'Peachtree St'], [/auburn/i, 'Auburn Ave'], [/lithonia|stankon/i, 'East DeKalb']];
    const NOTES = [[/lenox/i, 'Bold. Luxe. Unapologetic.'], [/peachtree/i, 'Fresh. Vibrant. Iconic.'], [/auburn/i, 'Warm. Rich. Timeless.'], [/lithonia|stankon/i, 'Loud. Smooth. Eastside.']];
    const find = (list, s) => (list.find(x => x[0].test(s)) || [])[1] || '';
    const note = (p, s) => (p.scentNotes && p.scentNotes[s] !== undefined ? p.scentNotes[s] : find(NOTES, s || H.title(p)));
    const sheets = {};                                      // spin pictures, loaded only when needed
    const sheet = k => sheets[k] || (sheets[k] = new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = `assets/pack/spin-${k}.webp`; }));

    function panel(p, s) {
        const photo = H.photo(p, s), pack = H.packFor(p), kind = /\/(jar|oil)\.webp$/.exec(pack), name = s || H.title(p), ink = H.inks(p, s);
        return `<article class="panel" data-pid="${p.id}" data-name="${esc(name)}" style="${ink.css}">${photo ? '' : H.art(ink.art)}<h3>${esc(name)}</h3>
            <div class="spot" data-view="${p.id}" data-scent="${esc(s)}">${photo ? `<span class="pic pic-photo"><img src="${esc(photo)}" alt="${esc(name)}" loading="lazy"></span>`
            : `<span class="spin pic-pack pic" style="background:none"${kind ? ` data-spin="${kind[1]}"` : ''}><img src="${pack}" srcset="${pack.replace('.webp', '-s.webp')} 420w, ${pack} 900w" sizes="(min-width: 1000px) 340px, 70vw" alt="${esc(name)}" loading="lazy" width="900" height="1080">${kind ? '<i></i>' : ''}</span>`}</div>
            <p class="note">${esc(note(p, s))}</p>
            <div class="buy"><p><b>${money(p.price)}</b><small>${esc(p.size)}</small></p>${p.soldOut ? '<button class="btn" disabled>Sold out</button>' : `<button class="btn" data-add="${p.id}" data-scent="${esc(s)}" aria-label="Add ${esc(name)} to bag">Add to bag</button>`}</div></article>`;
    }
    const pairs = list => list.flatMap(p => (p.scents && p.scents.length ? p.scents : ['']).map(s => [p, s]));

    /** Peachtree, Auburn, out to Lithonia: one road runs behind every jar, and gold runs down it as you go. */
    function road(track) {
        const old = $('.road', track); if (old) old.remove();
        const ps = $$('.panel', track), h = track.clientHeight, places = ps.map(p => find(PLACES, p.dataset.name));
        if (!places.some(Boolean) || !h) return;
        const x = ps.map(p => p.offsetLeft), w = ps[0].offsetWidth, W = x[x.length - 1] + w, spot = $('.spot', ps[0]), Y = spot.offsetTop + spot.offsetHeight - Math.min(spot.offsetWidth * .86, 380) * 1.2 * .775;
        const swing = Math.min(34, w * .095);
        // gentle bends: the road passes behind each swirl and crosses each border on a slope
        let d = `M-30 ${Y + swing * .6}`; const pt = [[-30, Y + swing * .6]];
        ps.forEach((_, i) => { pt.push([x[i] + w * .5, Y + (i % 2 ? swing : -swing) * .62], [x[i] + w, Y + (i % 2 ? -swing : swing) * .5]); });
        for (let i = 1; i < pt.length; i++) { const [a, b] = pt[i - 1], [c, e] = pt[i], m = (a + c) / 2; d += `C${m} ${b} ${m} ${e} ${c} ${e}`; }
        track.insertAdjacentHTML('afterbegin', `<svg class="road" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" aria-hidden="true"><defs><clipPath id="${track.id}-c"><rect x="-40" y="0" width="0" height="${h}"/></clipPath><mask id="${track.id}-m"><rect width="${W + 60}" height="${h}" x="-30" fill="#fff"/></mask></defs>
            <path class="tar" d="${d}"/><g mask="url(#${track.id}-m)"><path class="dash" id="${track.id}-p" d="${d}" clip-path="url(#${track.id}-c)"/></g>${places.map((t, i) => t ? `<text data-i="${i}"><textPath href="#${track.id}-p">${esc(t)}</textPath></text>` : '').join('')}</svg>`);
        const svg = $('.road', track), path = $('.dash', svg), L = path.getTotalLength(), mask = $('mask', svg);
        const at = X => { let a = 0, b = L; for (let k = 0; k < 18; k++) { const m = (a + b) / 2; path.getPointAtLength(m).x < X ? a = m : b = m; } return a; };
        $$('text', svg).forEach(t => {
            const i = +t.dataset.i, s = at(x[i] + (w > 340 ? 22 : 9)), len = t.getComputedTextLength();
            $('textPath', t).setAttribute('startOffset', s);
            // no dashes under the lettering
            const a = path.getPointAtLength(s - 12).x, b = path.getPointAtLength(s + len + 12).x;
            mask.insertAdjacentHTML('beforeend', `<rect x="${a}" y="0" width="${b - a}" height="${h}" fill="#000"/>`);
        });
        track.go = f => $('clipPath rect', svg).setAttribute('width', Math.round(clamp(f, 0, 1) * (W + 60)));
        if (track.scrollWidth <= track.clientWidth + 4 && track.done) track.go(1);
        track.spin && track.spin();
    }
    function turn(spin, f) {                                // f: -1 left … 0 front … 1 right
        const n = clamp(Math.round(7 + f * 7), 0, 14), i = $('i', spin);
        if (!i || !spin.ok) return;
        spin.classList.toggle('turning', n !== 7);
        i.style.backgroundPosition = `${(n % 5) * 25}% ${Math.floor(n / 5) * 50}%`;
    }
    function wire(track) {
        const spins = () => $$('.spin[data-spin]', track);
        const load = () => spins().forEach(s => sheet(s.dataset.spin).then(ok => { if (ok && !calm) { $('i', s).style.setProperty('--sheet', `url(${new URL(`assets/pack/spin-${s.dataset.spin}.webp`, document.baseURI)})`); s.ok = true; } }));
        track.load = load;
        if (!track.wired) {
            track.wired = true;
            const still = () => track.scrollWidth <= track.clientWidth + 4;
            let tick = 0;
            track.spin = () => {
                tick = 0;
                if (still()) return;
                const r = track.getBoundingClientRect(), mid = r.left + r.width / 2;
                spins().forEach(s => { const b = s.closest('.panel').getBoundingClientRect(); if (b.right > -40 && b.left < innerWidth + 40) turn(s, clamp((b.left + b.width / 2 - mid) / r.width * 1.25, -1, 1)); });
                if (track.go) track.go((track.scrollLeft + r.width * .8) / track.scrollWidth);
            };
            track.addEventListener('scroll', () => { tick = tick || requestAnimationFrame(track.spin); }, { passive: true });
            new IntersectionObserver((e, o) => { if (!e[0].isIntersecting) return; track.load(); track.near = true; if (e[0].intersectionRatio > .3 && !track.done) { track.done = true; pour(); } }, { rootMargin: '300px 0px', threshold: [0, .35, .6] }).observe(track);
            const pour = () => { if (!still()) return track.spin(); const t0 = performance.now(); (function step(t) { const k = calm ? 1 : clamp((t - t0) / 1900, 0, 1); if (track.go) track.go(1 - Math.pow(1 - k, 2.2)); if (k < 1) requestAnimationFrame(step); })(t0); };
            // with a cursor, the jar turns to follow it
            track.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const p = e.target.closest('.panel'), s = p && $('.spin[data-spin]', p); if (s) { const b = p.getBoundingClientRect(); turn(s, -((e.clientX - b.left) / b.width - .5) * 1.9); if (track.last && track.last !== s) turn(track.last, 0); track.last = s; } });
            track.addEventListener('pointerleave', () => { if (track.last) turn(track.last, 0); });
            let w = 0; new ResizeObserver(() => { if (track.clientWidth !== w) { w = track.clientWidth; road(track); } }).observe(track);
        } else if (track.near) load();
        road(track); if (track.done && track.spin) track.spin();
    }
    const track = $('#track');
    let kind = 'glaze', shown = '';
    function scents() {
        const list = pairs(H.products(kind));
        const html = list.map(([p, s]) => panel(p, s)).join('');
        $$('.tabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.kind === kind); b.hidden = !H.products(b.dataset.kind).length; });
        if (!html || html === shown) return;
        shown = html; track.innerHTML = html; track.classList.toggle('many', list.length > 5); track.scrollLeft = 0;
        wire(track);
    }
    $('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.dataset.kind === kind) return; kind = b.dataset.kind; scents(); });
    $('.track-nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) track.scrollBy({ left: b.dataset.go * track.clientWidth * .66, behavior: calm ? 'auto' : 'smooth' }); });

    /* ---------- quiz: tap a picture ---------- */
    const MOODS = { sweet: /mango|peach|coconut|vanilla|orchid|tonka/i, warm: /amber|auburn|sandalwood|tonka|mahog|vanilla/i, soft: /rose|lenox|orchid|lavender|lotus|ylang|tea/i, bold: /lithonia|stankon|oud|saffron|citrus|grapefruit|amber/i };
    const STEPS = [
        ['What needs love?', [['Dry skin', 'dry', '#fff', 'drop'], ['Rough spots', 'rough', '#FFC63F', 'cactus'], ['My glow', 'glow', '#FF9C62', 'sun'], ['Sensitive skin', 'gentle', '#FC7ABA', 'butterfly']]],
        ['Butter or oil?', [['Butter', 'glaze', '#FC7ABA', 'jar', 'jar'], ['Oil', 'oil', '#FFC63F', 'oil', 'oil'], ['Both', 'both', '#CFE02E', 'oil', 'jar']]],
        ['Pick a mood', [['Sweet', 'sweet', '#FF9C62', 'peach'], ['Warm', 'warm', '#FFC63F', 'flame'], ['Soft', 'soft', '#FC7ABA', 'rose'], ['Bold', 'bold', '#CFE02E', 'anise']]]
    ];
    const TIPS = { dry: 'Best on damp skin.', rough: 'Extra on elbows, knees and heels.', glow: 'Two thin layers.', gentle: 'Try a little on your arm first.' };
    const box = $('#quiz-box'); let ans = [];
    /** Her real jar and bottle, cut the same way as the drawings. "Both" is the top of one on the bottom of the other. */
    const packs = (a, b, words) => `<span class="cut packs"><i class="half" style="background-image:url(assets/pack/${a}-s.webp)"></i><span class="gap"><b>${words}</b></span><i class="half" style="background-image:url(assets/pack/${b}-s.webp)"></i></span>`;
    function ask() {
        const [q, opts] = STEPS[ans.length];
        box.innerHTML = `<div><div class="quiz-q"><h3>${q}</h3><p class="pips" role="img" aria-label="Question ${ans.length + 1} of ${STEPS.length}">${STEPS.map((_, i) => `<i${i < ans.length ? ' class="on"' : ''}></i>`).join('')}</p></div><div class="picks">${opts.map(([t, v, c, a, b], i) => `<button data-v="${v}" style="--c:${c};--i:${i}">${b ? packs(a, b, t) : H.cut(a, t)}</button>`).join('')}</div>${ans.length ? '<button class="lnk quiz-back" data-back>Go back</button>' : ''}</div>`;
        if (ans.length && !calm && !H.preview) { const cuts = $$('.cut', box); cuts.forEach(c => c.classList.add('met', 'shut')); setTimeout(() => cuts.forEach(c => c.classList.remove('shut')), 60); } else if (H.openCuts) H.openCuts(box);
    }
    function answer() {
        const [need, form, mood] = ans, kinds = form === 'both' ? ['glaze', 'oil'] : [form], re = MOODS[mood];
        const pick = k => { const all = pairs(H.products(k).filter(p => !p.soldOut)); return all.find(([p, s]) => re.test(s || H.title(p))) || all[0]; };
        const got = kinds.map(pick).filter(Boolean);
        if (!got.length) { box.innerHTML = '<div><h3>That one is sold out right now.</h3><a class="btn" href="shop.html">See what’s in stock</a></div>'; return; }
        const [p, s] = got[0], other = got[1];
        const match = re.test(s || H.title(p));
        box.innerHTML = `<div><div class="result" style="--c:${H.color(p, s)}">${H.picture(p, s)}<div class="result-b"><h3>${esc(s || H.title(p))}</h3><p>${match ? '' : 'The closest we have. '}${TIPS[need]}</p>
            <button class="btn" data-add="${p.id}" data-scent="${esc(s)}">Add to bag, ${money(p.price)}</button>${other ? `<p>Layer it with <b>${esc(other[1] || H.title(other[0]))}</b>.</p><button class="btn ghost" data-add="${other[0].id}" data-scent="${esc(other[1])}">Add the ${other[0].category === 'oil' ? 'oil' : 'butter'}, ${money(other[0].price)}</button>` : ''}</div></div><button class="lnk quiz-back" data-again>Start over</button></div>`;
        if (!calm) $('.result .pic img', box).animate([{ transform: 'translateY(60%) rotate(-7deg)' }, { transform: 'translateY(-3%) rotate(2deg)', offset: .7 }, { transform: 'none' }], { duration: 720, easing: 'cubic-bezier(.2,.7,.1,1)' });
    }
    box.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b || H.preview) return;
        if (b.dataset.v) { if (box.busy) return; box.busy = true; H.aim(b, e); b.classList.add('hit'); ans.push(b.dataset.v); setTimeout(() => { box.busy = false; ans.length < STEPS.length ? ask() : answer(); }, calm ? 0 : 420); }
        if ('back' in b.dataset) { ans.pop(); ask(); }
        if ('again' in b.dataset) { ans = []; ask(); }
    });
    ask();
    // step two shows the real jar and bottle: have them ready before the first tap
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); ['jar', 'oil'].forEach(k => { new Image().src = `assets/pack/${k}-s.webp`; }); } }, { rootMargin: '900px 0px' }).observe(box);

    /* ---------- skin tones: one is open, with the right jar standing in it ---------- */
    const S = window.HERBAN_SHADES, tonesBox = $('.tones');
    let tone = 1, tonesFor = '';
    function tones() {
        const list = H.config && H.config.shades && H.config.shades.length ? H.config.shades : S.shades;
        const pick = t => { const def = S.products.find(x => x.id === t.defaultProduct) || S.products[0]; return H.products().find(x => def.find(x) && !x.soldOut) || H.products('glaze')[0]; };
        tone = Math.min(tone, list.length - 1);
        const html = list.map((t, i) => {
            const p = pick(t), many = p && (p.scents || []).length > 1, s = p && (p.scents || [])[0] || '';
            return `<div class="tone${i === tone ? ' on' : ''}" style="--t:${esc(t.swatch)};--on:${H.ink(t.swatch)}"><button class="tone-b" data-i="${i}" aria-pressed="${i === tone}" aria-label="${esc(t.label)}"></button>
                <div class="tone-in"><div class="tone-say"><h3>${esc(t.label)}</h3><p>${esc(t.profile)}</p>${p ? many ? `<button class="btn" data-view="${p.id}">Pick a scent</button>` : `<button class="btn" data-add="${p.id}" data-scent="${esc(s)}">Add, ${money(p.price)}</button>` : ''}</div>${p ? `<div class="tone-pic" data-view="${p.id}">${H.picture(p, s, { alt: H.title(p), plain: true })}</div>` : ''}</div></div>`;
        }).join('');
        if (html === tonesFor) return;
        tonesFor = html; tonesBox.style.setProperty('--n', list.length); tonesBox.innerHTML = html;
    }
    tonesBox.addEventListener('click', e => { const b = e.target.closest('.tone-b'); if (!b || H.preview) return; tone = +b.dataset.i; tonesFor = ''; $$('.tone', tonesBox).forEach((x, i) => { x.classList.toggle('on', i === tone); $('.tone-b', x).setAttribute('aria-pressed', i === tone); }); });

    /* ---------- what's in the jar ---------- */
    const mix = $('#mix'), sum = $('.sum', mix);
    mix.addEventListener('gold', () => {
        const n = $$('button[aria-pressed=true]', mix).length;
        sum.className = 'cell sum' + (n ? ' part' + n : '');
        $('#mix-note').textContent = ['Touch all three', 'Two more', 'One more', 'That’s alchemy'][n];
    });

    /* ---------- shelf, limited drops, men ---------- */
    function shelf() {
        const on = k => (H.config.placements || {})[k] !== false, list = [...(on('rawIngredients') ? H.products('raw') : []), ...(on('carrierOils') ? H.products('carrier') : [])];
        $('.shelf').hidden = !list.length;
        $('.shelf-row').innerHTML = list.map(p => `<article class="item" data-pid="${p.id}" style="--c:${H.color(p)}"><div data-view="${p.id}">${H.picture(p)}</div><div class="item-b"><b>${esc(H.title(p))}</b><span>${money(p.price)}, ${esc(p.size)}</span>${p.soldOut ? '<button class="btn" disabled>Sold out</button>' : `<button class="btn" data-add="${p.id}" aria-label="Add ${esc(H.title(p))} to bag">Add</button>`}</div></article>`).join('');
        const atl = H.products('limited'), sec = $('#atlanta-collection'); sec.hidden = !atl.length || !on('limited');
        if (atl.length) { const t = $('#atl-track'), html = pairs(atl).map(([p, s]) => panel(p, p.displayName ? '' : s)).join(''); if (t.html !== html) { t.html = html; t.innerHTML = html; wire(t); } }
        const men = H.products('men')[0], m = $('#mens-collection'); m.hidden = !men || !on('mensCollection');
        if (men) m.innerHTML = `<div class="men-copy"><h2>For him</h2><p class="lead"><b>${money(men.price)}</b>, ${esc(men.size)}</p><a class="btn" href="shop.html#men">Shop for him</a></div>${H.picture(men, (men.scents || [])[0])}`;
    }

    /* ---------- everything that follows Kiara's settings ---------- */
    function draw() {
        if (!H.config) return;
        const place = H.config.placements || {};
        $$('[data-place]').forEach(el => { if (el.id !== 'mens-collection') el.hidden = place[el.dataset.place] === false; });
        scents(); tones(); shelf();
    }
    document.addEventListener('herban:config', draw);
    if (H.config) draw(); else tones();

    /* ---------- while you scroll ---------- */
    const band = $('.band-run'), first = band.firstElementChild;
    const move = () => {
        const b = band.getBoundingClientRect();
        if (b.bottom > -60 && b.top < innerHeight + 60) band.style.transform = `translateX(${-((scrollY * .62) % first.offsetWidth)}px)`;
    };
    if (!calm) {
        addEventListener('scroll', move, { passive: true }); addEventListener('resize', move); move();
        const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('go'); io.unobserve(e.target); e.target.addEventListener('animationend', () => e.target.classList.remove('glint', 'go'), { once: true }); } }), { rootMargin: '0px 0px -22% 0px' });
        $$('main .sec-head h2, main .sec > h2, main .story h2').forEach(h => { h.classList.add('glint'); io.observe(h); });
    }
})();
