/** The shop: a white wall with black shelves. Every scent stands on its own, and the items bring the color. Filters, links like shop.html#body-gloss, and ?product= all work. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H, $ = s => document.querySelector(s);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const KINDS = ['atlanta', 'glaze', 'oil', 'hair', 'kids', 'sets', 'travel', 'raw', 'men']; // their names are in herban-core.js, and she can change them
    // the first name for each kind is the one used in links; the rest are older links that still work
    const HASH = { 'atlanta-collection': 'atlanta', 'body-glaze': 'glaze', 'body-gloss': 'oil', hair: 'hair', kids: 'kids', 'variety-packs': 'sets', travel: 'travel', raw: 'raw', men: 'men', 'body-oil': 'oil', 'limited-edition': 'atlanta', 'raw-ingredients': 'raw', 'carrier-oils': 'raw', limited: 'atlanta', glaze: 'glaze', oil: 'oil', carrier: 'raw', sets: 'sets', 'customize-your-own': 'raw' };
    const IN = { raw: ['raw', 'carrier'] };                       // butters, then the oils. Everything else is a category of its own
    const TO_OILS = ['#customize-your-own', '#carrier-oils', '#carrier'];  // links that lead to the oils, not to the top of the raw tab
    /** Tabs that stay up while they are empty, so people can ask to be told. [heading, picture, line under a list] */
    const SOON = { hair: ['Hair care is on the way', 'pick', 'Good for hair right now'], travel: ['Travel sizes are on the way', 'suitcase'], sets: ['Variety packs are on the way', 'assets/photos/duo-orange.webp'], kids: ['More for kids is on the way', 'bow'] };
    const wall = $('#wall'), bar = $('#filters');
    let kind = HASH[location.hash.slice(1)] || 'all', opened = false, landed = false;
    const toOils = () => { const s = TO_OILS.includes(location.hash) && $('#oils'); if (s) s.scrollIntoView({ block: 'start', behavior: 'instant' }); };

    const pairs = list => list.flatMap(p => (p.scents && p.scents.length && !p.displayName ? p.scents : ['']).map(s => [p, s]));
    const off = k => ((H.config || {}).placements || {})[k] === false;
    /** Everything of one kind on its own rack. A size they all share is said once, on the rack. */
    function racks() {
        const all = H.products(), known = new Set(KINDS.flatMap(k => IN[k] || k));
        const list = KINDS.filter(k => !off(k)).map(k => {
            const own = (IN[k] || [k]).flatMap(c => all.filter(p => p.category === c)), too = all.filter(p => !own.includes(p) && (p.tabs || []).includes(k));
            const cards = k === 'atlanta' ? pairs(all).filter(([p, s]) => H.isAtlanta(p, s)) : pairs(own);
            return { k, t: esc(H.kind(k)), cards, too: pairs(too), only: k === 'atlanta' && !all.some(p => p.category === 'limited') }; // "only": already on another rack, so it shows just in its own tab
        });
        const rest = all.filter(p => !known.has(p.category) && p.category !== 'limited' && !(p.tabs || []).length);
        if (rest.length) list.push({ k: 'more', t: 'More', cards: pairs(rest), too: [] });
        list.forEach(r => { const sizes = new Set(r.cards.map(([p]) => p.size)); r.size = sizes.size === 1 && r.cards.length > 1 ? [...sizes][0] : ''; });
        return list;
    }
    let n = 0;
    function card([p, s], size) {
        const name = s || H.title(p), i = n++, at = `data-view="${p.id}" data-scent="${esc(s)}"`, mine = H.photo(p, s), r = p.soon ? null : H.rating(p, s);
        return `<article class="sku${p.soon ? ' is-soon' : ''}" data-pid="${p.id}" style="view-transition-name:sku${i}"><div class="stand" ${at}>${mine ? '' : H.mark(p, s)}${H.picture(p, s, { eager: i < 4, plain: true })}</div>
            <div class="sku-b"><h3><button ${at}>${esc(name)}</button></h3>${r ? `<p class="rated" role="img" aria-label="Rated ${r.avg} out of 5 by ${r.n}"><svg viewBox="0 0 200 200" aria-hidden="true"><use href="assets/art.svg#star5"/></svg>${r.avg.toFixed(1)} <small>(${r.n})</small></p>` : ''}
            <div class="sku-r">${p.soon ? `<p><b class="soon">Coming soon</b> ${esc(p.size)}</p><button class="btn tell" data-view="${p.id}" aria-label="Tell me first when ${esc(name)} is here">Tell me</button>`
            : `<p><b>${money(p.price)}</b>${size ? '' : ` ${esc(p.size)}`}</p>${p.soldOut ? '<span>Sold out</span>' : `<button class="btn plus" data-add="${p.id}" data-scent="${esc(s)}" aria-label="Add ${esc(name)} to bag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button>`}`}</div></div></article>`;
    }
    /** The oils have a shelf of their own inside the raw tab. Its name is cut into a big drop of oil. */
    const sign = () => `<div class="sku fill-in own" id="oils" style="--fit:${H.fit(H.kind('carrier'))}"><div class="stand" role="heading" aria-level="3">${H.cut('drop', esc(H.kind('carrier')))}</div></div>`;
    /** A kind with nothing in it yet: one picture and a box for an email. */
    function cover(k) {
        const [line, pic] = SOON[k], say = H.kind(k) === H.KIND[k] ? line : `${esc(H.kind(k))}: on the way`, photo = /\./.test(pic);
        return `<div class="cover${photo ? ' has' : ''}">${photo ? `<img src="${pic}" srcset="${pic.replace('.webp', '-s.webp')} 540w, ${pic} 1100w" sizes="(min-width: 860px) 50vw, 100vw" alt="" loading="lazy">` : ''}<div class="cover-b">${photo ? `<h3>${say}</h3>` : H.cut(pic, say)}${H.tellMe(H.kind(k), 'soon-' + k)}</div></div>`;
    }
    function show(k) {
        kind = k;
        bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
        document.startViewTransition && !calm && wall.childElementCount ? document.startViewTransition(sift) : sift();
    }
    /** Shows the chosen kind. An item alone in its kind, or a coming-soon photo at the end of one, gets the whole shelf. */
    function sift() {
        wall.querySelectorAll('.rack').forEach(r => { r.hidden = kind === 'all' ? 'only' in r.dataset : r.dataset.kind !== kind; });
        const soon = $('#coming'); if (soon) soon.hidden = kind !== 'all';
        wall.querySelectorAll('.rack:not([hidden]) .wall').forEach(row => {
            const all = [...row.children], cols = getComputedStyle(row).gridTemplateColumns.split(' ').length, last = all[all.length - 1], own = all.findIndex(c => c.matches('.own'));
            const wide = all.length % cols === 1 && (all.length === 1 || (last.matches('.is-soon') && !!last.querySelector('.pic-photo')));
            all.forEach((c, i) => { const w = wide && c === last; c.classList.toggle('wide', w); c.style.gridColumn = w ? '1 / -1' : i === own ? 'span ' + (cols - i % cols) : ''; }); // the sign fills the rest of its row, so the oils start a new one
        });
    }
    addEventListener('resize', sift);
    function draw() {
        if (!H.config) { if (H.offline) wall.innerHTML = '<p class="wall-empty lead">The shop did not load. Check your connection and refresh the page.</p>'; return; }
        const list = racks(), open = list.filter(r => r.cards.length || SOON[r.k]), empty = open.filter(r => !r.cards.length);
        const tabs = [['all', 'Everything'], ...open.map(r => [r.k, r.t])].map(([k, t]) => `<button data-k="${k}" aria-pressed="${k === kind}">${t}</button>`).join('');
        if (bar.tabs !== tabs) bar.innerHTML = bar.tabs = tabs;
        if (kind !== 'all' && !open.some(r => r.k === kind)) kind = 'all';
        n = 0;
        const quiz = `<a class="sku fill-in" id="wall-quiz" href="index.html#quiz"><div class="stand">${H.cut('spark', 'Can’t choose?')}</div><div class="sku-b"><b class="lnk">Take the scent quiz</b></div></a>`;
        const html = open.map(r => `<section class="rack" data-kind="${esc(r.k)}"${r.only || !r.cards.length ? ' data-only' : ''}><h2 class="rack-h">${r.t}${r.size ? ` <small>${esc(r.size)}</small>` : ''}</h2>${r.cards.length ? `<div class="wall">${r.cards.map((c, i, a) => (c[0].category === 'carrier' && (!i || a[i - 1][0].category !== 'carrier') ? sign() : '') + card(c, r.size)).join('')}${r.k === 'oil' ? quiz : ''}</div>` : cover(r.k)}${r.too.length ? `<h2 class="rack-h sub">${(SOON[r.k] || [])[2] || 'Goes with it'}</h2><div class="wall">${r.too.map(c => card(c)).join('')}</div>` : ''}</section>`).join('')
            + (empty.length ? `<section id="coming"><h2 class="rack-h">Coming soon</h2><div class="coming" style="--n:${empty.length}">${empty.map(r => { const [, pic] = SOON[r.k]; return `<button data-go="${r.k}">${H.cut(/\./.test(pic) ? 'pack4' : pic, r.t)}</button>`; }).join('')}</div></section>` : '');
        if (wall.html !== html) { wall.html = html; wall.innerHTML = html; if (H.openCuts) H.openCuts(wall); }
        sift();
        if (kind !== 'all') { const b = bar.querySelector('[aria-pressed=true]'); bar.scrollLeft = b.offsetLeft - 40; }
        if (!landed) { landed = true; toOils(); if (document.fonts) document.fonts.ready.then(() => { if (scrollY) toOils(); }); } // again once the lettering is in, because it can push the shelves down
        const want = new URLSearchParams(location.search).get('product');
        if (want && !opened) { opened = true; H.openProduct(want); }
    }
    function go(k) {
        show(k);
        const b = bar.querySelector('[aria-pressed=true]'); if (b) b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
        const y = bar.getBoundingClientRect().top + scrollY; if (scrollY > y) scrollTo({ top: y - 70, behavior: 'instant' });
        history.replaceState(null, '', k === 'all' ? 'shop.html' : '#' + Object.keys(HASH).find(h => HASH[h] === k));
    }
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.k); });
    wall.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !H.preview) go(b.dataset.go); });
    addEventListener('hashchange', () => {
        const h = location.hash, k = HASH[h.slice(1)]; if (!k) return;
        if (!TO_OILS.includes(h)) return go(k);
        show(k); bar.scrollLeft = bar.querySelector('[aria-pressed=true]').offsetLeft - 40;
        setTimeout(toOils, 80); // once the tab has changed
    });
    document.addEventListener('herban:config', draw);
    draw();
})();
