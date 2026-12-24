/** Draws the homepage product cards from the products saved in the admin. */
(function () {
    const H = window.HERBAN, { esc, money } = H;
    const card = (p, scent, wrapClass = '') => {
        const title = scent || p.displayName || p.name;
        const sub = scent ? p.name : p.category === 'limited' ? p.name : p.badge || '';
        const pick = !scent && p.category !== 'limited' && (p.scents || []).length > 1;
        const action = p.soldOut ? '<button type="button" disabled class="w-full bg-gray-300 text-white font-semibold py-2 sm:py-3.5 rounded-xl sm:rounded-full text-xs sm:text-sm tracking-wider">SOLD OUT</button>'
            : `<button type="button" data-add="${p.id}" data-scent="${esc(scent || (p.scents || [])[0] || '')}" ${pick ? 'data-choose="1"' : ''} class="w-full bg-[#111111] text-white hover:bg-[#C5A26F] font-semibold py-2 sm:py-3.5 rounded-xl sm:rounded-full text-xs sm:text-sm tracking-wider transition-all">${pick ? 'CHOOSE A SCENT' : 'ADD TO CART'}</button>`;
        return `<article data-pid="${p.id}" class="ha-card group rounded-2xl overflow-hidden border border-gray-150 shadow-md bg-white flex flex-col ${wrapClass}">
            <div class="ha-card-media"><div class="ha-card-frame"><img src="${esc(H.productImage(p, scent || (p.scents || [])[0]))}" alt="${esc(title)}" class="ha-card-img" loading="lazy"></div></div>
            <div class="ha-card-body p-3 sm:p-5 bg-white border-t border-gray-100 flex flex-col flex-1">
                <h3 class="text-sm sm:text-lg font-bold leading-snug text-[#111]">${esc(title)}</h3>
                ${sub ? `<p class="text-[10px] sm:text-xs text-gray-500 mt-0.5">${esc(sub)}</p>` : ''}
                <div class="flex items-center justify-between gap-2 mt-auto pt-3 mb-3"><span class="text-[10px] sm:text-xs text-gray-500">${esc(p.size)}</span><span class="text-base sm:text-xl font-semibold text-[#8a6d3f]">${money(p.price)}</span></div>
                ${action}
            </div></article>`;
    };
    const scents = () => {
        const glaze = H.products('glaze'), oil = H.products('oil');
        const take = (list, n) => list.flatMap(p => (p.scents || []).length ? p.scents.map(s => [p, s]) : [[p, '']]).slice(0, n);
        const g = take(glaze, 5);
        return [...g, ...take(oil, 10 - g.length)];
    };
    function draw() {
        document.querySelectorAll('[data-products]').forEach(grid => {
            const kind = grid.dataset.products;
            const html = kind === 'scents' ? scents().map(([p, s]) => card(p, s)).join('') : H.products(kind).slice(0, 6).map(p => card(p)).join('');
            grid.innerHTML = html;
            const section = grid.closest('section');
            if (section) section.toggleAttribute('data-empty', !html);
        });
    }
    document.addEventListener('click', e => {
        const b = e.target.closest('[data-add]');
        if (!b) return;
        const p = H.products().find(x => x.id === Number(b.dataset.add));
        if (!p) return;
        if (b.dataset.choose) { location.href = `shop.html?product=${p.id}`; return; }
        addToCart(p.name, p.type, p.price, b.dataset.scent, H.productImage(p, b.dataset.scent), p.id);
    });
    document.addEventListener('herban:config', draw);
    if (H.config) draw();
})();
