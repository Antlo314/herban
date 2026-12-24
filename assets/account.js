/** Customer sign in, details and orders. */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H, $ = (s, r = document) => r.querySelector(s);
    const KEY = 'herbanCustomerToken';
    const token = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
    const keep = (t, mail) => { try { if (t) localStorage.setItem(KEY, t); localStorage.setItem('herbanCustomerEmail', mail); } catch (e) { /* private mode */ } };
    let me = null;
    async function call(path, body) {
        const headers = { 'Content-Type': 'application/json' }; if (token()) headers.Authorization = 'Bearer ' + token();
        const res = await fetch('/api/customer/' + path, body ? { method: 'POST', headers, body: JSON.stringify(body) } : { headers });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw Object.assign(new Error(data.error || 'That did not work. Please try again.'), { status: res.status });
        return data;
    }
    const screen = id => ['auth', 'dash'].forEach(x => { $('#' + x).hidden = x !== id; });
    const tab = t => { ['login', 'register'].forEach(x => { $('#' + x).hidden = x !== t; $(`[data-tab=${x}]`).setAttribute('aria-pressed', x === t); }); };
    $('.tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) tab(b.dataset.tab); });

    function draw() {
        const a = me.address || {}, place = [a.street, [a.city, [a.state, a.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).map(esc).join('<br>');
        $('#who').textContent = (me.name || '').split(' ')[0] || 'you';
        $('#kv').innerHTML = [['Name', esc(me.name)], ['Email', esc(me.email)], ['Phone', esc(me.phone) || 'Not added yet'], ['Ships to', place || 'Not added yet']].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
        const day = d => new Date(d).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
        $('#orders').innerHTML = (me.orders || []).map(o => `<article class="order"><div class="order-h"><span>${esc(o.orderId)}</span><span>${day(o.date)}</span><span>${esc(o.status)}</span><span>${money(o.total)}</span></div>${o.tracking ? `<p class="order-t">${esc(o.carrier || 'Tracking number')} <b>${esc(o.tracking)}</b>${H.trackUrl(o.carrier, o.tracking) ? ` <a href="${esc(H.trackUrl(o.carrier, o.tracking))}" target="_blank" rel="noopener">Track it</a>` : ''}</p>` : ''}${o.items.map(i => { const p = H.findProduct(i); return `<div class="order-i">${p ? H.picture(p, i.scent, { alt: '' }) : '<span class="pic"></span>'}<div><b>${esc(i.scent || i.name)}</b><span>${esc(i.scent ? i.name + ', ' : '')}${i.qty > 1 ? i.qty + ' of these' : 'one'}</span></div><b>${money(i.price * i.qty)}</b></div>`; }).join('')}</article>`).join('')
            || '<p class="lead">No orders yet. When you place one, it shows up here.</p><p style="margin-top:18px"><a class="btn" href="shop.html">Shop everything</a></p>';
        screen('dash');
    }
    function submit(id, run) {
        const f = $('#' + id);
        f.addEventListener('submit', async e => {
            e.preventDefault();
            const err = $('.err', f), b = $('button.btn', f), label = b.textContent, d = Object.fromEntries(new FormData(f)), { street, city, state, zip, ...rest } = d;
            err.hidden = true; b.disabled = true; b.textContent = 'One second';
            try { await run(street === undefined ? rest : { ...rest, address: { street, city, state, zip } }, f); } catch (x) { err.textContent = x.message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : x.message; err.hidden = false; }
            b.disabled = false; b.textContent = label;
        });
    }
    const enter = async (path, body, f) => { const r = await call(path, body); keep(r.token, r.customer.email); me = r.customer; f.reset(); draw(); scrollTo(0, 0); };
    submit('login', (d, f) => enter('login', d, f));
    submit('register', (d, f) => enter('register', d, f));
    const editing = on => { $('#profile').hidden = !on; $('#kv').hidden = $('#edit').hidden = on; };
    submit('profile', async d => { me = (await call('update', d)).customer; keep(null, me.email); editing(false); draw(); H.toast('Saved'); });
    $('#edit').onclick = () => { const f = $('#profile'), a = me.address || {}; ['name', 'email', 'phone'].forEach(k => { f.elements[k].value = me[k] || ''; }); ['street', 'city', 'state', 'zip'].forEach(k => { f.elements[k].value = a[k] || ''; }); editing(true); f.elements.name.focus(); };
    $('#cancel').onclick = () => editing(false);
    $('#out').onclick = () => { try { localStorage.removeItem(KEY); localStorage.removeItem('herbanCustomerEmail'); } catch (e) { /* private mode */ } me = null; tab('login'); screen('auth'); };
    document.addEventListener('herban:config', () => { if (me) draw(); });

    if (!token()) screen('auth');
    else call('profile').then(r => { me = r.customer; draw(); }).catch(() => screen('auth'));
})();
