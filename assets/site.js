/**
 * Everything the pages share: loading what Kiara saved, the bag and checkout, product sheets,
 * the menu, forms, the email popup and Aura chat.
 */
(function () {
    'use strict';
    const H = window.HERBAN, { esc, money } = H;
    const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); } catch (e) { /* private mode */ } } };
    const X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
    const cfg = () => H.config || {};
    const onHome = /(^|\/)(index\.html)?$/.test(location.pathname);

    H.toast = msg => {
        let t = $('.toast');
        if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); t.offsetWidth; }
        t.textContent = msg; t.classList.add('on');
        clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('on'), 3200);
    };
    /** A dialog that closes on the X, on the backdrop, and on Escape. */
    function makeDialog(cls, label) {
        const d = document.createElement('dialog');
        d.className = cls; d.setAttribute('aria-label', label);
        d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
        d.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
        d.open_ = () => { if (!d.open) d.showModal(); document.documentElement.style.overflow = 'hidden'; };
        document.body.append(d);
        return d;
    }

    /* ---------- the bag ---------- */
    const KEY = 'herbanCart';
    const bag = H.bag = { items: store.get(KEY, []) };
    if (!Array.isArray(bag.items)) bag.items = [];
    const count = () => bag.items.reduce((n, i) => n + i.qty, 0);
    const freeAt = () => Number((cfg().stripe || {}).freeShippingThreshold) || 65;
    H.shipping = () => { const s = cfg().stripe || {}; return { flat: s.shippingFlatRate == null ? 5.99 : Number(s.shippingFlatRate), free: freeAt() }; };
    let drawer;
    const save = () => { store.set(KEY, bag.items); badge(); document.dispatchEvent(new CustomEvent('herban:bag')); };
    function badge() { $$('.bag-n').forEach(n => { n.textContent = n.dataset.n = count(); }); }
    /** Keep names, prices and pictures in step with the admin, even for bags filled last week. */
    function refresh() {
        if (!H.products().length) return;
        bag.items.forEach(i => { const p = H.findProduct(i); i.gone = !H.canBuy(p); if (p) { i.pid = p.id; i.price = p.price; i.name = p.name; i.type = p.type; i.image = H.productImage(p, i.scent); } });
        save();
    }
    function draw() {
        if (!drawer) drawer = makeDialog('drawer bag', 'Your bag');
        const total = bag.items.reduce((s, i) => s + (i.gone ? 0 : i.price * i.qty), 0), left = freeAt() - total;
        drawer.innerHTML = `<div class="bag-head"><h2>Your bag</h2><button class="x" data-close aria-label="Close bag">${X}</button></div>` + (bag.items.length ? `
            <div class="meter" style="--p:${Math.min(1, total / freeAt())}">${left > 0 ? `${money(Math.ceil(left * 100) / 100)} more for free shipping` : 'You have free shipping'}<i></i></div>
            <div class="bag-list">${bag.items.map((i, n) => { const p = H.findProduct(i); return `<div class="line">${p ? H.picture(p, i.scent, { alt: '' }) : '<span class="pic"></span>'}
                <div class="line-b"><b>${esc(p ? H.title(p) : i.name)}</b><span>${esc(i.scent && (!p || i.scent !== p.displayName) ? i.scent : p ? p.size : '')}</span>${i.gone ? '<span class="err">Sold out</span>' : `<div class="qty"><button data-step="-1" data-n="${n}" aria-label="One less">−</button><output>${i.qty}</output><button data-step="1" data-n="${n}" aria-label="One more">+</button></div>`}</div>
                <div class="line-r"><span>${i.gone ? '' : money(i.price * i.qty)}</span><button data-rm="${n}" aria-label="Remove ${esc(i.name)} ${esc(i.scent)}">Remove</button></div></div>`; }).join('')}</div>
            <div class="bag-foot"><div class="bag-sum"><span>Total</span><span>${money(total)}</span></div><p class="err" id="pay-err" role="alert" hidden></p><button class="btn wide" id="pay">Check out</button><p>Secure checkout with Stripe. Shipping is added there.</p></div>`
            : `<div class="bag-empty"><p class="lead">Nothing in here yet.</p><a class="btn" href="shop.html">Shop all</a></div>`);
        drawer.onclick = e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.step) { const i = bag.items[b.dataset.n]; i.qty = Math.min(99, i.qty + Number(b.dataset.step)); if (i.qty < 1) bag.items.splice(b.dataset.n, 1); save(); draw(); }
            if (b.dataset.rm) { bag.items.splice(b.dataset.rm, 1); save(); draw(); }
            if (b.id === 'pay') pay(b);
        };
    }
    H.openBag = () => { refresh(); draw(); drawer.open_(); };
    H.add = (p, scent = '', from = null, qty = 1) => {
        if (!H.canBuy(p)) return;
        scent = scent || (p.scents || [])[0] || '';
        const have = bag.items.find(i => i.pid === p.id && i.scent === scent);
        if (have) have.qty = Math.min(99, have.qty + qty);
        else bag.items.push({ id: Date.now(), pid: p.id, name: p.name, type: p.type, price: p.price, scent, image: H.productImage(p, scent), qty });
        save();
        fly(from, p, scent);
        H.toast(`${scent || H.title(p)} is in your bag`);
        if (drawer && drawer.open) draw();
    };
    /** The jar hops into the bag, so it is clear where it went. */
    function fly(from, p, scent) {
        const target = $('.top [data-bag]');
        if (!target) return;
        const done = () => { target.classList.remove('bump'); target.offsetWidth; target.classList.add('bump'); };
        const src = from && (from.closest('[data-pid],.prod,.tone,.result') || document).querySelector('.tin, .pic img');
        if (calm || !src || !src.animate) return done();
        $('.top').classList.remove('up');
        const a = src.getBoundingClientRect(), b = target.getBoundingClientRect(), el = document.createElement('div');
        el.className = 'fly'; el.append(src.cloneNode(true)); $('img', el).loading = 'eager'; $('img', el).alt = '';
        // A dialog sits above the page, so the flight has to start inside it.
        (from.closest('dialog') || document.body).append(el);
        const x0 = a.left + a.width / 2 - 60, y0 = a.top + a.height / 2 - 72, x1 = b.left + b.width / 2 - 60, y1 = Math.max(b.top, 10) + b.height / 2 - 72;
        el.animate([{ transform: `translate(${x0}px,${y0}px) scale(1.5)` }, { transform: `translate(${x0 + (x1 - x0) * .5}px,${Math.min(y0, y1) - 60}px) scale(.95) rotate(-14deg)`, offset: .5, easing: 'ease-in' }, { transform: `translate(${x1}px,${y1}px) scale(.12) rotate(10deg)`, opacity: .6 }], { duration: 640, easing: 'cubic-bezier(.3,.7,.4,1)' }).onfinish = () => { el.remove(); done(); };
    }
    async function pay(b) {
        const err = $('#pay-err'), label = b.textContent;
        err.hidden = true; b.disabled = true; b.textContent = 'Taking you to checkout';
        try {
            const headers = { 'Content-Type': 'application/json' }, t = store.get('herbanCustomerToken', null) || localStorage.getItem('herbanCustomerToken');
            if (t) headers.Authorization = 'Bearer ' + t;
            const res = await fetch('/api/create-checkout-session', { method: 'POST', headers, body: JSON.stringify({ items: bag.items.filter(i => !i.gone).map(({ gone, ...i }) => i), email: localStorage.getItem('herbanCustomerEmail') || '' }) });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.url) throw new Error(data.error || 'Checkout did not open. Please try again.');
            location.href = data.url;
        } catch (e) { err.textContent = e.message === 'Failed to fetch' ? 'No connection. Check your internet and try again.' : e.message; err.hidden = false; b.disabled = false; b.textContent = label; }
    }

    /* ---------- coming soon, and reviews ---------- */
    let forms = 0;
    /** An email box that remembers what the person is waiting for. It lands in the admin inbox. */
    H.tellMe = (what, id) => { const n = 'tell-' + (++forms); return `<form class="join" data-join="${esc(id)}" data-from="${esc('Tell me first: ' + what)}" data-wants="${esc(what)}" data-done="You’re first"><label class="vh" for="${n}">Email</label><input id="${n}" name="email" type="email" placeholder="Your email" autocomplete="email" required><button class="btn">Tell me first</button></form>`; };
    H.review = r => `<article class="review">${r.sample ? '<p class="mock">Sample, only in the test copy</p>' : ''}${r.stars ? H.stars(r.stars) : ''}${r.text ? `<blockquote>“${esc(r.text)}”</blockquote>` : ''}<p class="by"><b>${esc(r.name)}</b>${r.product ? `<span>${esc([r.product, r.scent].filter(Boolean).join(', '))}</span>` : ''}</p></article>`;

    /** Five stars to tap. */
    H.rateStars = legend => `<fieldset class="rate"><legend>${legend}</legend>${[1, 2, 3, 4, 5].map(n => `<label><input class="vh" type="radio" name="stars" value="${n}" required><svg viewBox="0 0 200 200" aria-hidden="true"><use href="assets/art.svg#star5"/></svg><span class="vh">${n} star${n > 1 ? 's' : ''}</span></label>`).join('')}</fieldset>`;
    let got;
    const allReviews = () => got || (got = fetch('/api/reviews').then(r => r.json()).then(d => d.reviews || []).catch(() => { got = null; return []; }));
    H.sendReview = async body => {
        const res = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => { throw new Error('No connection. Check your internet and try again.'); });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'That did not send. Please try again.');
    };

    /* ---------- product sheet: one item at a time, on white, with its own picture, stars and reviews ---------- */
    let sheet;
    H.openProduct = (id, scent) => {
        const p = H.products().find(x => x.id === Number(id));
        if (!p) return;
        const scents = p.scents || [], many = scents.length > 1;
        let pick = scents.includes(scent) ? scent : scents[0] || '';
        const name = () => (pick && !p.displayName ? pick : H.title(p)), line = () => [name() === H.title(p) ? '' : H.title(p), p.size].filter(Boolean).join(', ');
        sheet = sheet || makeDialog('sheet', 'Product');
        const { flat, free } = H.shipping();
        // this scent's own picture first, then the photos of the whole line
        const shots = () => { const own = H.photo(p, pick), all = [...H.photos(p), ...(p.gallery || [])].filter(x => x !== own); return [own || '', ...new Set(all)]; };
        sheet.innerHTML = `<button class="x" data-close aria-label="Close">${X}</button><div class="prod" data-id="${p.id}">
            <div class="prod-pic"></div>
            <div class="prod-b"><h2 data-name></h2><p class="price">${p.soon ? 'Coming soon' : money(p.price)}<small data-line></small></p>${p.soon ? '' : '<button class="to-rev" data-torev></button>'}<p>${esc(p.description)}</p>${p.inside ? `<p class="prod-note"><b>Inside:</b> ${esc(p.inside)}</p>` : ''}${p.packaging ? `<p class="prod-note">${esc(p.packaging)}</p>` : ''}
            ${many ? `<div class="chips" role="group" aria-label="Scent">${scents.map(s => `<button class="chip" style="--c:${H.color(p, s)}" data-scent="${esc(s)}" aria-pressed="${s === pick}">${esc(s)}</button>`).join('')}</div>` : ''}
            ${p.soon ? `<div class="prod-buy"><p class="prod-note">Be the first to know when it’s here.</p>${H.tellMe(H.title(p), 'soon-' + p.id)}</div>`
            : `<p class="prod-note">${money(flat)} flat shipping, free over ${money(free)}.</p>
            <div class="prod-buy">${p.soldOut ? '<button class="btn wide" disabled>Sold out</button>' : '<button class="btn wide" data-put>Add to bag</button>'}</div>`}</div>
            ${p.soon ? '' : `<section class="prod-rev" aria-label="Reviews"><div class="left"><h3>Reviews</h3><div data-score></div>
                <form class="rate-it">${H.rateStars('')}<div class="rest" hidden><label class="field">Your name<input name="name" autocomplete="given-name" required maxlength="60"></label><label class="field">Say more<small>You can leave this empty.</small><textarea name="text" rows="3" maxlength="1200"></textarea></label><label class="trap" aria-hidden="true">Leave this empty<input name="website" tabindex="-1" autocomplete="off"></label><p class="err" role="alert" hidden></p><button class="btn">Send it</button><p class="prod-note">We read every review before it goes up.</p></div></form></div><div class="rev-list" data-revs></div></section>`}</div>`;
        const pic = $('.prod-pic', sheet), form = $('.rate-it', sheet);
        const show = (n = 0) => {
            const list = shots(), src = list[n];
            pic.innerHTML = (n ? `<span class="pic pic-photo"><img src="${esc(src)}" alt="${esc(H.title(p))}, photo ${n + 1}"></span>` : (list[0] ? '' : H.mark(p, pick)) + H.picture(p, pick, { eager: true, plain: true })) + (list.length > 1 ? `<div class="thumbs">${list.map((x, i) => `<button data-shot="${i}" ${i === n ? 'aria-current="true"' : ''} aria-label="Photo ${i + 1}">${x ? `<img src="${esc(x.replace(/^(assets\/photos\/[\w-]+)\.webp$/, '$1-s.webp'))}" alt="">` : H.tin(p, pick)}</button>`).join('')}</div>` : '');
            if (!calm) $('.pic > *', pic).animate([{ transform: 'translateY(16px) rotate(-3deg)', opacity: .4 }, {}], { duration: 420, easing: 'cubic-bezier(.2,.7,.1,1)' });
        };
        /** Stars and reviews of the scent that is picked. Other scents of the same line come after, and say so. */
        const tell = () => {
            $('[data-name]', sheet).textContent = name(); $('[data-line]', sheet).textContent = line();
            if (p.soon) return;
            const r = H.rating(p, pick), n = r ? `${r.n} rating${r.n > 1 ? 's' : ''}` : '';
            $('[data-torev]', sheet).innerHTML = r ? `${H.stars(r.avg)}<u>${n}</u>` : `${H.stars(0)}<u>Rate it</u>`;
            $('[data-score]', sheet).innerHTML = r ? `<div class="score"><b>${r.avg.toFixed(1)}</b><div>${H.stars(r.avg)}<small>${n}</small></div></div>` : '<p>Nobody has rated this one yet.</p>';
            const ask = $('.rate legend', form); if (ask) ask.textContent = `Tried ${name()}? Tap a star.`;
            const now = pick;
            allReviews().then(all => {
                const box = $('[data-revs]', sheet); if (!box || now !== pick || $('.prod', sheet).dataset.id !== String(p.id)) return;
                const mine = all.filter(x => (x.pid ? x.pid === p.id : x.product === H.title(p) || x.product === p.name)), own = mine.filter(x => !many || x.scent === pick), rest = mine.filter(x => !own.includes(x) && x.text);
                box.innerHTML = own.slice(0, 12).map(x => H.review({ ...x, product: '' })).join('') + (rest.length ? `<p>Other ${esc(H.title(p))} scents</p>` + rest.slice(0, 6).map(x => H.review({ ...x, product: x.scent, scent: '' })).join('') : '');
            });
        };
        show(); tell();
        if (form) {
            form.onchange = e => { if (e.target.name === 'stars') $('.rest', form).hidden = false; };
            form.onsubmit = async e => {
                e.preventDefault();
                if (H.preview) return;
                const d = Object.fromEntries(new FormData(form)), b = $('.btn', form), err = $('.err', form);
                b.disabled = true; b.textContent = 'Sending'; err.hidden = true;
                try {
                    await H.sendReview({ ...d, pid: p.id, product: H.title(p), scent: many ? pick : '' });
                    form.outerHTML = `<div class="thanks" tabindex="-1">${H.cut('star5', 'Thank you')}<p>It goes up as soon as we’ve read it.</p></div>`;
                    $('.thanks', sheet).focus({ preventScroll: true });
                } catch (x) { err.textContent = x.message; err.hidden = false; b.disabled = false; b.textContent = 'Send it'; }
            };
        }
        sheet.onclick = e => {
            const b = e.target.closest('button');
            if (!b) return;
            if (b.dataset.scent) { pick = b.dataset.scent; $$('.chip', sheet).forEach(c => c.setAttribute('aria-pressed', c === b)); show(); tell(); }
            if (b.dataset.shot) { show(+b.dataset.shot); const t = $(`[data-shot="${b.dataset.shot}"]`, pic); t.focus({ preventScroll: true }); t.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
            if ('torev' in b.dataset) { const to = $('.prod-rev', sheet); sheet.scrollTo({ top: to.offsetTop - 10, behavior: calm ? 'auto' : 'smooth' }); const i = $('input[name=stars]', to); if (i && !H.rating(p, pick)) i.focus({ preventScroll: true }); }
            if ('put' in b.dataset) { H.add(p, pick, b); setTimeout(() => sheet.close(), calm ? 0 : 520); }
        };
        sheet.open_(); sheet.scrollTop = 0;
    };
    document.addEventListener('click', e => {
        if (H.preview) return;
        const add = e.target.closest('[data-add]'), view = e.target.closest('[data-view]');
        if (add) { const p = H.products().find(x => x.id === Number(add.dataset.add)); add.classList.add('done'); setTimeout(() => add.classList.remove('done'), 900); return H.add(p, add.dataset.scent, add); }
        if (view) { e.preventDefault(); return H.openProduct(view.dataset.view, view.dataset.scent); }
        if (e.target.closest('[data-bag]')) return H.openBag();
        if (e.target.closest('[data-chat]')) { e.preventDefault(); if (menu && menu.open) menu.close(); return openChat(); }
        if (e.target.closest('[data-menu]')) { e.preventDefault(); return openMenu(); }
    });

    /** A link to a homepage section that Kiara switched off would lead nowhere. */
    const hideDeadLinks = (r = document) => [['#every-shade', 'shades'], ['#quiz', 'scentQuiz'], ['#signature-scents', 'scents'], ['#atlanta-collection', 'scents'], ['#more-scents', 'moreScents'], ['shop.html#hair', 'hair'], ['shop.html#kids', 'kids'], ['shop.html#travel', 'travel'], ['shop.html#variety-packs', 'sets'], ['/reviews.html', 'reviewsPage'], ['reviews.html', 'reviewsPage']].forEach(([to, k]) => $$(`a[href$="${to}"]`, r).forEach(a => { a.hidden = (cfg().placements || {})[k] === false; }));

    /* ---------- menu ---------- */
    let menu;
    function openMenu() {
        if (!menu) {
            menu = makeDialog('drawer left menu', 'Menu');
            const men = H.products('men').length;
            menu.innerHTML = `<div class="menu-in"><button class="x" data-close aria-label="Close menu">${X}</button>
                <nav class="menu-big"><a href="shop.html">Shop</a><a href="shop.html#hair">Hair</a><a href="shop.html#kids">Kids</a><a href="reviews.html">Reviews</a><a href="ingredients.html">Ingredients</a><a href="about.html">Our story</a></nav>
                <nav class="menu-small"><a href="index.html#atlanta-collection">Atlanta Collection</a><a href="shop.html#body-glaze">Body Glaze</a><a href="shop.html#body-gloss">Body Gloss</a><a href="shop.html#variety-packs">Variety packs</a><a href="shop.html#travel">Travel sizes</a><a href="shop.html#raw">Herban Alchemy Raw</a>${men ? '<a href="shop.html#men">For him</a>' : ''}<a href="index.html#quiz">Scent quiz</a><a href="index.html#every-shade">Your shade</a><a href="journal.html">Journal</a><a href="account.html">Account and orders</a><a href="shipping-returns.html">Shipping and returns</a><a href="contact.html">Contact</a>${chatOn() ? '<button data-chat>Ask Aura</button>' : ''}</nav></div>`;
            menu.addEventListener('click', e => { if (e.target.closest('a')) menu.close(); });
            H.applyContent(menu);
        }
        hideDeadLinks(menu);
        menu.open_();
    }
    /* The header steps aside while you scroll down and comes back when you scroll up. */
    let lastY = scrollY;
    addEventListener('scroll', () => {
        const y = scrollY, top = $('.top'), chat = $('.chat-open');
        if (Math.abs(y - lastY) < 8 || H.preview) return;
        const down = y > lastY && y > 420;
        if (top) top.classList.toggle('up', down && !top.contains(document.activeElement));
        if (chat) chat.classList.toggle('up', down);
        lastY = y;
    }, { passive: true });

    /* ---------- what the admin controls ---------- */
    const ICONS = {
        instagram: '<path d="M7.0301.084c-1.2768.0602-2.1487.264-2.911.5634-.7888.3075-1.4575.72-2.1228 1.3877-.6652.6677-1.075 1.3368-1.3802 2.127-.2954.7638-.4956 1.6365-.552 2.914-.0564 1.2775-.0689 1.6882-.0626 4.947.0062 3.2586.0206 3.6671.0825 4.9473.061 1.2765.264 2.1482.5635 2.9107.308.7889.72 1.4573 1.388 2.1228.6679.6655 1.3365 1.0743 2.1285 1.38.7632.295 1.6361.4961 2.9134.552 1.2773.056 1.6884.069 4.9462.0627 3.2578-.0062 3.668-.0207 4.9478-.0814 1.28-.0607 2.147-.2652 2.9098-.5633.7889-.3086 1.4578-.72 2.1228-1.3881.665-.6682 1.0745-1.3378 1.3795-2.1284.2957-.7632.4966-1.636.552-2.9124.056-1.2809.0692-1.6898.063-4.948-.0063-3.2583-.021-3.6668-.0817-4.9465-.0607-1.2797-.264-2.1487-.5633-2.9117-.3084-.7889-.72-1.4568-1.3876-2.1228C21.2982 1.33 20.628.9208 19.8378.6165 19.074.321 18.2017.1197 16.9244.0645 15.6471.0093 15.236-.005 11.977.0014 8.718.0076 8.31.0215 7.0301.0839m.1402 21.6932c-1.17-.0509-1.8053-.2453-2.2287-.408-.5606-.216-.96-.4771-1.3819-.895-.422-.4178-.6811-.8186-.9-1.378-.1644-.4234-.3624-1.058-.4171-2.228-.0595-1.2645-.072-1.6442-.079-4.848-.007-3.2037.0053-3.583.0607-4.848.05-1.169.2456-1.805.408-2.2282.216-.5613.4762-.96.895-1.3816.4188-.4217.8184-.6814 1.3783-.9003.423-.1651 1.0575-.3614 2.227-.4171 1.2655-.06 1.6447-.072 4.848-.079 3.2033-.007 3.5835.005 4.8495.0608 1.169.0508 1.8053.2445 2.228.408.5608.216.96.4754 1.3816.895.4217.4194.6816.8176.9005 1.3787.1653.4217.3617 1.056.4169 2.2263.0602 1.2655.0739 1.645.0796 4.848.0058 3.203-.0055 3.5834-.061 4.848-.051 1.17-.245 1.8055-.408 2.2294-.216.5604-.4763.96-.8954 1.3814-.419.4215-.8181.6811-1.3783.9-.4224.1649-1.0577.3617-2.2262.4174-1.2656.0595-1.6448.072-4.8493.079-3.2045.007-3.5825-.006-4.848-.0608M16.953 5.5864A1.44 1.44 0 1 0 18.39 4.144a1.44 1.44 0 0 0-1.437 1.4424M5.8385 12.012c.0067 3.4032 2.7706 6.1557 6.173 6.1493 3.4026-.0065 6.157-2.7701 6.1506-6.1733-.0065-3.4032-2.771-6.1565-6.174-6.1498-3.403.0067-6.156 2.771-6.1496 6.1738M8 12.0077a4 4 0 1 1 4.008 3.9921A3.9996 3.9996 0 0 1 8 12.0077"/>',
        tiktok: '<path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>',
        facebook: '<path d="M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z"/>',
        youtube: '<path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>',
        pinterest: '<path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z"/>',
        twitter: '<path d="M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z"/>',
        amazon: '<path transform="translate(2.81 1.5) scale(0.04102)" d="M257.2 162.7c-48.7 1.8-169.5 15.5-169.5 117.5 0 109.5 138.3 114 183.5 43.2 6.5 10.2 35.4 37.5 45.3 46.8l56.8-56S341 288.9 341 261.4V114.3C341 89 316.5 32 228.7 32 140.7 32 94 87 94 136.3l73.5 6.8c16.3-49.5 54.2-49.5 54.2-49.5 40.7-.1 35.5 29.8 35.5 69.1zm0 86.8c0 80-84.2 68-84.2 17.2 0-47.2 50.5-56.7 84.2-57.8v40.6zm136 163.5c-7.7 10-70 67-174.5 67S34.2 408.5 9.7 379c-6.8-7.7 1-11.3 5.5-8.3C88.5 415.2 203 488.5 387.7 401c7.5-3.7 13.3 2 5.5 12zm39.8 2.2c-6.5 15.8-16 26.8-21.2 31-5.5 4.5-9.5 2.7-6.5-3.8s19.3-46.5 12.7-55c-6.5-8.3-37-4.3-48-3.2-10.8 1-13 2-14-.3-2.3-5.7 21.7-15.5 37.5-17.5 15.7-1.8 41-.8 46 5.7 3.7 5.1 0 27.1-6.5 43.1z"/>'
    };
    function fill() {
        const c = cfg(), b = c.banner || {}, bar = $('#bar');
        if (bar) {
            bar.hidden = b.enabled === false || !b.text;
            if (b.text) $('#banner-text').innerHTML = b.link ? `<a href="${esc(b.link)}">${esc(b.text)}</a>` : esc(b.text);
            if (b.bgColor) bar.style.background = b.bgColor;
            if (b.textColor) bar.style.color = b.textColor;
        }
        const s = (c.footer && c.footer.socials) || { instagram: 'https://www.instagram.com/herban_alchemynaturalskincare' };
        const names = { tiktok: 'TikTok', youtube: 'YouTube', twitter: 'X' };
        $$('.soc').forEach(el => { el.innerHTML = Object.entries(s).filter(([k, v]) => ICONS[k] && /^https?:\/\//.test(v || '')).map(([k, v]) => `<a href="${esc(v)}" target="_blank" rel="noopener" aria-label="${names[k] || k[0].toUpperCase() + k.slice(1)}"><svg viewBox="0 0 24 24">${ICONS[k]}</svg></a>`).join(''); });
        hideDeadLinks();
        $$('[data-ship]').forEach(el => { const { flat, free } = H.shipping(); el.textContent = el.dataset.ship === 'free' ? money(free) : money(flat); });
        if (c.preview && !$('.flag')) document.body.insertAdjacentHTML('beforeend', '<p class="flag">Preview copy. The live store is not affected.</p>');
        refresh(); badge(); chatButton();
    }
    document.addEventListener('herban:config', fill);

    /* ---------- forms: signups and messages land in the admin inbox ---------- */
    const send = body => fetch('/api/leads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async r => { if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || ''); });
    document.addEventListener('submit', async e => {
        const f = e.target.closest('[data-join],[data-message]');
        if (!f || H.preview) return;
        e.preventDefault();
        const b = $('button[type=submit],button:not([type])', f), label = b.textContent, d = new FormData(f);
        b.disabled = true; b.textContent = 'Sending';
        try {
            if ('join' in f.dataset) { await send({ email: d.get('email'), variantId: f.dataset.join || 'footer', variantTitle: f.dataset.from || 'Footer signup', wants: f.dataset.wants || '' }); store.set('herbanLaunchDismissed', '1'); }
            else await send({ email: d.get('email'), name: d.get('name'), subject: d.get('subject'), message: d.get('message'), variantId: 'message', variantTitle: 'Contact form' });
            f.reset(); b.textContent = f.dataset.done || 'You’re in'; b.classList.add('done');
            f.dispatchEvent(new CustomEvent('sent', { bubbles: true }));
            setTimeout(() => { b.disabled = false; b.textContent = label; b.classList.remove('done'); }, 4000);
        } catch (x) { b.disabled = false; b.textContent = label; H.toast('That did not send. Please try again.'); }
    });

    /* ---------- email popup ---------- */
    H.POPUPS = [{ id: 'list', enabled: true, title: 'Get first dibs', description: 'New scents hit the email list first.', buttonText: 'Join', ctaText: '' }];
    function popup() {
        const list = (cfg().popups || H.POPUPS).filter(p => p.enabled !== false && p.title);
        if (!list.length || H.preview || localStorage.getItem('herbanLaunchDismissed') || $('.pop') || count() || $('dialog[open]')) return;
        const n = Number(localStorage.getItem('herbanPopupIndex')) || 0, p = list[n % list.length];
        store.set('herbanPopupIndex', String(n + 1));
        const el = document.createElement('section');
        el.className = 'pop'; el.setAttribute('aria-label', 'Email list');
        el.innerHTML = `<button class="x" aria-label="No thanks">${X}</button><h2>${esc(p.title)}</h2><p>${esc(p.description)}</p><form class="join" data-join="${esc(p.id)}" data-from="${esc(p.title)}" data-done="Done"><label class="vh" for="pop-e">Email</label><input id="pop-e" name="email" type="email" placeholder="Your email" autocomplete="email" required><button class="btn">${esc(p.buttonText || 'Join')}</button></form>${p.ctaText ? `<a class="lnk" href="shop.html">${esc(p.ctaText)}</a>` : ''}`;
        document.body.append(el); el.offsetWidth; el.classList.add('on');
        const close = () => { el.classList.remove('on'); store.set('herbanLaunchDismissed', '1'); setTimeout(() => el.remove(), 600); };
        $('.x', el).onclick = close; el.addEventListener('sent', () => setTimeout(close, 1600));
        if ($('.foot')) new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); close(); } }).observe($('.foot'));
    }
    if (onHome) { // late on the page, and never on top of a quiz in progress
        const far = () => { if (scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight) > .72 && !$('.quiz-back')) { removeEventListener('scroll', far); popup(); } };
        addEventListener('scroll', far, { passive: true });
    }

    /* ---------- Aura ---------- */
    const chatOn = () => { const c = cfg().chatbot; return !!c && c.enabled !== false; };
    let chat;
    function chatButton() {
        let b = $('.chat-open');
        if (!chatOn() || H.preview) { if (b) b.remove(); return; }
        if (b) return;
        b = document.createElement('button');
        b.className = 'chat-open'; b.dataset.chat = ''; b.setAttribute('aria-label', `Ask ${cfg().chatbot.name || 'Aura'}`);
        b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H11l-5 4.500V16H4z"/></svg>';
        document.body.append(b);
    }
    function openChat() {
        const c = cfg().chatbot || {}, name = c.name || 'Aura';
        let past = []; try { past = JSON.parse(sessionStorage.getItem('herbanChatHistory')) || []; } catch (e) { /* new chat */ }
        const text = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/\n+/g, '<br>');
        const say = (who, s) => { const el = document.createElement('div'); el.className = 'say' + (who === 'user' ? ' me' : ''); el.innerHTML = text(s); $('.chat-log', chat).append(el); el.scrollIntoView({ block: 'end' }); return el; };
        if (!chat) {
            chat = makeDialog('drawer chat', `Ask ${name}`);
            chat.innerHTML = `<div class="chat-head"><div><h2>Ask ${esc(name)}</h2><p>Our AI skincare helper</p></div><button class="x" data-close aria-label="Close chat">${X}</button></div><div class="chat-log" aria-live="polite"></div><form><label class="vh" for="chat-q">Your question</label><input id="chat-q" autocomplete="off" placeholder="Ask about scents or dry skin" required><button class="btn">Send</button></form>`;
            say('assistant', c.greeting || `Hi, I'm ${name}. What can I help you find?`);
            past.forEach(m => say(m.role, m.content));
            $('form', chat).onsubmit = async e => {
                e.preventDefault();
                const q = $('#chat-q', chat), msg = q.value.trim(), btn = $('form button', chat);
                if (!msg) return;
                q.value = ''; say('user', msg); btn.disabled = true;
                const wait = say('assistant', 'One second');
                try {
                    const res = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg, history: past }) }), data = await res.json();
                    if (!res.ok) throw new Error();
                    wait.innerHTML = text(data.reply); past.push({ role: 'user', content: msg }, { role: 'assistant', content: data.reply }); sessionStorage.setItem('herbanChatHistory', JSON.stringify(past.slice(-20)));
                } catch (x) { wait.innerHTML = `${esc(name)} can’t answer right now. <a href="contact.html">Send us a message</a> and we’ll write back.`; }
                btn.disabled = false; wait.scrollIntoView({ block: 'end' });
            };
        }
        chat.open_();
        $('#chat-q', chat).focus();
    }
    H.openChat = openChat;

    /* ---------- touch it and it turns to gold, from where your finger landed ---------- */
    H.aim = (el, e) => { const r = el.getBoundingClientRect(); el.style.setProperty('--x', e.clientX ? (e.clientX - r.left) / r.width * 100 + '%' : '50%'); el.style.setProperty('--y', e.clientY ? (e.clientY - r.top) / r.height * 100 + '%' : '0%'); };
    const lid = (el, on) => { const b = $('.lid-b', el); if (b) { el.classList.toggle('on', on); b.setAttribute('aria-expanded', on); } }; // tiles that are only links stay as they are
    document.addEventListener('click', e => {
        const c = e.target.closest('button.cell'), l = e.target.closest('.lid-b');
        if (H.preview) return;
        if (c) { H.aim(c, e); c.setAttribute('aria-pressed', c.getAttribute('aria-pressed') !== 'true'); c.dispatchEvent(new CustomEvent('gold', { bubbles: true })); }
        if (l) { const el = l.parentElement, on = !el.classList.contains('on'); H.aim(el, e); $$('.lid.on').forEach(x => lid(x, false)); lid(el, on); }
    });
    { const el = location.hash.length > 1 && document.getElementById(location.hash.slice(1)); if (el && el.matches('.lid')) lid(el, true); } // a link to one ingredient opens it
    // Kiara can only edit words she can see, so in her editor every lid is open.
    document.addEventListener('herban:config', () => { if (H.preview) $$('.lid').forEach(x => lid(x, true)); });

    /* ---------- cut pictures arrive whole and open to show their word ---------- */
    const seen = calm ? null : new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('shut'); seen.unobserve(e.target); } }), { rootMargin: '0px 0px -16% 0px', threshold: .35 });
    H.openCuts = (r = document) => { if (seen && !H.preview) $$('.cut:not(.met)', r).forEach(c => { c.classList.add('met', 'shut'); seen.observe(c); }); };
    H.openCuts();
    document.addEventListener('herban:config', () => { if (H.preview) $$('.shut').forEach(c => c.classList.remove('shut')); });

    /* ---------- the H goes quiet as HERBAN scrolls into view ---------- */
    const herban = $('#herban');
    if (herban) {
        const hush = () => { const r = herban.getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) herban.style.setProperty('--hush', Math.max(0, Math.min(1, (innerHeight * .74 - r.top) / (innerHeight * .34))).toFixed(3)); };
        if (calm) herban.style.setProperty('--hush', 1); else { addEventListener('scroll', hush, { passive: true }); hush(); }
    }

    /* ---------- the footer logo opens as you reach it ---------- */
    const ha = $('.ha');
    if (ha && !calm) {
        const move = () => { const r = ha.getBoundingClientRect(); if (r.top < innerHeight && !H.preview) ha.style.setProperty('--open', Math.max(0, Math.min(1, (innerHeight - r.top) / Math.min(innerHeight * .62, 420) - .18)).toFixed(3)); };
        addEventListener('scroll', move, { passive: true }); move();
    }

    /* ---------- start ---------- */
    badge();
    fetch('/api/config').then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(c => H.setConfig(c)).catch(e => { console.warn('Could not load the store settings.', e); H.failed(); }).then(() => {
        const q = new URLSearchParams(location.search);
        if (q.get('cart_open') === 'true') H.openBag();
        if (location.hash === '#chat' && chatOn()) openChat();
    });
})();
