/** The ingredients page. The built-in list is already in the page; once Kiara edits hers in the admin, hers is drawn instead. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc } = H, LINKS = window.HERBAN_INGREDIENTS.LINKS, box = document.getElementById('lids'), extra = [...box.querySelectorAll('a.lid')];
    let shown = '';
    function draw() {
        const mine = H.config && H.config.ingredients;
        const html = !mine || !mine.length ? '' : mine.map((i, n) => {
            const to = LINKS[i.at], id = esc(i.id || 'i' + n);
            const words = `<b id="n-${id}">${esc(i.name)}</b><div class="more" id="t-${id}"><div><p>${esc(i.text)}</p>${to ? `<a href="shop.html#${to[1]}">${esc(to[0])}</a>` : ''}</div></div>`;
            const half = v => `<svg viewBox="0 ${v} 200 100" aria-hidden="true"><use href="assets/art.svg#${esc(i.art || 'spark')}"/></svg>`;
            return `<article class="lid${i.photo ? ' lid-pic' : ''}" id="${id}" style="--c:${esc(i.color)}">${i.photo ? `<img src="${esc(i.photo)}" alt="" loading="lazy">` : ''}<button class="lid-b" aria-expanded="false" aria-controls="t-${id}" aria-labelledby="n-${id}"></button><div class="cut">${i.photo ? '' : half(0)}<div class="gap">${words}</div>${i.photo ? '' : half(100)}</div></article>`;
        }).join('');
        if (html === shown) return;
        shown = html;
        if (html) { box.innerHTML = html; box.append(...extra); if (H.openCuts) H.openCuts(box); } else location.reload();
    }
    /** An odd one out at the end would leave a hole, so the last tile stretches. */
    function even() {
        const all = [...box.children], cols = getComputedStyle(box).gridTemplateColumns.split(' ').length, over = all.length % cols;
        all.forEach(x => { x.style.gridColumn = ''; }); if (over) all[all.length - 1].style.gridColumn = 'span ' + (cols - over + 1);
    }
    document.addEventListener('herban:config', () => { draw(); even(); });
    addEventListener('resize', even);
    if (H.config && H.config.ingredients) draw(); even();
})();
