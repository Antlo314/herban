/**
 * The journal: six how-to stories told in pictures, from the older PDFs in journal_pdfs/.
 * The other six (scars, dark spots, stress, farmer visits, founder story) are held back until Kiara
 * confirms them: they include quotes, study claims and medical claims nobody has checked.
 */
(function () {
    'use strict';
    const H = window.HERBAN, { esc } = H;
    /* A story is a cover and a few steps. A step is a drawing (or the real jar or bottle) and one short line. Only stories told in order get numbers. */
    const OIL = 'pack:oil', JAR = 'pack:jar', shop = (k, t) => `<a href="shop.html#${k}">${t}</a>`, oil = shop('body-gloss', 'Body Gloss'), glaze = shop('body-glaze', 'Glaze');
    const STORIES = [
        { id: 'layering', order: true, c: '#FC7ABA', art: ['drop', 'jar'], title: 'Layer for glow', steps: [[OIL, `${oil} first, on clean, dry skin.`], [JAR, `${glaze} on top, in smooth circles.`], ['sun', 'One more drop on your shoulders.']] },
        { id: 'evening', order: true, c: '#C5AEF7', art: ['moon'], title: 'Three steps to bed', steps: [['towel', 'Wash warm, then dry all the way off.'], [OIL, `${oil} all over.`], [JAR, `${glaze}, extra on elbows and heels.`]] },
        { id: 'scent', c: '#FF9C62', art: ['princess', 'mango'], title: 'Mix two scents', steps: [[['princess', 'mango'], '<b>Peachtree Princess + Mango Dream</b>Bright mornings.'], [['vanilla', 'anise'], '<b>Sweet Auburn &amp; Vanilla + Amber Spice</b>Warm evenings.'], [['buck', 'rose'], '<b>Pink Lenox + Rose Petal</b>Something soft.']], end: `${oil} first, then ${glaze.replace('Glaze', 'glaze')}. Give it ten minutes.` },
        { id: 'morning', order: true, c: '#FFC63F', art: ['sun', 'cup'], title: 'A morning that sticks', steps: [['drop', 'Rinse. Lukewarm.'], ['citrus', `Something bright. Try ${shop('body-gloss', 'Citrus Zest')}.`], [JAR, `A thin ${glaze.replace('Glaze', 'glaze')}, then get dressed.`], ['sun', 'Sunscreen goes last.']] },
        { id: 'cupuacu', c: '#CFE02E', art: ['cupuacu'], title: 'Meet cupuaçu', steps: [['bubble', 'Say koo-pwah-SOO.'], ['drop', 'Holds on to water, so soft lasts.'], [JAR, `In every jar of ${glaze.replace('Glaze', 'glaze')}.`]] },
        { id: 'mango-shea', c: '#FFB02E', art: ['mango', 'shea'], title: 'Mango or shea?', steps: [['mango', 'Mango melts fast. Satin, every day.'], ['shea', 'Shea stays put. Elbows, knees, heels.'], [['mango', 'shea'], `Both? Melt equal parts, add a little ${shop('raw', 'carrier oil')}, set overnight.`]] }
    ];
    const list = document.getElementById('stories');
    list.innerHTML = STORIES.map(s => `<a class="poster story-c" href="#${s.id}" data-story="${s.id}" style="--c:${s.c}">${H.cut(s.art[0], s.title, s.art[1])}</a>`).join('');
    if (H.openCuts) H.openCuts(list);
    addEventListener('load', () => ['jar', 'oil'].forEach(k => { new Image().src = `assets/3d/${k}-s.webp`; })); // ready before a story opens
    const pic = a => (typeof a === 'string' && a.startsWith('pack:') ? `<img src="assets/3d/${a.slice(5)}-s.webp" alt="" width="420" height="504">` : H.cut([].concat(a)[0], '', [].concat(a)[1]));
    const d = document.createElement('dialog');
    d.className = 'sheet read'; document.body.append(d);
    const open = (id, push) => {
        const s = STORIES.find(x => x.id === id); if (!s) return;
        d.setAttribute('aria-label', s.title);
        d.innerHTML = `<button class="x" data-close aria-label="Close story"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><article style="--c:${s.c}"><h2>${esc(s.title)}</h2><${s.order ? 'ol' : 'ul'} class="steps">${s.steps.map(([a, t]) => `<li>${pic(a)}<p>${t}</p></li>`).join('')}</${s.order ? 'ol' : 'ul'}>${s.end ? `<p class="read-end">${s.end}</p>` : ''}</article>`;
        if (!d.open) d.showModal(); d.scrollTop = 0; document.documentElement.style.overflow = 'hidden';
        if (push) history.replaceState(null, '', '#' + id);
    };
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => { document.documentElement.style.overflow = ''; history.replaceState(null, '', 'journal.html'); });
    list.addEventListener('click', e => { const b = e.target.closest('[data-story]'); if (!b) return; e.preventDefault(); if (!H.preview) open(b.dataset.story, true); });
    if (location.hash) open(location.hash.slice(1));
})();
