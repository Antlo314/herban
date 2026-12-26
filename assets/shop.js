/** The shop: every scent is its own block of color. Filters, links like shop.html#body-gloss, and ?product= all work. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H, $ = s => document.querySelector(s);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const KINDS = [['all', 'Everything'], ['limited', 'Limited'], ['glaze', 'Body Glaze'], ['oil', 'Body Gloss'], ['men', 'For him'], ['raw', 'Herban Alchemy Raw']];
    const ORDER = ['limited', 'glaze', 'oil', 'men', 'raw', 'carrier'], IN = { carrier: 'raw' }; // the raw butters and the oils share one tab
    // the first name for each kind is the one used in links; the rest are older links that still work
    const HASH = { 'limited-edition': 'limited', 'atlanta-collection': 'limited', 'body-glaze': 'glaze', 'body-gloss': 'oil', raw: 'raw', men: 'men', 'body-oil': 'oil', 'raw-ingredients': 'raw', 'carrier-oils': 'raw', limited: 'limited', glaze: 'glaze', oil: 'oil', carrier: 'raw' };
    const TYPE = { glaze: 'Body Glaze', limited: 'Body Glaze', oil: 'Body Gloss', men: 'Body Glaze for him', raw: 'Raw butter', carrier: 'Carrier oil' };
    const wall = $('#wall'), bar = $('#filters');
    let kind = HASH[location.hash.slice(1)] || 'all', opened = false;

    const cards = () => H.products().slice().sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category))
        .flatMap(p => (p.scents && p.scents.length && !p.displayName ? p.scents : ['']).map(s => [p, s]));
    function card([p, s], i) {
        const name = s || H.title(p);
        return `<article class="sku" data-pid="${p.id}" data-kind="${esc(IN[p.category] || p.category)}" style="--c:${H.color(p, s)};view-transition-name:sku${i}"><div data-view="${p.id}" data-scent="${esc(s)}">${H.picture(p, s, { eager: i < 4 })}</div>
            <div class="sku-b"><h2><button data-view="${p.id}" data-scent="${esc(s)}">${esc(name)}</button></h2><p>${esc(TYPE[p.category] || H.title(p))}, ${esc(p.size)}</p>
            <div class="sku-r"><b>${money(p.price)}</b>${p.soldOut ? '<span>Sold out</span>' : `<button class="btn plus" data-add="${p.id}" data-scent="${esc(s)}" aria-label="Add ${esc(name)} to bag"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16"/></svg></button>`}</div></div></article>`;
    }
    function show(k) {
        kind = k;
        bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k));
        const apply = sift;
        document.startViewTransition && !calm && wall.childElementCount ? document.startViewTransition(apply) : apply();
    }
    /** Shows the chosen kind. In the raw tab a sign fills the row after the butters, and the oils start under it. The quiz tile stretches over whatever is left of the last row. */
    function sift() {
        let n = 0; const quiz = $('#wall-quiz'), own = $('#wall-own'), cols = getComputedStyle(wall).gridTemplateColumns.split(' ').length;
        if (own) own.hidden = kind !== 'raw';
        wall.querySelectorAll('.sku').forEach(c => {
            c.hidden = kind !== 'all' && c.dataset.kind !== kind;
            if (own && !own.hidden && c === own.nextElementSibling) { own.style.gridColumn = 'span ' + (cols - (n % cols)); n = 0; }
            n += !c.hidden;
        });
        if (quiz) quiz.style.gridColumn = 'span ' + (cols - (n % cols));
    }
    addEventListener('resize', sift);
    function draw() {
        if (!H.config) { if (H.offline) wall.innerHTML = '<p class="wall-empty lead">The shop did not load. Check your connection and refresh the page.</p>'; return; }
        const have = new Set(H.products().map(p => IN[p.category] || p.category));
        const tabs = KINDS.filter(([k]) => k === 'all' || have.has(k)).map(([k, t]) => `<button data-k="${k}" aria-pressed="${k === kind}">${t}</button>`).join('');
        if (bar.tabs !== tabs) bar.innerHTML = bar.tabs = tabs;
        if (!have.has(kind)) kind = 'all';
        const list = cards(), oils = list.findIndex(([p]) => p.category === 'carrier');
        const html = list.map((c, i) => (i === oils ? '<div class="fill-in own" id="wall-own" hidden><h2>Customize your own</h2></div>' : '') + card(c, i)).join('') + '<a class="fill-in" id="wall-quiz" href="index.html#quiz"><b>Can’t choose?</b><span>Take the three-tap quiz</span></a>';
        if (wall.html !== html) { wall.html = html; wall.innerHTML = html; }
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
