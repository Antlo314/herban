/**
 * The journal. These six how-to stories were trimmed from the older PDFs in journal_pdfs/.
 * The other six (scars, dark spots, stress, farmer visits, founder story) are held back until Kiara
 * confirms them: they include quotes, study claims and medical claims nobody has checked.
 */
(function () {
    'use strict';
    const H = window.HERBAN, { esc } = H;
    const STORIES = [
        { id: 'layering', kind: 'Ritual', c: '#FC7ABA', title: 'How to layer for the most glow', line: 'Oil, then glaze. Here’s why the order matters.', body: [
            ['', 'Layering isn’t only about smelling good. Each layer has a job to do.'],
            ['Start with oil', 'Smooth <a href="shop.html#body-oil">body oil</a> over damp skin, right after your shower. It’s light, it sinks in quickly, and it gives the next layer something to hold on to.'],
            ['Then the glaze', 'Work in the <a href="shop.html#body-glaze">body butter glaze</a> while the oil is still dewy. The butters seal that moisture in, so your skin stays soft without feeling greasy.'],
            ['Want more shine?', 'Finish with one more drop of oil on your shoulders and collarbones.'],
            ['Extra dry?', 'In winter, or on elbows and knees, use a little more of both and take your time.']] },
        { id: 'evening', kind: 'Ritual', c: '#FFC63F', title: 'Three steps before bed', line: 'Ten minutes and you’re done for the night.', body: [
            ['1. Wash gently', 'Use a mild cleanser and warm water, not hot. You’re going for clean, not squeaky.'],
            ['2. Oil while you’re damp', 'Pat, don’t rub, then smooth on <a href="shop.html#body-oil">body oil</a> before your skin dries all the way.'],
            ['3. Seal it', 'Massage in the <a href="shop.html#body-glaze">glaze</a>. Give elbows, knees and heels a little extra, and let it work while you sleep.'],
            ['', 'Put on something good to listen to. It’s your ten minutes.']] },
        { id: 'scent', kind: 'Scent', c: '#FF9C62', title: 'Scent layering 101', line: 'Mix a butter with an oil and wear something nobody else has.', body: [
            ['The base', 'Oil goes on first, on damp skin and pulse points. It carries the scent all day.'],
            ['The heart', 'Follow with the glaze in the same family, or something that plays off it.'],
            ['Three to try', 'Peachtree Princess glaze with Mango Dream oil, for a bright and juicy morning.<br>Sweet Auburn &amp; Vanilla glaze with Amber Spice oil, for a warm evening.<br>Pink Lenox glaze with Rose Petal oil, for something soft.'],
            ['Start small', 'One pump of oil and a little glaze. Give it ten minutes to settle on your skin before you add more.']] },
        { id: 'morning', kind: 'Ritual', c: '#CFE02E', title: 'A morning that sticks', line: 'Do it while your coffee brews.', body: [
            ['Rinse', 'Lukewarm water and a mild cleanser. Hot water takes your skin’s own oils with it.'],
            ['Wake up', 'A light layer of <a href="shop.html#body-oil">body oil</a> in something bright, like Citrus Zest or Grapefruit Glow.'],
            ['Seal', 'A thin layer of <a href="shop.html#body-glaze">glaze</a> on legs, arms and elbows. Get dressed once it has sunk in.'],
            ['', 'Going out in the sun? Sunscreen goes on last.']] },
        { id: 'cupuacu', kind: 'Ingredient', c: '#C5AEF7', title: 'Meet cupuaçu', line: 'The fruit behind the glaze, and how to say it.', body: [
            ['', 'Say it koo-pwah-SOO. It’s a fruit from the Amazon rainforest and a cousin of cacao, and the butter pressed from its seeds is the heart of our glaze.'],
            ['What it does', 'It’s known for how much water it can hold on to, so skin feels soft for longer. It also melts at the warmth of your hands, which is why it spreads so easily.'],
            ['Where you’ll find it', 'In every jar of the <a href="shop.html#body-glaze">body butter glaze</a>.']] },
        { id: 'mango-shea', kind: 'Ingredient', c: '#FFB02E', title: 'Mango butter or shea?', line: 'Both are great. They just feel different.', body: [
            ['Mango is lighter', 'It melts in fast and leaves a soft, satin finish, so it’s easy to wear every day. It’s part of our glaze for that reason.'],
            ['Shea is denser', 'It stays where you put it. That’s what you want on elbows, knees and heels.'],
            ['Can’t choose?', 'Melt equal parts of each over low heat, stir in a few drops of <a href="shop.html#carrier-oils">carrier oil</a>, and let it set overnight.']] }
    ];
    const list = document.getElementById('stories');
    list.innerHTML = STORIES.map(s => `<article class="story-c" data-story="${s.id}" style="--c:${s.c}"><span>${s.kind}</span><div><h2><button>${s.title}</button></h2><p>${s.line}</p></div></article>`).join('');
    const d = document.createElement('dialog');
    d.className = 'sheet read'; document.body.append(d);
    const open = (id, push) => {
        const s = STORIES.find(x => x.id === id); if (!s) return;
        d.setAttribute('aria-label', s.title);
        d.innerHTML = `<button class="x" data-close aria-label="Close story"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg></button><div class="read-h" style="--c:${s.c}"></div><article class="prose"><h2>${esc(s.title)}</h2>${s.body.map(([h, t]) => `${h ? `<h3>${h}</h3>` : ''}<p>${t}</p>`).join('')}</article>`;
        if (!d.open) d.showModal(); d.scrollTop = 0; document.documentElement.style.overflow = 'hidden';
        if (push) history.replaceState(null, '', '#' + id);
    };
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => { document.documentElement.style.overflow = ''; history.replaceState(null, '', 'journal.html'); });
    list.addEventListener('click', e => { const b = e.target.closest('[data-story]'); if (b && !H.preview) open(b.dataset.story, true); });
    if (location.hash) open(location.hash.slice(1));
})();
