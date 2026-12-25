/** The shop: every scent is its own poster, racked by kind. Filters, links like shop.html#body-oil, and ?product= all work. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H, $ = s => document.querySelector(s);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const KINDS = [['all', 'Everything'], ['limited', 'Limited'], ['glaze', 'Body butter'], ['oil', 'Body oil'], ['men', 'For him'], ['raw', 'Raw butters'], ['carrier', 'Carrier oils']];
    const HASH = { 'limited-edition': 'limited', 'atlanta-collection': 'limited', 'body-glaze': 'glaze', 'body-oil': 'oil', 'raw-ingredients': 'raw', 'carrier-oils': 'carrier', men: 'men', limited: 'limited', glaze: 'glaze', oil: 'oil', raw: 'raw', carrier: 'carrier' };
    const wall = $('#wall'), bar = $('#filters');
    let kind = HASH[location.hash.slice(1)] || 'all', opened = false;

    /** Everything of one kind on its own rack. A size they all share is said once, on the rack. */
    function racks() {
        const all = H.products(), known = KINDS.slice(1), other = all.filter(p => !known.some(([k]) => k === p.category));
        return [...known.map(([k, t]) => [k, t, all.filter(p => p.category === k)]), ['more', 'More', other]].filter(r => r[2].length).map(([k, t, list]) => {
            const size = new Set(list.map(p => p.size)).size === 1 ? list[0].size : '';
            return { k, t, size, cards: list.flatMap(p => (p.scents && p.scents.length && !p.displayName ? p.scents : ['']).map(s => [p, s])) };
        });
    }
    let n = 0;
    function card([p, s], size) {
        const name = s || H.title(p), i = n++;
        return `<article class="sku" data-pid="${p.id}" style="${H.inks(p, s).css};view-transition-name:sku${i}"><div data-view="${p.id}" data-scent="${esc(s)}">${H.picture(p, s, { eager: i < 4 })}</div>
            <div class="sku-b"><h3><button data-view="${p.id}" data-scent="${esc(s)}">${esc(name)}</button></h3>
            <div class="sku-r"><p><b>${money(p.price)}</b>${size ? '' : ` ${esc(p.size)}`}</p>${p.soldOut ? '<span>Sold out</span>' : `<button class="btn plus" data-add="${p.id}" data-scent="${esc(s)}" aria-label="Add ${esc(name)} to bag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button>`}</div></div></article>`;
    }
    function show(k) {
        kind = k;
        bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
        const apply = sift;
        document.startViewTransition && !calm && wall.childElementCount ? document.startViewTransition(apply) : apply();
    }
    /** Shows the chosen kind, and stretches the posters in a rack's last row so it never ends in a hole. */
    function sift() {
        wall.querySelectorAll('.rack').forEach(r => {
            r.hidden = kind !== 'all' && r.dataset.kind !== kind;
            if (r.hidden) return;
            const row = r.querySelector('.wall'), all = [...row.children], cols = getComputedStyle(row).gridTemplateColumns.split(' ').length, left = all.length % cols;
            all.forEach((c, i) => {
                const k = i - (all.length - left), span = left && k >= 0 ? Math.floor(cols / left) + (k >= left - cols % left ? 1 : 0) : 1;
                c.style.gridColumn = span > 1 ? 'span ' + span : ''; c.style.setProperty('--span', span); c.classList.toggle('wide', span > 1);
            });
        });
    }
    addEventListener('resize', sift);
    function draw() {
        if (!H.config) { if (H.offline) wall.innerHTML = '<p class="wall-empty lead">The shop did not load. Check your connection and refresh the page.</p>'; return; }
        const have = new Set(H.products().map(p => p.category));
        const tabs = KINDS.filter(([k]) => k === 'all' || have.has(k)).map(([k, t]) => `<button data-k="${k}" aria-pressed="${k === kind}">${t}</button>`).join('');
        if (bar.tabs !== tabs) bar.innerHTML = bar.tabs = tabs;
        if (!have.has(kind)) kind = 'all';
        n = 0;
        const quiz = `<a class="fill-in" id="wall-quiz" href="index.html#quiz">${H.cut('spark', 'Can’t choose?')}</a>`;
        const html = racks().map(r => `<section class="rack" data-kind="${esc(r.k)}"><h2 class="rack-h">${r.t}${r.size ? ` <small>${esc(r.size)}</small>` : ''}</h2><div class="wall">${r.cards.map(c => card(c, r.size)).join('')}${r.k === 'oil' ? quiz : ''}</div></section>`).join('');
        if (wall.html !== html) { wall.html = html; wall.innerHTML = html; if (H.openCuts) H.openCuts(wall); }
        sift();
        if (kind !== 'all') { const b = bar.querySelector('[aria-pressed=true]'); bar.scrollLeft = b.offsetLeft - 40; }
        const want = new URLSearchParams(location.search).get('product');
        if (want && !opened) { opened = true; H.openProduct(want); }
    }
    bar.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        show(b.dataset.k); b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm ? 'auto' : 'smooth' });
        const y = bar.getBoundingClientRect().top + scrollY; if (scrollY > y) scrollTo({ top: y - 70 });
        history.replaceState(null, '', b.dataset.k === 'all' ? 'shop.html' : '#' + Object.keys(HASH).find(h => HASH[h] === b.dataset.k));
    });
    addEventListener('hashchange', () => { const k = HASH[location.hash.slice(1)]; if (k) show(k); });
    document.addEventListener('herban:config', draw);
    draw();
})();
