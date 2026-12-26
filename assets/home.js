/** The landing page: skin that catches the light, butter that turns to gold, scents as records, quiz, skin tones, ingredients and the shelf. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H;
    const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    /* ---------- hero: gold light follows your finger over her skin ---------- */
    const skin = $('#skin'), light = $('.glow i', skin);
    if (light) {
        let x = -.1, y = .98, tx = x, ty = y, raf = 0, held = false;
        const put = () => { light.style.transform = `translate(${(x * skin.clientWidth).toFixed(1)}px,${(y * skin.clientHeight).toFixed(1)}px)`; };
        const step = () => { x += (tx - x) * .085; y += (ty - y) * .085; put(); raf = Math.abs(tx - x) + Math.abs(ty - y) > .002 ? requestAnimationFrame(step) : 0; };
        const to = (a, b) => { tx = a; ty = b; if (calm) { x = a; y = b; put(); } else raf = raf || requestAnimationFrame(step); };
        const wide = matchMedia('(min-width: 720px)');
        const path = k => (wide.matches ? [.16 + .62 * k, .92 - .72 * k] : [.06 + .84 * k, .86 - .10 * k]);     // along the leg, foot to hip
        to(...path(calm ? .3 : .9)); setTimeout(() => { if (!held) to(...path(.22)); }, 1500);
        $('.hero').addEventListener('pointermove', e => { held = true; const r = skin.getBoundingClientRect(); to((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
        $('.hero').addEventListener('pointerdown', e => { held = true; const r = skin.getBoundingClientRect(); to((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
        if (!calm) addEventListener('scroll', () => { const b = skin.getBoundingClientRect(); if (b.bottom > 0 && !matchMedia('(hover: hover)').matches) { held = true; to(...path(clamp(.22 + scrollY / (b.height || 1) * .95, 0, 1))); } }, { passive: true });
        addEventListener('resize', put); put();
    }

    /* ---------- butter to gold ---------- */
    const sea = $('#sea');
    if (sea && window.HerbanGlaze) HerbanGlaze(sea, { onTouch: () => sea.classList.add('touched') });

    /* ---------- scent panels ---------- */
    const NOTES = [[/lenox/i, 'Bold. Luxe. Unapologetic.'], [/peachtree/i, 'Fresh. Vibrant. Iconic.'], [/auburn/i, 'Warm. Rich. Timeless.'], [/lithonia|stankon/i, 'Loud. Smooth. Eastside.']];
    const find = (list, s) => (list.find(x => x[0].test(s)) || [])[1] || '';
    const note = (p, s) => (p.scentNotes && p.scentNotes[s] !== undefined ? p.scentNotes[s] : find(NOTES, s || H.title(p)));
    const sheets = {};                                      // spin pictures, loaded only when needed
    const sheet = k => sheets[k] || (sheets[k] = new Promise(ok => { const i = new Image(); i.onload = () => ok(true); i.onerror = () => ok(false); i.src = `assets/3d/turn-${k}.webp`; }));
    // where the bottle's label is in each of the 15 pictures; the jar's goes all the way round, so it never moves
    const TURN = { oil: 'M346.4,487.1 344.9,488.6 343.4,492.7 343.9,700.8 345.9,704.9 345.9,709 348.5,711.1 358.2,713.6 389.9,717.7 423.7,719.7 477.4,719.2 478.9,717.2 478.4,493.7 477.4,492.7 433.4,492.7 378.7,491.2 354.1,489.1 350,488.1 349,487.1Z|M346.4,487.6 343.9,491.2 343.4,494.2 343.9,700.8 345.9,704.9 345.9,709 350,711.6 366.4,715.1 410.4,719.2 475.8,719.7 489.1,718.7 490.7,716.7 490.7,493.7 488.6,492.2 433.4,492.7 378.7,491.2 358.7,489.6Z|M345.9,488.1 343.4,494.7 343.9,700.3 345.9,704.9 345.9,709 350,711.6 366.4,715.1 410.4,719.2 475.8,719.7 499.9,718.2 501.4,716.7 501.4,493.2 500.4,492.2 433.4,492.7 390.9,491.7 358.7,489.6 348.5,487.6Z|M346.4,488.1 343.9,493.2 344.4,701.3 345.9,704.9 345.9,709 350,711.6 366.4,715.1 410.4,719.2 475.8,719.7 510.1,717.7 511.6,716.2 512.1,713.6 512.6,498.8 511.6,492.2 493.2,491.7 470.7,492.7 433.4,492.7 370.5,490.7Z|M346.4,488.6 345.4,489.6 345.9,709 350,711.6 366.4,715.1 410.4,719.2 475.8,719.7 511.6,717.7 520.3,716.2 521.3,715.1 521.8,712.1 521.8,492.2 519.8,491.2 470.7,492.7 433.4,492.7 378.7,491.2 353.6,488.6Z|M346.4,489.1 345.4,490.1 345.9,709 350,711.6 366.4,715.1 389.4,717.7 423.7,719.7 488.6,719.2 516.7,717.2 529,715.1 530.5,713.1 531.1,492.2 530,491.2 508.6,491.2 470.7,492.7 433.4,492.7 370.5,490.7 358.2,489.1Z|M350,489.6 349,490.7 348.5,499.3 350,710.5 352.6,712.1 366.4,715.1 389.4,717.7 423.7,719.7 488.6,719.2 516.7,717.2 519.8,716.2 532.6,715.1 537.7,713.6 538.7,631.3 538.7,491.7 537.2,490.7 520.8,490.7 492.7,492.2 433.4,492.7 378.7,491.2 357.7,489.1Z|M355.7,490.1 354.1,492.7 354.6,708 355.7,712.1 358.2,713.6 366.4,715.1 375.6,715.7 383.8,717.2 423.7,719.7 488.6,719.2 516.7,717.2 543.3,713.1 544.9,711.1 545.4,693.7 545.4,491.2 544.3,490.1 531.6,490.1 492.7,492.2 433.4,492.7 378.7,491.2 365.4,489.6Z|M550,489.6 541.3,489.1 531.1,490.7 470.7,492.7 433.4,492.7 378.2,490.7 362.8,490.7 361.3,491.7 360.8,515.2 361.8,712.1 363.3,714.1 366.4,715.1 375.6,715.7 383.8,717.2 404.7,718.2 410.4,719.2 475.8,719.7 516.7,717.2 519.8,716.2 541.8,713.6 547.9,712.1 550,710.5 551.5,494.7 551,490.7Z|M553.6,489.1 540.8,489.1 531.1,490.7 470.7,492.7 433.4,492.7 390.4,491.2 369.5,491.7 368.9,652.2 369.5,713.1 371,715.1 383.8,717.2 404.7,718.2 410.4,719.2 475.8,719.7 511.6,717.7 532.6,715.1 551.5,711.1 554.1,709 554.6,490.1Z|M554.1,488.6 549.5,488.1 531.1,490.7 492.7,492.2 433.4,492.7 380.2,491.2 378.2,492.7 378.2,713.1 379.2,716.2 389.9,717.7 423.7,719.7 475.8,719.7 516.7,717.2 519.8,716.2 541.8,713.6 553.6,710 554.6,619.5Z|M554.1,488.1 551,487.6 545.9,489.1 531.1,490.7 492.7,492.2 433.4,492.7 388.9,491.7 387.9,492.7 387.9,714.1 389.4,717.2 423.7,719.7 488.6,719.2 511.6,717.7 541.8,713.6 553.6,710 554.1,704.4 555.6,701.3 556.1,492.7Z|M554.1,488.1 550.5,487.6 545.9,489.1 531.1,490.7 492.7,492.2 433.4,492.7 401.2,491.7 398.6,493.2 398.1,610.8 398.6,716.2 399.6,717.7 410.4,719.2 423.7,719.7 488.6,719.2 511.6,717.7 541.8,713.6 553.6,710 554.1,704.9 556.1,700.3 556.6,493.2Z|M553.6,487.6 531.1,490.7 470.7,492.7 411.9,492.2 409.9,493.2 409.3,715.7 410.9,718.7 423.7,719.7 488.6,719.2 511.6,717.7 541.8,713.6 553.6,710 554.1,704.9 556.1,700.3 556.6,493.2Z|M553.6,487.1 551,487.1 545.9,489.1 531.1,490.7 470.7,492.7 425.2,492.2 422.6,492.7 421.1,494.2 421.1,716.7 422.6,719.2 475.8,719.7 504.5,718.2 532.6,715.1 541.8,713.6 553.6,710 554.1,704.9 556.1,700.3 556.6,492.7 555.1,488.6Z'.split('|') };

    /** One half of a record. The scent's drawing is its picture label, and it rolls as you swipe. */
    const wax = (art, half) => `<span class="lp-half ${half}" aria-hidden="true"><span class="lp"><b><svg viewBox="0 0 200 200"><use href="assets/art.svg#${art}"/></svg></b></span></span>`;
    function panel(p, s) {
        const photo = H.photo(p, s), kind = /\/(jar|oil)\.webp$/.exec(H.packFor(p)), name = s || H.title(p), ink = H.inks(p, s), said = note(p, s);
        return `<article class="panel${H.bag && H.bag.items.some(i => i.pid === p.id && (!s || i.scent === s)) ? ' gold' : ''}" data-pid="${p.id}" data-name="${esc(name)}" data-s="${esc(s)}" style="${ink.css}">${wax(ink.art, 'up')}<h3${name.length < 12 ? ' class="one"' : ''}>${esc(name)}</h3>
            <div class="low">${wax(ink.art, 'dn')}<div class="spot" data-view="${p.id}" data-scent="${esc(s)}">${photo ? `<span class="pic sleeve"><img src="${esc(photo)}" alt="${esc(name)}" loading="lazy"></span>`
            : `<span class="spin pic-pack pic"${kind ? ` data-spin="${kind[1]}"` : ''}>${H.tin(p, s, `alt="${esc(name)}" loading="lazy"`, '(min-width: 1000px) 260px, 56vw')}${kind ? `<i>${H.dye(kind[1], '0 0 900 1080')}</i>` : ''}</span>`}</div></div>
            ${said ? `<p class="note">${esc(said)}</p>` : '<p class="note"></p>'}
            <div class="buy">${p.soon ? `<p><b class="soon">Coming soon</b><small>${esc(p.size)}</small></p><button class="btn" data-view="${p.id}" aria-label="Tell me first when ${esc(name)} is here">Tell me first</button>`
            : `<p><b>${money(p.price)}</b><small>${esc(p.size)}</small></p>${p.soldOut ? '<button class="btn" disabled>Sold out</button>' : `<button class="btn" data-add="${p.id}" data-scent="${esc(s)}" aria-label="Add ${esc(name)} to bag">Add to bag</button>`}`}</div></article>`;
    }
    const pairs = list => list.flatMap(p => (p.scents && p.scents.length ? p.scents : ['']).map(s => [p, s]));

    function turn(spin, f) {                                // f: -1 left … 0 front … 1 right
        const n = clamp(Math.round(7 + f * 7), 0, 14), i = $('i', spin);
        if (!i || !spin.ok) return;
        spin.classList.toggle('turning', n !== 7);
        i.style.setProperty('--turn', `${(n % 5) * 25}% ${Math.floor(n / 5) * 50}%`);
        const at = TURN[spin.dataset.spin]; if (at) $('path', i).setAttribute('d', at[n]);
    }
    function wire(track) {
        const spins = () => $$('.spin[data-spin]', track);
        const load = () => spins().forEach(s => sheet(s.dataset.spin).then(ok => { if (ok && !calm) { const i = $('i', s); i.style.setProperty('--sheet', `url(${new URL(`assets/3d/turn-${s.dataset.spin}.webp`, document.baseURI)})`); i.style.setProperty('--dye', $('.tin', s).style.getPropertyValue('--dye')); s.ok = true; } }));
        track.load = load;
        if (!track.wired) {
            track.wired = true;
            const still = () => track.scrollWidth <= track.clientWidth + 4;
            let tick = 0;
            /** Records roll the way a wheel would: as far round as they travel, and upright in the middle. */
            track.spin = () => {
                tick = 0;
                if (still() || calm) return;
                const r = track.getBoundingClientRect(), mid = r.left + r.width / 2;
                $$('.panel', track).forEach(p => {
                    const b = p.getBoundingClientRect();
                    if (b.right < -60 || b.left > innerWidth + 60) return;
                    const off = b.left + b.width / 2 - mid, free = Math.max(0, Math.abs(off) - (r.width - b.width) / 2 - 2) * Math.sign(off); // the ones in full view stay upright
                    p.style.setProperty('--r', (free / (b.width * .54) * 57.3).toFixed(1) + 'deg');
                    const s = $('.spin[data-spin]', p); if (s) turn(s, clamp(free / r.width * 1.5, -1, 1));
                });
            };
            track.addEventListener('scroll', () => { tick = tick || requestAnimationFrame(track.spin); }, { passive: true });
            new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); track.near = true; track.load(); track.spin(); } }, { rootMargin: '300px 0px' }).observe(track);
            // with a cursor, the record plays and the jar turns to follow it
            track.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') return; const p = e.target.closest('.panel'), s = p && $('.spin[data-spin]', p); if (s) { const b = p.getBoundingClientRect(); turn(s, -((e.clientX - b.left) / b.width - .5) * 1.9); if (track.last && track.last !== s) turn(track.last, 0); track.last = s; } });
            track.addEventListener('pointerleave', () => { if (track.last) turn(track.last, 0); });
            new ResizeObserver(() => track.spin()).observe(track);
        } else if (track.near) load();
        track.spin();
    }
    /** Goes gold when it is in the bag, like the ones on a studio wall. */
    document.addEventListener('herban:bag', () => $$('.panel[data-pid]').forEach(el => el.classList.toggle('gold', H.bag.items.some(i => i.pid === +el.dataset.pid && (!el.dataset.s || i.scent === el.dataset.s)))));
    const track = $('#track'), LINES = ['glaze', 'oil', 'limited', 'hair', 'kids', 'sets', 'travel'];
    let shown = '', moreShown = '';
    function scents() {
        const all = pairs(H.products().filter(p => LINES.includes(p.category))), atl = all.filter(([p, s]) => H.isAtlanta(p, s));
        const html = atl.map(([p, s]) => panel(p, p.displayName ? '' : s)).join('');
        $('#atlanta-collection').hidden = !atl.length || (H.config.placements || {}).scents === false;
        if (html && html !== shown) { shown = html; track.innerHTML = html; track.style.setProperty('--n', atl.length); track.scrollLeft = 0; wire(track); }
        more(all.filter(([p, s]) => s && !p.displayName && !H.isAtlanta(p, s)));
    }
    $('.track-nav').addEventListener('click', e => { const b = e.target.closest('button'); if (b) track.scrollBy({ left: b.dataset.go * track.clientWidth * .66, behavior: calm ? 'auto' : 'smooth' }); });

    /** Every scent that isn't Atlanta: her photo of the bottle, then one small drawing each. */
    function more(list) {
        const box = $('#more-box'), sec = $('#more-scents');
        sec.hidden = !list.length || (H.config.placements || {}).moreScents === false;
        const groups = [...new Set(list.map(([p]) => p))];
        const html = groups.map((p, g) => {
            const shot = H.photos(p)[0] || (p.gallery || [])[0], tiles = list.filter(([q]) => q === p);
            return `<div class="mrow"><button class="m-lead${shot ? ' has' : ''}" data-view="${p.id}" data-pid="${p.id}" style="${H.inks(p).css}">${shot ? `<img src="${esc(shot)}" alt="" loading="lazy" decoding="async">` : H.picture(p, '', { alt: '', plain: true })}<span><b>${esc(H.title(p))}</b><small>${p.soon ? 'Coming soon' : `${money(p.price)}, ${esc(p.size)}`}</small></span></button>
                <div class="m-tiles">${tiles.map(([, s]) => { const i = H.inks(p, s); return `<button class="sc" data-pid="${p.id}" data-view="${p.id}" data-scent="${esc(s)}" style="${i.css}">${H.cut(i.art, esc(s))}</button>`; }).join('')}${g === groups.length - 1 ? `<a class="sc next" href="#join-e" data-first>${H.cut('spark', 'New ones soon')}</a>` : ''}</div></div>`;
        }).join('');
        if (html === moreShown) return;
        moreShown = html; box.innerHTML = html; even(); if (H.openCuts) H.openCuts(box);
    }
    /** The last tile stretches so a rack never ends in a hole. */
    function even() {
        $$('.m-tiles').forEach(t => {
            const last = t.lastElementChild, st = getComputedStyle(t), side = st.gridAutoFlow.startsWith('column'); if (!last) return;
            last.style.gridColumn = last.style.gridRow = '';
            const lanes = st[side ? 'gridTemplateRows' : 'gridTemplateColumns'].split(' ').length, over = t.childElementCount % lanes;
            if (over) last.style[side ? 'gridRow' : 'gridColumn'] = 'span ' + (lanes - over + 1);
        });
    }
    addEventListener('resize', even);
    document.addEventListener('click', e => { if (H.preview || !e.target.closest('[data-first]')) return; e.preventDefault(); const f = $('#join-e'); f.scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); setTimeout(() => f.focus({ preventScroll: true }), calm ? 0 : 700); });

    /* ---------- quiz: tap a picture ---------- */
    const MOODS = { sweet: /mango|peach|coconut|vanilla|orchid|tonka/i, warm: /amber|auburn|sandalwood|tonka|mahog|vanilla/i, soft: /rose|lenox|orchid|lavender|lotus|ylang|tea/i, bold: /lithonia|stankon|oud|saffron|citrus|grapefruit|amber/i };
    const STEPS = [
        ['What needs love?', [['Dry skin', 'dry', '#fff', 'drop'], ['Rough spots', 'rough', '#FFC63F', 'cactus'], ['My glow', 'glow', '#FF9C62', 'sun'], ['Sensitive skin', 'gentle', '#FC7ABA', 'butterfly']]],
        ['Glaze or gloss?', [['Glaze', 'glaze', '#FC7ABA', 'jar', 'jar'], ['Gloss', 'oil', '#FFC63F', 'oil', 'oil'], ['Both', 'both', '#CFE02E', 'oil', 'jar']]],
        ['Pick a mood', [['Sweet', 'sweet', '#FF9C62', 'peach'], ['Warm', 'warm', '#FFC63F', 'flame'], ['Soft', 'soft', '#FC7ABA', 'rose'], ['Bold', 'bold', '#CFE02E', 'anise']]]
    ];
    const TIPS = { dry: 'Morning and night, on clean, dry skin.', rough: 'Extra on elbows, knees and heels.', glow: 'Two thin layers.', gentle: 'Try a little on your arm first.' };
    const box = $('#quiz-box'); let ans = [];
    /** Her real jar and bottle, cut the same way as the drawings. "Both" is the top of one on the bottom of the other. */
    const packs = (a, b, words) => `<span class="cut packs"><i class="half" style="background-image:url(assets/3d/${a}-s.webp)"></i><span class="gap"><b>${words}</b></span><i class="half" style="background-image:url(assets/3d/${b}-s.webp)"></i></span>`;
    function ask() {
        const [q, opts] = STEPS[ans.length];
        box.innerHTML = `<div><div class="quiz-q"><h3>${q}</h3><p class="pips" role="img" aria-label="Question ${ans.length + 1} of ${STEPS.length}">${STEPS.map((_, i) => `<i${i < ans.length ? ' class="on"' : ''}></i>`).join('')}</p></div><div class="picks">${opts.map(([t, v, c, a, b], i) => `<button data-v="${v}" style="--c:${c};--i:${i}">${b ? packs(a, b, t) : H.cut(a, t)}</button>`).join('')}</div>${ans.length ? '<button class="lnk quiz-back" data-back>Go back</button>' : ''}</div>`;
        if (ans.length && !calm && !H.preview) { const cuts = $$('.cut', box); cuts.forEach(c => c.classList.add('met', 'shut')); setTimeout(() => cuts.forEach(c => c.classList.remove('shut')), 60); } else if (H.openCuts) H.openCuts(box);
    }
    function answer() {
        const [need, form, mood] = ans, kinds = form === 'both' ? ['glaze', 'oil'] : [form], re = MOODS[mood];
        const pick = k => { const all = pairs(H.products(k).filter(H.canBuy)); return all.find(([p, s]) => re.test(s || H.title(p))) || all[0]; };
        const got = kinds.map(pick).filter(Boolean);
        if (!got.length) { box.innerHTML = '<div><h3>That one is sold out right now.</h3><a class="btn" href="shop.html">See what’s in stock</a></div>'; return; }
        const [p, s] = got[0], other = got[1];
        const match = re.test(s || H.title(p));
        box.innerHTML = `<div><div class="result" style="--c:${H.color(p, s)}">${H.picture(p, s)}<div class="result-b"><h3>${esc(s || H.title(p))}</h3><p>${match ? '' : 'The closest we have. '}${TIPS[need]}</p>
            <button class="btn" data-add="${p.id}" data-scent="${esc(s)}">Add to bag, ${money(p.price)}</button>${other ? `<p>Layer it with <b>${esc(other[1] || H.title(other[0]))}</b>.</p><button class="btn ghost" data-add="${other[0].id}" data-scent="${esc(other[1])}">Add the ${other[0].category === 'oil' ? 'gloss' : 'glaze'}, ${money(other[0].price)}</button>` : ''}</div></div><button class="lnk quiz-back" data-again>Start over</button></div>`;
        if (!calm) $('.result .tin, .result .pic img', box).animate([{ transform: 'translateY(60%) rotate(-7deg)' }, { transform: 'translateY(-3%) rotate(2deg)', offset: .7 }, { transform: 'none' }], { duration: 720, easing: 'cubic-bezier(.2,.7,.1,1)' });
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
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); ['jar', 'oil'].forEach(k => { new Image().src = `assets/3d/${k}-s.webp`; }); } }, { rootMargin: '900px 0px' }).observe(box);

    /* ---------- skin tones: one is open, with the right jar standing in it ---------- */
    const S = window.HERBAN_SHADES, tonesBox = $('.tones');
    let tone = 1, tonesFor = '';
    function tones() {
        const list = H.config && H.config.shades && H.config.shades.length ? H.config.shades : S.shades;
        const pick = t => { const def = S.products.find(x => x.id === t.defaultProduct) || S.products[0]; return H.products().find(x => def.find(x) && H.canBuy(x)) || H.products('glaze').find(H.canBuy); };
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

    /* ---------- what's in the jar: as many as she lists, plus plus plus, equals gold ---------- */
    const mix = $('#mix'), COUNT = ['none', 'one', 'both', 'all three', 'all four', 'all five', 'all six', 'all seven'], LEFT = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
    let mixFor = '';
    function jar() {
        const list = H.ingredients().filter(i => i.jar).slice(0, 7), n = list.length;
        $('#in-the-jar').hidden = !n || ((H.config || {}).placements || {}).inTheJar === false;
        const html = list.map(i => `<button class="cell" aria-pressed="false"><i aria-hidden="true">${esc(i.symbol)}</i>${i.photo ? `<span class="cell-pic"><img src="${esc(i.photo)}" alt="" loading="lazy"><b>${esc(i.name)}</b></span>` : H.cut(i.art || 'spark', esc(i.name))}</button>`).join('')
            + `<div class="cell sum"><b>Au</b><span id="mix-note" aria-live="polite">Touch ${COUNT[n]}</span></div>`
            + Array.from({ length: n }, (_, k) => `<span class="op" aria-hidden="true" style="--k:${k + 1}">${k === n - 1 ? '=' : '+'}</span>`).join('');
        if (html === mixFor) return;
        mixFor = html; mix.style.setProperty('--n', n); mix.style.setProperty('--rows', Math.ceil((n + 1) / 2)); mix.classList.toggle('pairs', n % 2 === 0); mix.innerHTML = html; if (H.openCuts) H.openCuts(mix);
    }
    mix.addEventListener('gold', () => {
        const n = $$('button[aria-pressed=true]', mix).length, all = $$('button.cell', mix).length, sum = $('.sum', mix), left = all - n;
        sum.style.setProperty('--f', n / all); sum.classList.toggle('full', !left); sum.classList.toggle('on', n / all > .55);
        $('#mix-note').textContent = !n ? `Touch ${COUNT[all]}` : left ? `${LEFT[left]} more` : 'That’s alchemy';
    });

    /* ---------- what people say: only reviews Kiara has read and approved ---------- */
    async function said() {
        const sec = $('#reviews');
        try {
            const list = ((await (await fetch('/api/reviews')).json()).reviews || []).filter(r => r.text).slice(0, 8);
            if (!list.length || ((H.config || {}).placements || {}).reviews === false) return;
            $('#said').innerHTML = list.map(r => H.review(r)).join(''); sec.hidden = false;
        } catch (e) { /* the page is fine without them */ }
    }
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); said(); } }, { rootMargin: '1400px 0px' }).observe($('#raw-ingredients'));

    /* ---------- shelf, men ---------- */
    function shelf() {
        const on = k => (H.config.placements || {})[k] !== false, raw = on('rawIngredients') ? H.products('raw') : [], oils = on('carrierOils') ? H.products('carrier') : [];
        $('.shelf').hidden = !raw.length && !oils.length;
        const item = p => `<article class="item" data-pid="${p.id}" style="--c:${H.color(p)}"><div data-view="${p.id}">${H.picture(p)}</div><div class="item-b"><b>${esc(H.title(p))}</b><span>${money(p.price)}, ${esc(p.size)}</span>${p.soldOut ? '<button class="btn" disabled>Sold out</button>' : `<button class="btn" data-add="${p.id}" aria-label="Add ${esc(H.title(p))} to bag">Add</button>`}</div></article>`;
        $('.shelf-row').innerHTML = raw.map(item).join('') + (oils.length ? `<a class="item own" href="shop.html#customize-your-own" style="--fit:${H.fit(H.kind('carrier'))}">${H.cut('drop', esc(H.kind('carrier')))}</a>` : '') + oils.map(item).join('');
        const men = H.products('men').find(p => !p.soon), m = $('#mens-collection'); m.hidden = !men || !on('mensCollection');
        if (men) m.innerHTML = `<div class="men-copy"><h2>${esc(H.kind('men'))}</h2><p class="lead"><b>${money(men.price)}</b>, ${esc(men.size)}</p><a class="btn" href="shop.html#men">Shop for him</a></div>${H.picture(men, (men.scents || [])[0])}`;
    }

    /** Tiles for kinds she has switched off step out, and the rest close up. */
    function kinds() {
        const box = $('#shop-wall'), small = $$('.kind:not(.k-glaze)', box).filter(k => !k.hidden);
        box.style.setProperty('--cols', 2 + Math.ceil(small.length / 2));
        small.forEach((k, i) => k.classList.toggle('last', small.length % 2 === 1 && i === small.length - 1));
    }

    /* ---------- everything that follows Kiara's settings ---------- */
    function draw() {
        if (!H.config) return;
        const place = H.config.placements || {};
        $$('[data-place]').forEach(el => { if (!['mens-collection', 'reviews', 'atlanta-collection', 'more-scents', 'in-the-jar'].includes(el.id)) el.hidden = place[el.dataset.place] === false; });
        scents(); tones(); shelf(); jar(); kinds();
    }
    document.addEventListener('herban:config', draw);
    if (H.config) draw(); else { tones(); jar(); }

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
