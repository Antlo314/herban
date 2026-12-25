/** The reviews page. It shows only what Kiara has approved; new ones wait for her in the admin. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc } = H, $ = s => document.querySelector(s), form = $('#review'), err = $('#review-err'), what = form.elements.what;
    fetch('/api/reviews').then(r => r.json()).then(({ reviews = [] }) => {
        $('#words').hidden = !reviews.length; $('#none').hidden = !!reviews.length;
        $('#words').innerHTML = reviews.map((r, i) => (i ? H.review(r) : H.review(r).replace('class="review"', 'class="review big-one"'))).join('');
        if (H.openCuts) H.openCuts();
    }).catch(() => { $('#none').hidden = false; });

    function options() {
        if (!H.config) return;
        const now = what.value, list = H.products().filter(p => !p.soon);
        what.innerHTML = '<option value="">Pick one</option>' + list.map(p => {
            const title = H.title(p), opt = (s, t) => `<option value="${esc(JSON.stringify([title, s]))}">${esc(t)}</option>`;
            return (p.scents || []).length > 1 ? `<optgroup label="${esc(title)}">${p.scents.map(s => opt(s, s)).join('')}</optgroup>` : opt('', title);
        }).join('');
        what.value = now;
    }
    document.addEventListener('herban:config', options); options();

    form.addEventListener('submit', async e => {
        e.preventDefault();
        if (H.preview) return;
        const d = new FormData(form), b = form.querySelector('.btn'), [product, scent] = d.get('what') ? JSON.parse(d.get('what')) : ['', ''];
        b.disabled = true; b.textContent = 'Sending'; err.hidden = true;
        try {
            const res = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars: d.get('stars'), text: d.get('text'), name: d.get('name'), email: d.get('email'), website: d.get('website'), product, scent }) });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(out.error || 'That did not send. Please try again.');
            form.outerHTML = `<div class="thanks" tabindex="-1" id="thanks">${H.cut('star5', 'Thank you')}<p>It goes up as soon as we’ve read it.</p></div>`;
            $('#thanks').focus();
        } catch (x) { err.textContent = x.message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : x.message; err.hidden = false; b.disabled = false; b.textContent = 'Send it'; }
    });
})();
