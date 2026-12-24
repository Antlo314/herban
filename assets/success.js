/** Thank-you page: empties the bag and shows what was bought, read back from Stripe. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H, id = new URLSearchParams(location.search).get('session_id');
    if (!id) return;
    H.bag.items = []; try { localStorage.setItem('herbanCart', '[]'); } catch (e) { /* private mode */ }
    document.querySelectorAll('.bag-n').forEach(n => { n.textContent = n.dataset.n = 0; });
    let got = null;
    const box = document.getElementById('order');
    function draw() {
        if (!got) return;
        const { order: o, shipping: s } = got, a = s && s.address;
        box.innerHTML = `<article class="order"><div class="order-h"><span>Order ${esc(o.orderId)}</span><span>${money(o.total)}</span></div>${o.items.map(i => { const p = H.findProduct(i); return `<div class="order-i">${p ? H.picture(p, i.scent, { alt: '' }) : '<span class="pic"></span>'}<div><b>${esc(i.scent || i.name)}</b><span>${esc(i.scent ? i.name + ', ' : '')}${i.qty > 1 ? i.qty + ' of these' : 'one'}</span></div><b>${money(i.price * i.qty)}</b></div>`; }).join('')}</article>${a ? `<p><b>Shipping to</b><br>${[s.name, [a.line1, a.line2].filter(Boolean).join(', '), `${a.city || ''}, ${a.state || ''} ${a.postal_code || ''}`, a.country === 'US' ? '' : a.country].filter(Boolean).map(esc).join('<br>')}</p>` : ''}`;
        box.hidden = false;
    }
    document.addEventListener('herban:config', draw);
    fetch('/api/stripe-checkout-success', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ session_id: id }) })
        .then(r => (r.ok ? r.json() : null)).then(d => { if (d && d.order) { got = d; draw(); } }).catch(() => { /* the thank-you message is enough on its own */ });
})();
