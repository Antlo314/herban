(function () {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const { esc, money, isStockImage } = HERBAN;
    HERBAN.preview = true;
    const clone = o => JSON.parse(JSON.stringify(o));
    const view = $('#view');
    let token = sessionStorage.getItem('herbanAdminToken') || '';
    let cfg = null, saved = null, notes = new Set(), inbox = null, orders = null, reviews = null, showing = 'new';
    const isTest = () => token === 'test-admin'; // the preview copy's way in, with made-up orders and messages
    let wantsTest = new URLSearchParams(location.search).has('test');

    /** Category names as she has them now. The oils are a shelf inside the raw category. */
    const kind = k => HERBAN.kind(k), cats = () => ({ glaze: kind('glaze'), limited: 'Atlanta limited edition', oil: kind('oil'), hair: kind('hair'), kids: kind('kids'), sets: kind('sets'), travel: kind('travel'), men: kind('men'), raw: kind('raw'), carrier: `${kind('raw')}: ${kind('carrier')}` });
    const TABS = ['hair', 'kids', 'sets', 'travel']; // categories that can also show products from another one, and that she can hide
    const TYPES = { glaze: 'butter', limited: 'butter', oil: 'oil', men: 'men_glaze', raw: 'raw', carrier: 'carrier_oil', hair: 'oil', kids: 'butter', sets: 'butter', travel: 'butter' };
    const PAGES = { index: 'Home', shop: 'Shop', about: 'About', ingredients: 'Ingredients', reviews: 'Reviews', journal: 'Journal', contact: 'Contact', 'shipping-returns': 'Shipping & returns' };
    const POPUPS = [
        { id: 'list', enabled: true, title: 'Get first dibs', description: 'New scents hit the email list first.', buttonText: 'Join', ctaText: '' },
        { id: 'discount', enabled: false, title: '15% off your first order', description: 'Join the list and we’ll send you a code.', buttonText: 'Send my code', ctaText: '' }
    ];
    const SPOTS = [ // [name, where it is, what suits it, the picture there now]
        ['hero', 'Top of your homepage', 'Skin works best here. A tall photo.', 'assets/photos/leg.webp', '#c5f716'],
        ['wall-glaze', 'Homepage, Body Glaze', 'The big one. A tall photo.', 'assets/photos/glaze-s.webp'],
        ['wall-gloss', 'Homepage, Body Gloss', 'A tall photo.', 'assets/photos/shoulders-s.webp'],
        ['wall-kids', 'Homepage, Kids', 'A tall photo.', 'assets/photos/brown-baby-s.webp'],
        ['wall-sets', 'Homepage, Variety packs', 'A tall photo.', 'assets/photos/duo-yellow-s.webp'],
        ['howto', 'Homepage, next to the gold', 'Someone putting it on.', 'assets/photos/thigh-s.webp'],
        ['story', 'Homepage, next to “The H is silent”', 'A wide photo.', 'assets/photos/couch-s.webp'],
        ['about', 'Our story, first photo', 'A square photo.', 'assets/photos/duo-orange-s.webp'],
        ['about-2', 'Our story, second photo', 'A square photo.', 'assets/photos/robe-s.webp']
    ];
    const THEME = { primaryColor: '#000000', accentColor: '#FC7ABA', backgroundColor: '#FFFFFF', textColor: '#000000', fontPairing: 'signature' };
    const CARRIERS = ['USPS', 'UPS', 'FedEx', 'DHL', 'Other'], COUNTRIES = { CA: 'Canada', GB: 'United Kingdom' };
    const SECTIONS = [
        ['orders', 'Orders', 'Who paid, what to pack and where it goes'],
        ['edit', 'Edit your pages', 'Tap any words or picture on your site and change it'],
        ['products', 'Products', 'Prices, photos, scents, sold out, add or remove'],
        ['photos', 'Photos', 'Swap the pictures on your pages and products'],
        ['ingredients', 'Ingredients', 'What goes in your products. Add, change or remove'],
        ['reviews', 'Reviews', 'Read new ones and choose which show'],
        ['contact', 'Contact info', 'Email, phone, address, hours, social links'],
        ['shades', 'Complexion chart', 'Skin tones shown on your homepage'],
        ['banner', 'Banner and popups', 'Top message and the welcome popups'],
        ['layout', 'Categories and sections', 'Rename your shop categories, or hide parts of the site'],
        ['look', 'Colors and fonts', 'Button color, main color and lettering'],
        ['inbox', 'Inbox', 'Customer messages and email signups'],
        ['undo', 'Undo and history', 'Bring back a deleted product or an earlier version'],
        ['more', 'Payments, chat and login', 'Stripe, Aura chat, photo studio, password']
    ];

    /* ---------- helpers ---------- */
    let toastTimer;
    function toast(msg, bad) {
        const t = $('#toast');
        t.textContent = msg;
        t.className = 'toast on' + (bad ? ' bad' : '');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 2600);
    }
    async function api(path, opts = {}) {
        let res;
        try {
            res = await fetch('/api/' + path, { ...opts, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: opts.body ? JSON.stringify(opts.body) : undefined });
        } catch (e) { throw new Error('No connection. Check your internet and try again.'); }
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 || res.status === 403) { signOut(); throw new Error('Please sign in again. Your unsaved changes are still here.'); }
        if (!res.ok) throw new Error(data.error || (res.status === 413 ? 'That photo is too large.' : 'Something went wrong. Please try again.'));
        return data;
    }
    const isDirty = () => cfg && JSON.stringify(cfg) !== saved;
    function changed(note) {
        if (note) notes.add(note);
        $('#savebar').hidden = !isDirty();
        $('#save-label').textContent = 'Not on the site yet';
    }
    async function save() {
        const b = $('#save');
        b.disabled = true; b.textContent = 'Saving…';
        try {
            const r = await api('config', { method: 'POST', body: { ...cfg, savedNote: [...notes].join(', ') || 'Changes' } });
            // Read it back, so "saved" always means the site really has it.
            const fresh = await api('admin/config');
            if (fresh.rev < r.rev) throw new Error('Saved, but the site has not picked it up yet. Give it a minute, then check your site.');
            cfg = fresh; saved = JSON.stringify(cfg); notes.clear();
            HERBAN.config = cfg;
            changed();
            toast('Saved. Your site is updated.');
            if (location.hash !== '#edit') render();
        } catch (e) { toast(e.message, true); }
        b.disabled = false; b.textContent = 'Save to site';
    }
    $('#save').onclick = save;
    $('#discard').onclick = () => {
        if (!confirm('Undo everything you changed since your last save?')) return;
        cfg = JSON.parse(saved); HERBAN.config = cfg; notes.clear(); changed(); render();
    };
    addEventListener('beforeunload', e => { if (isDirty()) e.preventDefault(); });

    /** Phone photos are too big to send as they are, so shrink them first. */
    async function shrink(file) {
        const url = URL.createObjectURL(file);
        try {
            const img = new Image();
            img.src = url;
            await img.decode().catch(() => { throw new Error('This phone could not open that picture. Try a JPG or a screenshot of it.'); });
            const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
            const c = document.createElement('canvas');
            c.width = Math.round(img.naturalWidth * scale); c.height = Math.round(img.naturalHeight * scale);
            const x = c.getContext('2d');
            x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
            x.drawImage(img, 0, 0, c.width, c.height);
            return c.toDataURL('image/jpeg', 0.87);
        } finally { URL.revokeObjectURL(url); }
    }
    async function upload(files) {
        const urls = [];
        for (const [i, f] of [...files].entries()) {
            toast(files.length > 1 ? `Uploading photo ${i + 1} of ${files.length}…` : 'Uploading photo…');
            urls.push((await api('upload', { method: 'POST', body: { filename: f.name, base64Data: await shrink(f) } })).url);
        }
        return urls;
    }
    const fileBtn = (label, attrs = '', cls = '') => `<label class="btn file ${cls}">${label}<input type="file" accept="image/*" aria-label="${esc(label)}" ${attrs}></label>`;
    async function takeFiles(input, done) {
        const files = [...input.files];
        input.value = '';
        if (!files.length) return;
        try { done(await upload(files)); toast('Photo added. Tap Save to put it on the site.'); } catch (e) { toast(e.message, true); }
    }
    const head = (title, help, extra = '') => `<div class="head"><a class="back" href="#home">‹ All sections</a><div class="row between"><h1>${title}</h1>${extra}</div><p class="muted">${help}</p></div>`;
    const sw = (label, on, attrs, help = '') => `<label class="switch"><span>${label}${help ? `<small>${help}</small>` : ''}</span><input type="checkbox" ${on ? 'checked' : ''} ${attrs}></label>`;
    const title = p => p.displayName || p.name;
    /* An item is one thing on the shelf: a single scent, or a product that comes in one kind. */
    const kinds = p => ((p.scents || []).length > 1 ? p.scents : ['']);
    const itemPhoto = (p, s) => HERBAN.photo(p, s || (p.scents || [])[0]);
    /** Puts a photo on one item, and only that one. */
    function setPhoto(p, s, url) {
        if (s) { p.scentImages = { ...p.scentImages }; if (url) p.scentImages[s] = url; else delete p.scentImages[s]; return; }
        const only = (p.scents || [])[0]; if (only && p.scentImages) delete p.scentImages[only];
        p.images = [url, ...HERBAN.photos(p).slice(1)]; p.image = url;
    }
    const tagsOf = p => (p.soon ? '<span class="tag">Coming soon</span>' : p.hidden ? '<span class="tag bad">Hidden</span>' : '') + (p.soldOut ? '<span class="tag bad">Sold out</span>' : '');
    function unit(p, s) {
        const name = s || title(p), mine = itemPhoto(p, s);
        return `<div class="unit" data-unit="${esc(JSON.stringify([p.id, s]))}"><button class="unit-pic" data-open aria-label="Edit ${esc(name)}">${HERBAN.picture(p, s || (p.scents || [])[0], { alt: '', plain: true })}</button>
            <div class="unit-b"><b>${esc(name)}</b>${s ? '' : `<span class="muted">${p.soon ? '' : money(p.price) + ', '}${esc(p.size)}</span>${tagsOf(p)}`}${mine ? '' : '<span class="tag">Needs its photo</span>'}</div>
            <div class="unit-f">${fileBtn(mine ? 'Change photo' : 'Add photo', `data-up title="${esc(name)}"`, 'small')}<button class="btn small" data-open>Edit</button></div></div>`;
    }
    const units = list => `<div class="units">${list.map(([p, s]) => unit(p, s)).join('')}</div>`;
    /** Taps on the item cards, for the Products and Photos screens. */
    function wireUnits() {
        const at = el => { const [id, s] = JSON.parse(el.dataset.unit); return [cfg.products.find(p => p.id === id), s]; };
        view.onchange = e => {
            const box = 'up' in e.target.dataset && e.target.closest('.unit'); if (!box) return;
            const [p, s] = at(box);
            takeFiles(e.target, ([url]) => { setPhoto(p, s, url); changed('Photo of ' + (s || title(p))); if (box.isConnected) box.outerHTML = unit(p, s); });
        };
        view.onclick = e => { const box = e.target.closest('[data-open]') && e.target.closest('.unit'); if (box) openItem(...at(box)); };
        view.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => editProduct(Number(b.dataset.id)); });
    }
    const openItem = (p, s) => (s && kinds(p).includes(s) ? editScent(p, s) : editProduct(p.id));

    function sheet(html) {
        const s = $('#sheet');
        s.hidden = false;
        document.body.style.overflow = 'hidden';
        const card = $('.sheet-card', s);
        card.innerHTML = html;
        card.scrollTop = 0;
        card.querySelectorAll('[data-close]').forEach(b => { b.onclick = closeSheet; });
        $('button,input', card)?.focus({ preventScroll: true });
        return card;
    }
    function closeSheet() { $('#sheet').hidden = true; document.body.style.overflow = ''; }
    addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

    /* ---------- screens ---------- */
    const screens = {
        home() {
            const items = cfg.products.filter(p => !p.hidden || p.soon).flatMap(p => kinds(p).map(s => [p, s])), waiting = items.filter(([p, s]) => !itemPhoto(p, s)).length;
            const info = {
                products: `${items.length} items` + (waiting ? `, ${waiting} need their own photo` : ''),
                contact: [cfg.contact.email, cfg.contact.phone || 'no phone yet'].filter(Boolean).join(', ')
            };
            view.innerHTML = `${isTest() ? '<p class="note">This is the test admin. The orders and messages are made up, and nothing here touches the live store. Try anything you like.</p>' : cfg.preview ? '<p class="note">This is the preview copy. Try anything you like. Nothing here touches your live store.</p>' : ''}<h1>What do you want to do?</h1><div class="menu">${SECTIONS.map(([id, t, d], i) => `<a href="#${id}" class="${i < 2 ? 'lead' : ''}"><b>${t}</b><span>${esc(info[id] || d)}</span><i>›</i></a>`).join('')}</div>
            <div class="row" style="margin-top:22px"><button class="btn" id="out">Sign out</button>${isTest() ? '<button class="btn" id="over">Start over</button>' : ''}</div>`;
            const count = () => { const el = $('.menu a[href="#orders"] span'); if (el && orders) el.textContent = toShip() ? `${toShip()} to ship` : orders.list.length ? 'All caught up' : 'No orders yet'; };
            count();
            const unread = () => { const el = $('.menu a[href="#reviews"] span'), n = reviews && reviews.filter(r => r.status === 'new').length; if (el && reviews) el.textContent = n ? `${n} new to read` : reviews.length ? 'All read' : 'None yet'; };
            unread(); loadReviews().then(unread).catch(() => { /* the Reviews page explains it */ });
            if (!orders || Date.now() - orders.at > 60000) loadOrders().then(count).catch(() => { /* the Orders page explains it */ });
            if (isTest()) $('#over').onclick = async () => {
                if (!confirm('Put the test copy back to how the live store is now?')) return;
                try { await api('admin/start-over', { method: 'POST' }); orders = reviews = null; await load(); toast('Done. The test copy matches the live store again.'); } catch (e) { toast(e.message, true); }
            };
            $('#out').onclick = () => { if (!isDirty() || confirm('You have unsaved changes. Sign out anyway?')) { cfg = null; signOut(); } };
        },

        async orders() {
            view.innerHTML = head('Orders', 'Everyone who paid, newest first.') + '<p class="muted">Loading your orders…</p>';
            try { await loadOrders(); } catch (e) {
                if (location.hash !== '#orders') return;
                view.innerHTML = head('Orders', 'Everyone who paid, newest first.') + `<div class="card stack"><p>${esc(e.message)}</p><div><button class="btn primary" id="again">Try again</button></div></div>`;
                $('#again').onclick = () => screens.orders();
                return;
            }
            if (location.hash === '#orders') drawOrders();
        },

        edit() {
            view.innerHTML = head('Edit your pages', 'Tap any words to type over them. Tap a picture to swap it.') + `
            <div class="editor-bar"><label>Page<select id="page">${Object.entries(PAGES).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
            <div class="row" id="tools"><span class="muted">Tap something below to start.</span></div></div>
            <iframe class="frame" id="frame" title="Your site"></iframe>`;
            const frame = $('#frame');
            const open = p => { frame.src = p + '.html'; };
            $('#page').onchange = e => open(e.target.value);
            frame.onload = () => wireEditor(frame);
            open('index');
        },

        products() {
            const groups = Object.entries(cats()).map(([k, label]) => [esc(label), cfg.products.filter(p => p.category === k)]).filter(g => g[1].length);
            const other = cfg.products.filter(p => !cats()[p.category]);
            if (other.length) groups.push(['Other', other]);
            const line = p => `<div class="card line-bar"><div><b>${esc(title(p))}</b><span class="muted">${p.soon ? '' : money(p.price) + ', '}${esc(p.size)}, ${p.scents.length} scents</span>${tagsOf(p)}</div><button class="btn" data-id="${p.id}">Price, size and words</button></div>`;
            view.innerHTML = head('Products', 'Every item has its own picture. Changing one never changes another.', '<button class="btn primary" id="add">Add product</button>') +
                groups.map(([label, list]) => { const one = list.filter(p => kinds(p).length < 2); return `<h2 class="group">${label}</h2>${list.filter(p => kinds(p).length > 1).map(p => line(p) + units(kinds(p).map(s => [p, s]))).join('')}${one.length ? units(one.map(p => [p, ''])) : ''}`; }).join('');
            wireUnits();
            $('#add').onclick = () => editProduct(null);
        },

        photos() {
            const all = cfg.products.filter(p => !p.hidden || p.soon).flatMap(p => kinds(p).map(s => [p, s])), left = all.filter(([p, s]) => !itemPhoto(p, s)).length;
            view.innerHTML = head('Photos', 'These are the pictures on your site now. Tap one to put yours there instead.') + `
            <h2 class="group">On your pages</h2><div class="photos">${SPOTS.map(([k, label, help, blank, back]) => { const mine = cfg.siteImages[k]; return `<div class="photo"><span class="pic pic-photo" style="--c:${back || 'var(--pink)'}"><img src="${esc(mine || blank)}" alt="${esc(label)}"></span><div><b>${esc(label)}</b><span class="muted">${esc(help)}</span>
            ${fileBtn('Change photo', `data-spot="${k}"`)}${mine ? `<button class="btn" data-reset="${k}">Go back to the first one</button>` : ''}</div></div>`; }).join('')}</div>
            <h2 class="group">Your items</h2><p class="muted" style="margin-bottom:12px">Each one has its own picture. Changing one never changes another.${left ? ` ${left} still show our 3D picture.` : ''}</p>${units(all)}`;
            wireUnits();
            view.querySelectorAll('[data-spot]').forEach(i => { i.onchange = () => takeFiles(i, ([url]) => { cfg.siteImages[i.dataset.spot] = url; changed('Photos'); screens.photos(); }); });
            view.querySelectorAll('[data-reset]').forEach(b => { b.onclick = () => { delete cfg.siteImages[b.dataset.reset]; changed('Photos'); screens.photos(); }; });
        },

        contact() {
            const c = cfg.contact, so = cfg.footer.socials = cfg.footer.socials || {};
            const f = (k, label, type, hint = '') => `<label>${label}<input type="${type}" data-c="${k}" value="${esc(c[k])}">${hint ? `<small>${hint}</small>` : ''}</label>`;
            view.innerHTML = head('Contact info', 'This updates everywhere on your site. Anything you leave empty is not shown.') + `<div class="stack">
            <div class="card stack"><h2>Email</h2>${f('email', 'Main', 'email', 'On the Contact page.')}${f('service', 'Customer service', 'email', 'On the Contact, Returns and order pages. If you clear it, Returns and orders use your main email.')}${f('wholesale', 'Wholesale', 'email', 'On the Contact page.')}</div>
            <div class="card stack"><h2>Phone, address and hours</h2>${f('phone', 'Phone', 'tel')}
            <label>Address<textarea data-c="address" rows="3">${esc(c.address)}</textarea></label><label>Hours<textarea data-c="hours" rows="4">${esc(c.hours)}</textarea></label></div>
            <div class="card stack"><h2>Social links</h2>${['instagram', 'tiktok', 'facebook', 'youtube', 'pinterest', 'twitter', 'amazon'].map(k => `<label>${{ tiktok: 'TikTok', youtube: 'YouTube', twitter: 'X (Twitter)', amazon: 'Amazon shop' }[k] || k[0].toUpperCase() + k.slice(1)}<input type="url" data-s="${k}" value="${esc(so[k])}" placeholder="https://"></label>`).join('')}</div></div>`;
            view.oninput = e => {
                const d = e.target.dataset;
                if (d.c) c[d.c] = e.target.value;
                if (d.s) so[d.s] = e.target.value.trim();
                changed('Contact info');
            };
            view.onchange = e => {
                const v = e.target.value.trim();
                if (e.target.dataset.s && v && !/^https?:\/\//i.test(v)) { e.target.value = so[e.target.dataset.s] = 'https://' + v; changed('Contact info'); }
            };
        },

        shades() {
            const list = cfg.shades || clone(HERBAN_SHADES.shades);
            view.innerHTML = head('Complexion chart', 'The skin tones customers can pick on your homepage, in this order.', '<button class="btn primary" id="add">Add a tone</button>') +
                `<div class="list">${list.map((s, i) => `<div class="item" style="cursor:default"><span class="sw" style="background:${esc(s.swatch)}"></span><span><b>${esc(s.label)}</b><span class="muted">Starts with ${esc((HERBAN_SHADES.products.find(x => x.id === s.defaultProduct) || HERBAN_SHADES.products[0]).label.toLowerCase())}</span></span>
                <span class="row"><button class="btn small" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(s.label)} up">↑</button><button class="btn small" data-i="${i}">Edit</button></span></div>`).join('')}</div>`;
            const keep = () => { cfg.shades = list; changed('Complexion chart'); screens.shades(); };
            view.querySelectorAll('[data-up]').forEach(b => { b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; keep(); }; });
            view.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => editShade(list, +b.dataset.i, keep); });
            $('#add').onclick = () => editShade(list, -1, keep);
        },

        ingredients() {
            const list = cfg.ingredients || clone(HERBAN_INGREDIENTS.LIST), inJar = list.filter(i => i.jar).length;
            view.innerHTML = head('Ingredients', `Everything on your ingredients page. The ones marked “in the jar” are also on your homepage, up to 7.`, '<button class="btn primary" id="add">Add one</button>') +
                `${inJar > 7 ? `<p class="note">${inJar} are marked “in the jar”. The homepage shows the first 7.</p>` : ''}<div class="list">${list.map((x, i) => `<div class="item ing" style="cursor:default">${face(x)}<span><b>${esc(x.name)}</b><span class="muted">${esc(x.text)}</span>${x.jar ? '<br><span class="tag ok">In the jar</span>' : ''}</span>
                <span class="row"><button class="btn small" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(x.name)} up">↑</button><button class="btn small" data-i="${i}">Edit</button></span></div>`).join('')}</div>${cfg.ingredients ? '<div class="row" style="margin-top:16px"><button class="btn" id="first">Go back to the first list</button></div>' : ''}`;
            const keep = () => { cfg.ingredients = list; changed('Ingredients'); screens.ingredients(); };
            view.querySelectorAll('[data-up]').forEach(b => { b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; keep(); }; });
            view.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => editIngredient(list, +b.dataset.i, keep); });
            $('#add').onclick = () => editIngredient(list, -1, keep);
            if ($('#first')) $('#first').onclick = () => { if (!confirm('Put back the list your site started with?')) return; delete cfg.ingredients; changed('Ingredients'); screens.ingredients(); };
        },

        async reviews() {
            const top = head('Reviews', 'People can rate any product. Nothing shows on your site until you say so.', '<button class="btn" id="add">Add one</button>') + '<p class="note">Keep out spam and rude words, but show the honest ones, low stars too. Hiding reviews because they’re bad can bring FTC fines.</p>';
            view.innerHTML = top + '<p class="muted">Loading…</p>';
            try { await loadReviews(true); } catch (e) { if (location.hash === '#reviews') view.innerHTML = top + `<p class="card">${esc(e.message)}</p>`; return; }
            if (location.hash !== '#reviews') return;
            const when = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const one = r => `<article class="card stack rev">${r.sample ? '<div><span class="tag">Sample, only in this test copy</span></div>' : ''}${r.stars ? HERBAN.stars(r.stars) : ''}${r.text ? `<p class="msg">${esc(r.text)}</p>` : '<p class="muted">Stars only, no words.</p>'}<p><b>${esc(r.name)}</b><br><span class="muted">${esc([[r.product, r.scent].filter(Boolean).join(', '), when(r.at), r.by === 'owner' ? 'you added it' : ''].filter(Boolean).join('. '))}</span></p>${r.note ? `<p class="muted">${esc(r.note)}</p>` : ''}
                <div class="row">${r.status === 'shown' ? `<button class="btn" data-r="${esc(r.id)}" data-a="hide">Take it down</button>` : `<button class="btn primary" data-r="${esc(r.id)}" data-a="show">Show it</button>${r.status === 'new' ? `<button class="btn" data-r="${esc(r.id)}" data-a="hide">Keep it hidden</button>` : ''}`}${r.email ? `<a class="btn" href="mailto:${esc(encodeURIComponent(r.email).replace('%40', '@'))}">Email them</a>` : ''}<button class="btn danger" data-r="${esc(r.id)}" data-a="delete">Delete</button></div></article>`;
            const part = (t, k, none) => { const list = reviews.filter(r => r.status === k); return list.length || none ? `<h2 class="group">${t}</h2><div class="list">${list.map(one).join('') || `<p class="card muted">${none}</p>`}</div>` : ''; };
            view.innerHTML = top + part('New', 'new', 'No new reviews. When someone rates a product or leaves a review, it waits here for you.') + part('On your site', 'shown') + part('Hidden', 'hidden');
            const act = async body => { try { await api('admin/reviews', { method: 'POST', body }); await screens.reviews(); return true; } catch (e) { toast(e.message, true); } };
            view.querySelectorAll('[data-r]').forEach(b => { b.onclick = async () => { const a = b.dataset.a; if (a === 'delete' && !confirm('Delete this review? It cannot be undone.')) return; b.disabled = true; if (await act({ id: b.dataset.r, action: a })) toast({ show: 'It’s on your site now.', hide: 'Hidden.', delete: 'Deleted.' }[a]); else b.disabled = false; }; });
            $('#add').onclick = () => {
                const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">Add a review</h2><button class="btn small" data-close>Close</button></div>
                <form class="stack" id="rev"><p class="note">Only add words a real customer sent you, and ask them first. Made-up reviews can bring FTC fines.</p>
                <label>Their words<textarea name="text" rows="5" required maxlength="1200"></textarea></label><div class="two"><label>Their name<input name="name" required maxlength="60"><small>First name is fine.</small></label>
                <label>Stars<select name="stars"><option value="">They didn’t say</option>${[5, 4, 3, 2, 1].map(n => `<option value="${n}">${n}</option>`).join('')}</select></label></div>
                <label>What it’s about<select name="what"><option value="">Nothing in particular</option>${cfg.products.filter(p => !p.hidden || p.soon).map(p => { const one = s => `<option value="${esc(JSON.stringify([p.id, title(p), s]))}">${esc(s || title(p))}</option>`; return kinds(p).length > 1 ? `<optgroup label="${esc(title(p))}">${one('')}${kinds(p).map(one).join('')}</optgroup>` : one(''); }).join('')}</select></label>
                <div class="sheet-foot"><button class="btn primary">Show it on my site</button></div></form>`);
                $('#rev', card).onsubmit = async e => { e.preventDefault(); const d = Object.fromEntries(new FormData(e.target)), [pid, product, scent] = d.what ? JSON.parse(d.what) : []; $('.primary', card).disabled = true; if (await act({ action: 'add', ...d, pid, product, scent })) { closeSheet(); toast('It’s on your site now.'); } else $('.primary', card).disabled = false; };
            };
        },

        banner() {
            const b = cfg.banner = cfg.banner || {};
            const pops = cfg.popups || clone(POPUPS);
            view.innerHTML = head('Banner and popups', 'The message across the top of your site, and the email popup shoppers see once.') + `<div class="stack">
            <div class="card stack">${sw('Show the top banner', b.enabled, 'data-b="enabled"')}<label>Message<input data-b="text" value="${esc(b.text)}"></label>
            <label>Where it goes when tapped<select data-b="link"><option value="">Nowhere</option>${Object.entries(PAGES).map(([k, v]) => `<option value="${k}.html" ${b.link === k + '.html' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            <div class="row"><label>Background<input type="color" data-b="bgColor" value="${esc(b.bgColor || '#000000')}"></label><label>Words<input type="color" data-b="textColor" value="${esc(b.textColor || '#ffffff')}"></label></div></div>
            ${pops.map((p, i) => `<div class="card stack">${sw('Popup: ' + esc(p.title), p.enabled, `data-p="${i}" data-k="enabled"`)}
            ${p.id === 'discount' ? '<p class="note">Your site doesn’t send codes by itself. Only turn this on if you’re ready to email the code to everyone who signs up.</p>' : ''}${[['title', 'Title'], ['description', 'Message'], ['buttonText', 'Sign-up button'], ['ctaText', 'Second link, to the shop (optional)']].map(([k, l]) => `<label>${l}<input data-p="${i}" data-k="${k}" value="${esc(p[k])}"></label>`).join('')}</div>`).join('')}</div>`;
            view.oninput = e => {
                const d = e.target.dataset, v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
                if (d.b) { b[d.b] = v; changed('Banner'); }
                if (d.p) { pops[d.p][d.k] = v; cfg.popups = pops; changed('Popups'); }
            };
        },

        layout() {
            const p = cfg.placements = cfg.placements || {}, K = HERBAN.KIND;
            const rows = [['benefits', 'Moving band'], ['wall', 'Shop by kind'], ['gold', 'Touch the butter'], ['scents', kind('atlanta')], ['moreScents', 'More scents'], ['scentQuiz', 'Scent quiz'], ['shades', 'Complexion chart'], ['mensCollection', kind('men')], ['inTheJar', 'What’s in the jar'], ['rawIngredients', kind('raw')], ['carrierOils', `${kind('raw')}: ${kind('carrier')}`], ['reviews', 'Reviews'], ['story', 'The H is silent']];
            const list = r => r.map(([k, l]) => sw(esc(l), p[k] !== false, `data-k="${k}"`)).join('');
            const cat = (k, note) => `<div class="cat"><label><input data-name="${k}" value="${esc(kind(k))}" maxlength="32" autocomplete="off" aria-label="Name of the ${esc(K[k])} category">${note ? `<small>${note}</small>` : ''}</label>${TABS.includes(k) ? `<input type="checkbox" data-k="${k}" ${p[k] !== false ? 'checked' : ''} aria-label="Show ${esc(kind(k))}">` : ''}</div>`;
            view.innerHTML = head('Categories and sections', 'Nothing you hide here is deleted.') + `<h2 class="group">Shop categories</h2>
            <div class="card stack"><p class="muted">Type a new name and it changes in the shop, the menu and on your homepage. Turn a switch off to hide that one.</p>
            ${cat('atlanta')}${cat('glaze')}${cat('oil')}${TABS.map(k => cat(k)).join('')}${cat('raw', 'Your raw butters and the oils')}${cat('carrier', 'The oils’ own shelf inside it')}${cat('men')}
            <p class="muted">One with no products yet says “on the way” and collects emails. You’ll find those in your Inbox.</p>${sw('Reviews page', p.reviewsPage !== false, 'data-k="reviewsPage"')}</div>
            <h2 class="group">Homepage sections</h2><div class="card"><p class="muted" style="margin-bottom:8px">In the order people see them. A section also hides itself when there is nothing in it.</p>${list(rows)}</div>`;
            view.oninput = e => {
                const k = e.target.dataset.name; if (!k) return;
                const v = e.target.value.trim(), n = cfg.names || {};
                if (v && v !== K[k]) n[k] = v; else delete n[k];     // empty, or back to the first name: nothing to keep
                if (Object.keys(n).length) cfg.names = n; else delete cfg.names;
                changed('Category names');
            };
            view.onchange = e => {
                const d = e.target.dataset;
                if (d.k) { p[d.k] = e.target.checked; changed('Categories and sections'); }
                if (d.name && !e.target.value.trim()) e.target.value = kind(d.name);
            };
        },

        look() {
            const t = cfg.theme = cfg.theme || {};
            view.innerHTML = head('Colors and fonts', 'Scent colors are set on each product. Save, then view your site to see these everywhere.') + `<div class="card stack">
            <div class="row" style="gap:20px">${[['primaryColor', 'Buttons'], ['accentColor', 'Main color'], ['backgroundColor', 'Background'], ['textColor', 'Words']].map(([k, l]) => `<label>${l}<input type="color" data-k="${k}" value="${esc((t[k] || THEME[k]).toLowerCase())}"></label>`).join('')}</div>
            <label>Fonts<select data-k="fontPairing">${[['signature', 'Elsie and Urbanist (your brand)'], ['playfair-inter', 'Playfair and Inter (classic)'], ['lora-outfit', 'Lora and Outfit (soft)'], ['outfit', 'Outfit (modern)']].map(([k, l]) => `<option value="${k}" ${t.fontPairing === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <button class="btn" id="reset">Go back to the original colors</button></div>`;
            view.oninput = e => { if (e.target.dataset.k) { t[e.target.dataset.k] = e.target.value; changed('Colors and fonts'); } };
            $('#reset').onclick = () => { Object.assign(t, THEME); changed('Colors and fonts'); screens.look(); };
        },

        async inbox() {
            view.innerHTML = head('Inbox', 'Messages from your contact page and people who joined your email list.') + '<p class="muted">Loading…</p>';
            try { inbox = await api('leads'); } catch (e) { return toast(e.message, true); }
            if (location.hash !== '#inbox') return;
            const msgs = (inbox.messages || []).slice().reverse(), leads = (inbox.leads || []).slice().reverse();
            const when = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            view.innerHTML = head('Inbox', 'Messages from your contact page and people who joined your email list.') + `
            <h2 class="group">Messages</h2><div class="list">${msgs.map(m => `<div class="card stack"><div><b>${esc(m.name || m.email)}</b><p class="muted">${esc([m.subject, when(m.timestamp)].filter(Boolean).join(', '))}</p></div><p class="msg">${esc(m.message)}</p><div class="row"><a class="btn small" href="mailto:${esc(encodeURIComponent(m.email).replace('%40', '@'))}">Reply by email</a><button class="btn small danger" data-del="${esc(m.id)}">Delete</button></div></div>`).join('') || '<p class="card muted">No messages yet. New ones from your contact page will show here.</p>'}</div>
            <div class="row between group"><h2>Email list (${leads.length})</h2>${leads.length ? '<button class="btn small" id="csv">Download list</button>' : ''}</div>
            <div class="card">${leads.length ? `<table class="table">${leads.map(l => `<tr><td>${esc(l.email)}<br><span class="muted">${esc(l.variantTitle || '')}, ${when(l.timestamp)}</span>${(l.wants || []).length ? `<br><span class="tag">Waiting for ${esc(l.wants.join(', '))}</span>` : ''}</td><td style="text-align:right"><button class="btn small danger" data-del="${esc(l.id)}" aria-label="Remove ${esc(l.email)}">Remove</button></td></tr>`).join('')}</table>` : '<p class="muted">Nobody has signed up yet.</p>'}</div>`;
            view.querySelectorAll('[data-del]').forEach(b => { b.onclick = async () => { if (!confirm('Delete this? It cannot be undone.')) return; try { await api('leads?id=' + encodeURIComponent(b.dataset.del), { method: 'DELETE' }); screens.inbox(); } catch (e) { toast(e.message, true); } }; });
            if (leads.length) $('#csv').onclick = () => {
                const q = v => { v = String(v || ''); return '"' + (/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"'; };
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([['Email,Signed up from,Waiting for,Date', ...leads.map(l => [l.email, l.variantTitle, (l.wants || []).join('; '), l.timestamp].map(q).join(','))].join('\n')], { type: 'text/csv' }));
                a.download = 'herban-email-list.csv'; a.click();
            };
        },

        async undo() {
            const trash = () => (cfg.trash || []).map((p, i) => `<div class="item" style="cursor:default">${HERBAN.picture(p, '', { alt: '' })}<span><b>${esc(title(p))}</b><span class="muted">${money(p.price)}</span></span><button class="btn small" data-back="${i}">Bring back</button></div>`).reverse().join('') || '<p class="card muted">Nothing here. Products you delete can be brought back from this page.</p>';
            const page = h => head('Undo and history', 'Nothing you delete is gone for good.') + `<h2 class="group">Recently deleted products</h2><div class="list">${trash()}</div><h2 class="group">Earlier versions of your site</h2>${h}`;
            const wire = () => view.querySelectorAll('[data-back]').forEach(b => {
                b.onclick = () => { const [p] = cfg.trash.splice(+b.dataset.back, 1); delete p.deletedAt; p.scents = p.scents || []; p.hidden = false; cfg.products.push(p); changed('Brought back ' + title(p)); toast(title(p) + ' is back. Tap Save to show it.'); screens.undo(); };
            });
            view.innerHTML = page('<p class="muted">Loading…</p>'); wire();
            let v;
            try { v = (await api('admin/history')).versions; } catch (e) { return toast(e.message, true); }
            if (location.hash !== '#undo') return;
            view.innerHTML = page(`<div class="card">${v.length ? `<table class="table">${v.map((x, i) => `<tr><td><b>${new Date(x.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</b><br><span class="muted">${esc(x.note)}</span></td><td style="text-align:right">${i ? `<button class="btn small" data-v="${esc(x.id)}">Go back to this</button>` : '<span class="tag ok">On your site now</span>'}</td></tr>`).join('')}</table>` : '<p class="muted">Each time you save, a copy is kept here.</p>'}</div>`);
            wire();
            view.querySelectorAll('[data-v]').forEach(b => {
                b.onclick = async () => {
                    if (!confirm('Put your site back to how it was then? You can undo this too.')) return;
                    try { await api('admin/restore', { method: 'POST', body: { id: b.dataset.v } }); await load(); toast('Done. Your site is back to that version.'); } catch (e) { toast(e.message, true); }
                };
            });
        },

        more() {
            const s = cfg.stripe || {};
            view.innerHTML = head('Payments, chat and login', 'Less common settings.') + `<div class="stack">
            <div class="card stack"><h2>Shipping</h2><div class="two"><label>Flat shipping rate ($)<input type="number" min="0" step="0.01" inputmode="decimal" data-k="shippingFlatRate" value="${esc(s.shippingFlatRate)}"></label><label>Free shipping starts at ($)<input type="number" min="0" step="1" inputmode="decimal" data-k="freeShippingThreshold" value="${esc(s.freeShippingThreshold)}"></label></div>
            <p class="muted">Stripe checkout: ${s.ready ? `<span class="tag ok">Connected${s.keyMode === 'live' ? ', taking live payments' : ', test mode'}</span>` : '<span class="tag bad">Not connected</span>'}</p></div>
            <div class="card stack"><h2>Your login</h2><form id="login" class="stack"><label>Username<input name="u" autocomplete="username" autocapitalize="none" value="${esc(localStorage.getItem('herbanAdminUser') || '')}"></label><label>New password<input name="p" type="password" autocomplete="new-password" minlength="8" required><small>At least 8 characters</small></label><button class="btn">Change login</button></form></div>
            <div class="card stack"><h2>Aura chat, photo studio and Stripe details</h2><a class="btn" href="admin-advanced.html">Open advanced tools</a></div></div>`;
            view.oninput = e => { const k = e.target.dataset.k; if (k) { s[k] = Math.max(0, parseFloat(e.target.value) || 0); cfg.stripe = s; changed('Shipping'); } };
            $('#login').onsubmit = async e => {
                e.preventDefault();
                const f = new FormData(e.target);
                try {
                    await api('secrets', { method: 'POST', body: { adminUsername: f.get('u'), adminPassword: f.get('p') } });
                    token = f.get('p').trim(); sessionStorage.setItem('herbanAdminToken', token); localStorage.setItem('herbanAdminUser', f.get('u').trim());
                    e.target.p.value = ''; toast('Login changed.');
                } catch (err) { toast(err.message, true); }
            };
        }
    };

    async function loadReviews(now) { if (reviews && !now) return; reviews = (await api('admin/reviews')).reviews; }

    /* ---------- orders ---------- */
    const stage = o => (o.total > 0 && o.refunded >= o.total ? 'refunded' : o.shippedAt ? 'shipped' : 'new');
    const toShip = () => orders.list.filter(o => stage(o) === 'new').length;
    const firstName = o => (o.name || '').trim().split(' ')[0] || 'the customer';
    const addressOf = o => { const a = o.address; return a ? [a.line1, a.line2, `${a.city}, ${a.state} ${a.zip}`.trim(), a.country && a.country !== 'US' ? COUNTRIES[a.country] || a.country : ''].filter(Boolean) : []; };
    const day = t => { const d = new Date(t), ago = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return ago === 0 ? 'Today' : ago === 1 ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
    const clock = t => new Date(t).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    const mailTo = (o, subject, lines) => `mailto:${encodeURIComponent(o.email).replace('%40', '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent([`Hi ${firstName(o)},`, '', ...lines].join('\r\n'))}`;
    const shippedMail = o => mailTo(o, 'Your Herban Alchemy order is on the way', [`Your order ${o.number} is on the way.`, '', ...(o.tracking ? [`${o.carrier && o.carrier !== 'Other' ? o.carrier + ' tracking' : 'Tracking'} number: ${o.tracking}`, HERBAN.trackUrl(o.carrier, o.tracking), ''].filter((x, i) => x || i > 1) : []), 'Thank you for shopping with us!', 'Herban Alchemy']);

    async function loadOrders(older) {
        const r = await api('admin/orders' + (older ? '?after=' + encodeURIComponent(orders.after) : ''));
        const list = older ? [...orders.list, ...r.orders.filter(o => !orders.list.some(x => x.id === o.id))] : r.orders;
        orders = { ...r, list, at: Date.now() };
    }
    async function markOrders(ids, shipped, carrier = '', tracking = '') {
        const r = await api('admin/orders', { method: 'POST', body: { ids, shipped, carrier, tracking } });
        orders.list.forEach(o => Object.assign(o, r.marks[o.id]));
    }
    function orderCard(o) {
        const s = stage(o), url = HERBAN.trackUrl(o.carrier, o.tracking), lines = addressOf(o);
        const tag = { new: '<span class="tag">To ship</span>', shipped: `<span class="tag ok">Shipped ${esc(day(o.shippedAt).toLowerCase().replace(/^[a-z]{3} \d/, m => m[0].toUpperCase() + m.slice(1)))}</span>`, refunded: '<span class="tag bad">Refunded</span>' }[s];
        return `<article class="card ord" data-o="${esc(o.id)}"><div class="row between"><h2>${esc(o.name || o.email || 'Customer')}</h2>${tag}</div>
        <p class="muted">${esc(o.number)}, ${esc(day(o.paidAt).replace(/^(To|Yes)/, m => m.toLowerCase()))} at ${clock(o.paidAt)}</p>
        <div class="ord-items">${o.items.map(i => { const p = HERBAN.findProduct(i), main = i.scent || i.name, size = p && p.size ? esc(p.size).replace(/ /g, '&nbsp;') : ''; return `<div class="ord-i">${p ? HERBAN.picture(p, i.scent, { alt: '' }) : '<span class="pic"></span>'}<span><b>${esc(main)}</b>${i.scent && i.scent !== i.name ? `<span class="muted">${esc(i.name)}${size && ', ' + size}</span>` : size && `<span class="muted">${size}</span>`}</span><b class="n${i.qty > 1 ? ' many' : ''}" aria-label="${i.qty} of these">× ${i.qty}</b></div>`; }).join('') || '<p class="muted">Open it in Stripe to see what was bought.</p>'}</div>
        <div class="ord-to">${lines.length ? `<b>Ship to</b><p>${[o.name, ...lines].filter(Boolean).map(esc).join('<br>')}</p>` : '<p>No address on this order. Check it in Stripe before you send anything.</p>'}</div>
        ${o.tracking ? `<p>${esc(o.carrier && o.carrier !== 'Other' ? o.carrier : 'Tracking')} <b class="num">${esc(o.tracking)}</b>${url ? ` <a href="${esc(url)}" target="_blank" rel="noopener">Track it</a>` : ''}</p>` : ''}
        <p class="muted">${money(o.total)} paid, ${o.shipping ? `${money(o.shipping)} of it for shipping` : 'free shipping'}${o.refunded && s !== 'refunded' ? `. ${money(o.refunded)} was refunded` : ''}${o.disputed ? '. <b>The customer disputed this payment. Check Stripe before you ship.</b>' : ''}</p>
        <div class="row">${s === 'new' ? '<button class="btn primary" data-do="ship">Mark as shipped</button>' : ''}${lines.length && s === 'new' ? '<button class="btn" data-do="copy">Copy address</button>' : ''}${o.email ? `<a class="btn" href="${esc(s === 'shipped' ? shippedMail(o) : mailTo(o, `Your Herban Alchemy order ${o.number}`, ['']))}">${s === 'shipped' && o.tracking ? 'Email the tracking' : 'Email ' + esc(firstName(o))}</a>` : ''}${s === 'shipped' ? `<button class="btn" data-do="ship">${o.tracking ? 'Change tracking' : 'Add tracking'}</button>` : ''}${o.stripeUrl ? `<a class="btn" href="${esc(o.stripeUrl)}" target="_blank" rel="noopener">${s === 'refunded' ? 'See it in Stripe' : 'Refund in Stripe'}</a>` : ''}</div></article>`;
    }
    function drawOrders() {
        const n = toShip(), list = orders.list.filter(o => showing === 'all' || stage(o) === showing);
        const none = showing === 'shipped' ? 'Nothing is marked as shipped yet.' : orders.list.length ? 'You’re all caught up. New orders show up here as soon as someone pays.' : 'No orders yet. They show up here as soon as someone pays.';
        view.innerHTML = head('Orders', 'Everyone who paid, newest first.', '<button class="btn small" id="again">Refresh</button>') + (orders.sample ? `<p class="note">These orders are made up, so try every button. On the live store Kiara sees her real ones here. ${orders.live ? 'Her Stripe account answered just now, so the live page is ready.' : 'Her Stripe account did not answer just now, so check that before this goes live.'}</p>` : '') + `
        <div class="row pick" role="group" aria-label="Which orders">${[['new', n ? `To ship (${n})` : 'To ship'], ['shipped', 'Shipped'], ['all', 'All']].map(([k, l]) => `<button class="btn" data-show="${k}" aria-pressed="${k === showing}">${l}</button>`).join('')}</div>
        <div class="list ords">${list.map(orderCard).join('') || `<p class="card muted">${none}</p>`}</div>
        <div class="row" style="margin-top:16px">${orders.more ? '<button class="btn" id="older">Show older orders</button>' : ''}${showing === 'new' && n > 1 ? `<button class="btn" id="allsent">I already sent all of these</button>` : ''}</div>`;
        const busy = async (b, run) => { b.disabled = true; try { await run(); } catch (e) { toast(e.message, true); b.disabled = false; } };
        $('#again').onclick = e => busy(e.target, async () => { await loadOrders(); drawOrders(); toast('Up to date.'); });
        if ($('#older')) $('#older').onclick = e => busy(e.target, async () => { await loadOrders(true); drawOrders(); });
        if ($('#allsent')) $('#allsent').onclick = e => { if (confirm(`Mark all ${n} as shipped? You can change any of them back.`)) busy(e.target, async () => { await markOrders(orders.list.filter(o => stage(o) === 'new').map(o => o.id), true); drawOrders(); toast('All marked as shipped.'); }); };
        view.querySelectorAll('[data-show]').forEach(b => { b.onclick = () => { showing = b.dataset.show; drawOrders(); }; });
        view.querySelectorAll('[data-do]').forEach(b => {
            const o = orders.list.find(x => x.id === b.closest('[data-o]').dataset.o);
            b.onclick = {
                ship: () => shipOrder(o),
                copy: () => navigator.clipboard.writeText([o.name, ...addressOf(o)].filter(Boolean).join('\n')).then(() => toast('Address copied.'), () => toast('This phone would not copy it. Press and hold the address instead.', true))
            }[b.dataset.do];
        });
    }
    function shipOrder(o) {
        const was = !!o.shippedAt;
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${was ? 'Tracking' : 'Mark as shipped'}</h2><button class="btn small" data-close>Close</button></div>
        <form class="stack" id="shipit"><p>${esc(o.number)} to <b>${esc(o.name)}</b>${o.address ? ` in ${esc(o.address.city)}, ${esc(o.address.state)}` : ''}</p>
        <div class="two"><label>Tracking number<input name="tracking" value="${esc(o.tracking)}" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="80"><small>You can leave this empty.</small></label>
        <label>Carrier<select name="carrier">${CARRIERS.map(c => `<option ${c === o.carrier ? 'selected' : ''}>${c}</option>`).join('')}</select></label></div>
        <div class="sheet-foot">${was ? '<button type="button" class="btn" id="unship">Not shipped yet</button>' : ''}<button class="btn primary">${was ? 'Save' : 'Mark as shipped'}</button></div></form>`);
        if (was) $('#unship', card).onclick = async e => {
            e.target.disabled = true;
            try { await markOrders([o.id], false); closeSheet(); drawOrders(); toast('Moved back to “To ship”.'); } catch (x) { e.target.disabled = false; toast(x.message, true); }
        };
        $('#shipit', card).onsubmit = async e => {
            e.preventDefault();
            const f = new FormData(e.target), tracking = f.get('tracking').trim(), b = $('.primary', card);
            b.disabled = true;
            try { await markOrders([o.id], true, tracking ? f.get('carrier') : '', tracking); } catch (x) { b.disabled = false; return toast(x.message, true); }
            drawOrders();
            if (!o.email) { closeSheet(); return toast(was ? 'Saved.' : 'Marked as shipped.'); }
            sheet(`<div class="sheet-head"><h2 id="sheet-title">${was ? 'Saved' : 'Marked as shipped'}</h2><button class="btn small" data-close>Done</button></div>
            <p>Want to let ${esc(firstName(o))} know? This opens a ready-to-send email on your phone. If they have an account, they can also see it there.</p>
            <div class="sheet-foot"><a class="btn primary" href="${esc(shippedMail(o))}">Email ${esc(firstName(o))}</a></div>`);
        };
    }

    /* ---------- one scent on its own ---------- */
    /** Remembers old names, so ratings stay with a scent after it is renamed. { old name: current name } */
    const renamed = (was, from, to) => { if (!from || !to || from === to) return was; const out = Object.fromEntries(Object.entries({ ...was, [from]: from }).map(([k, v]) => [k, v === from ? to : v])); delete out[to]; return out; };
    function editScent(p, s) {
        const of = o => (o && o[s]) || '', line = title(p), i = p.scents.indexOf(s), x = { img: HERBAN.photo(p, s), color: of(p.scentColors) };
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${esc(s)}</h2><button class="btn small" data-close>Close</button></div>
        <p class="note">Only ${esc(s)} changes here. Your other ${esc(line)} scents stay as they are.</p>
        <div class="card stack"><div class="one-pic" id="s-pic"></div><div class="row" id="s-btns"></div></div>
        <div class="card stack"><label>Name<input id="s-name" value="${esc(s)}" maxlength="80"></label><label>Short line<input id="s-note" value="${esc(of(p.scentNotes))}" maxlength="80" placeholder="Bold. Luxe."><small>You can leave this empty.</small></label>
        <label class="color">Label color<input type="color" id="s-color" value="${esc(HERBAN.color(p, s).toLowerCase())}"></label><p class="muted">Pick the color of the real label. It shows until you add a photo, and it colors this scent on your homepage.</p>
        ${sw('In the Atlanta Collection', (p.atlanta || []).includes(s), 'id="s-atl"', 'Its own record on your homepage')}</div>
        <div class="row"><button class="btn" id="s-line">Price, size and words for ${esc(line)}</button><button class="btn danger" id="s-del">Remove this scent</button></div>
        <div class="sheet-foot"><button class="btn primary" id="s-done">Done</button></div>`);
        const draw = () => {
            $('#s-pic', card).innerHTML = x.img ? `<span class="pic pic-photo"><img src="${esc(x.img)}" alt="${esc(s)}"></span>` : HERBAN.picture({ ...p, scentImages: {}, scentColors: { ...p.scentColors, ...(x.color ? { [s]: x.color } : {}) } }, s, { plain: true });
            $('#s-btns', card).innerHTML = fileBtn(x.img ? 'Change photo' : `Add a photo of ${esc(s)}`, 'id="s-up"', 'primary') + (x.img ? '<button class="btn" id="s-no">Remove photo</button>' : '');
            $('#s-up', card).onchange = e => takeFiles(e.target, ([u]) => { x.img = u; draw(); });
            if ($('#s-no', card)) $('#s-no', card).onclick = () => { x.img = ''; draw(); };
        };
        draw();
        $('#s-color', card).oninput = e => { x.color = e.target.value; const tin = $('.tin', card); if (tin) tin.style.setProperty('--dye', x.color); };
        const keep = () => {
            const name = $('#s-name', card).value.trim(), note = $('#s-note', card).value.trim();
            if (!name) { toast('Give this scent a name first.', true); return false; }
            if (p.scents.some((y, n) => n !== i && y === name)) { toast(`You already have a scent called ${name}.`, true); return false; }
            const atl = $('#s-atl', card).checked, list = p.atlanta || [];
            if (name === s && note === of(p.scentNotes) && x.img === HERBAN.photo(p, s) && x.color === of(p.scentColors) && atl === list.includes(s)) return true; // nothing changed
            const move = (o, v) => Object.fromEntries([...Object.entries(o || {}).filter(([k]) => k !== s), ...(v ? [[name, v]] : [])]);
            Object.assign(p, { scents: p.scents.map((y, n) => (n === i ? name : y)), scentImages: move(p.scentImages, x.img), scentNotes: move(p.scentNotes, note), scentColors: move(p.scentColors, x.color),
                atlanta: [...list.filter(y => y !== s), ...(atl ? [name] : [])] });
            if (name !== s) p.scentWas = renamed(p.scentWas || {}, s, name);
            changed('Edited ' + name);
            return true;
        };
        $('#s-done', card).onclick = () => { if (keep()) { closeSheet(); const y = scrollY; render(); scrollTo(0, y); } };
        $('#s-line', card).onclick = () => { if (keep()) editProduct(p.id); };
        $('#s-del', card).onclick = () => {
            if (!confirm(`Remove ${s}? Its photo and color go with it.`)) return;
            Object.assign(p, { scents: p.scents.filter((y, n) => n !== i), atlanta: (p.atlanta || []).filter(y => y !== s) });
            ['scentImages', 'scentNotes', 'scentColors'].forEach(k => { if (p[k]) delete p[k][s]; });
            closeSheet(); changed('Removed ' + s); render(); toast('Removed. Tap Undo before you save if that was a mistake.');
        };
    }

    /* ---------- product editor ---------- */
    function editProduct(id) {
        const original = id == null ? null : cfg.products.find(p => p.id === id);
        const p = original ? clone(original) : { id: null, category: 'glaze', name: '', price: '', size: '8 oz', description: '', scents: [], images: [] };
        p.images = HERBAN.photos(p);            // only her own photos: files shipped with the site are never shown
        p.gallery = [...(p.gallery || [])]; p.tabs = p.tabs || []; p.atlanta = p.atlanta || [];
        const own = (o, name) => (o && o[name]) || '', many = (p.scents || []).length > 1;
        const scents = (p.scents || []).map(name => ({ name, was: name, atl: p.atlanta.includes(name), img: isStockImage(own(p.scentImages, name)) ? '' : own(p.scentImages, name), note: own(p.scentNotes, name), color: own(p.scentColors, name) }));
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${original ? esc(title(p)) : 'New product'}</h2><button class="btn small" data-close>Close</button></div>
        <div class="card stack"><h3>${many ? 'Photos of the whole line' : 'Photos'}</h3>${many ? `<p class="muted">These show next to the name “${esc(title(p))}” and when someone opens it. They never replace a scent’s own picture. Each scent has its photo button below.</p>` : ''}<div class="shots" id="shots"></div>${fileBtn('Add photos', 'multiple id="addshot"', many ? '' : 'primary')}
        <h3>More photos</h3><p class="muted">People see these when they open the product. They don’t replace the main picture.</p><div class="shots" id="extra"></div>${fileBtn('Add more photos', 'multiple id="addextra"')}</div>
        <div class="card stack"><label>Name<input id="f-name" value="${esc(title(p))}"></label>${p.displayName ? `<label>Small line under the name<input id="f-sub" value="${esc(p.name)}"></label>` : ''}
        <div class="two"><label>Price ($)<input id="f-price" type="number" min="0" step="0.01" inputmode="decimal" value="${p.price > 0 ? esc(p.price) : ''}"></label><label>Size<input id="f-size" value="${esc(p.size)}"></label></div>
        <label>Description<textarea id="f-desc" rows="4">${esc(p.description)}</textarea></label><label>What’s inside<input id="f-inside" value="${esc(p.inside)}" placeholder="Mango butter, cupuaçu, vitamin E"><small>You can leave this empty.</small></label>
        <div class="two"><label>Category<select id="f-cat">${Object.entries({ [p.category]: p.category, ...cats() }).map(([k, l]) => `<option value="${esc(k)}" ${k === p.category ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Badge<input id="f-badge" value="${esc(p.badge)}" placeholder="NEW, BEST SELLER"></label></div></div>
        <div class="card stack"><h3>Scents</h3><p class="muted">Each scent is its own item, with its own photo, label color and short line. Leave this empty if there’s only one kind.</p><label id="onecolor" class="color">Label color<input type="color" id="f-color"></label><div class="stack" id="scents"></div><button class="btn" id="addscent">Add a scent</button></div>
        <div class="card"><h3>Where it shows</h3><div id="f-atlbox">${sw('In the Atlanta Collection', p.atlanta.length > 0, 'id="f-atl"', 'Its own record on your homepage')}</div>${TABS.map(k => `<div data-tabrow="${k}">${sw(`Also in the ${esc(kind(k))} tab`, p.tabs.includes(k), `data-tab="${k}"`)}</div>`).join('')}</div>
        <div class="card">${sw('Coming soon', p.soon, 'id="f-soon"', 'Shows on the site with an email box instead of a price. Nobody can buy it yet')}${sw('Sold out', p.soldOut, 'id="f-sold"', 'Stays on the site, but nobody can buy it')}${sw('Hide from the site', p.hidden && !p.soon, 'id="f-hide"')}</div>
        ${original ? '<div class="row"><button class="btn" id="copy">Make a copy</button><button class="btn danger" id="del">Delete product</button></div>' : ''}
        <div class="sheet-foot"><button class="btn primary" id="done">${original ? 'Done' : 'Add product'}</button></div>`);
        const shape = () => ({ ...p, category: $('#f-cat', card).value, name: $('#f-name', card).value || p.name, displayName: '', type: '', images: [], image: '', scentImages: {}, scentColors: Object.fromEntries(scents.filter(s => s.color).map(s => [s.name, s.color])) });
        const drawShots = () => {
            $('#shots', card).innerHTML = p.images.map((s, i) => `<div class="shot">${i ? '' : '<span class="tag ok">Main</span>'}<img src="${esc(s)}" alt="Photo ${i + 1}">${i ? `<button class="btn" data-main="${i}">Make main</button>` : ''}${fileBtn('Swap', `data-swap="${i}"`)}<button class="btn danger" data-rm="${i}">Remove</button></div>`).join('') || (many ? '<p class="muted" style="grid-column:1/-1">None yet.</p>' : `<div class="shot">${HERBAN.picture(shape(), scents[0] && scents[0].name, { alt: '', plain: true })}</div><p class="muted stand">This 3D picture stands in until you add a photo.</p>`);
            $('#shots', card).querySelectorAll('[data-main]').forEach(b => { b.onclick = () => { p.images.unshift(...p.images.splice(+b.dataset.main, 1)); drawShots(); }; });
            $('#shots', card).querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { p.images.splice(+b.dataset.rm, 1); drawShots(); }; });
            $('#shots', card).querySelectorAll('[data-swap]').forEach(n => { n.onchange = () => takeFiles(n, ([u]) => { p.images[+n.dataset.swap] = u; drawShots(); }); });
        };
        const drawExtra = () => {
            $('#extra', card).innerHTML = p.gallery.map((x, i) => `<div class="shot"><img src="${esc(x)}" alt="More photo ${i + 1}"><button class="btn" data-gmain="${i}">Make main</button><button class="btn danger" data-grm="${i}">Remove</button></div>`).join('') || '<p class="muted" style="grid-column:1/-1">None yet.</p>';
            $('#extra', card).querySelectorAll('[data-gmain]').forEach(b => { b.onclick = () => { p.images.unshift(...p.gallery.splice(+b.dataset.gmain, 1)); drawShots(); drawExtra(); drawScents(); }; });
            $('#extra', card).querySelectorAll('[data-grm]').forEach(b => { b.onclick = () => { p.gallery.splice(+b.dataset.grm, 1); drawExtra(); }; });
        };
        /** One scent or none: a single switch. Several: each scent has its own. */
        const where = () => { const cat = $('#f-cat', card).value; $('#f-atlbox', card).hidden = scents.length > 1 || ['raw', 'carrier', 'men', 'limited'].includes(cat); card.querySelectorAll('[data-tabrow]').forEach(r => { r.hidden = r.dataset.tabrow === cat; }); };
        const drawScents = () => {
            const now = shape(); where();
            $('#onecolor', card).hidden = scents.length > 0; $('#f-color', card).value = HERBAN.color(now, '').toLowerCase();
            $('#scents', card).innerHTML = scents.map((s, i) => `<div class="scent">${s.img ? `<span class="pic pic-photo"><img src="${esc(s.img)}" alt=""></span>` : scents.length < 2 && p.images[0] ? `<span class="pic pic-photo"><img src="${esc(p.images[0])}" alt=""></span>` : HERBAN.picture(now, s.name, { alt: '', plain: true })}<div class="stack"><input value="${esc(s.name)}" data-n="${i}" aria-label="Scent name" placeholder="Scent name"><input value="${esc(s.note)}" data-note="${i}" aria-label="Short line for ${esc(s.name)}" placeholder="Short line, like Bold. Luxe." maxlength="80">
            ${scents.length > 1 ? `<label class="tick"><input type="checkbox" data-atl="${i}" ${s.atl ? 'checked' : ''}>Atlanta Collection</label>` : ''}
            <div class="row"><label class="color">Label color<input type="color" data-color="${i}" value="${esc((s.color || HERBAN.color(now, s.name)).toLowerCase())}"></label>${fileBtn(s.img ? 'Swap photo' : 'Add photo', `data-si="${i}"`, 'small')}${s.img ? `<button class="btn small" data-nophoto="${i}">Remove photo</button>` : ''}<button class="btn small danger" data-sr="${i}" aria-label="Remove ${esc(s.name)}">Remove</button></div></div></div>`).join('');
            card.querySelectorAll('[data-atl]').forEach(n => { n.onchange = () => { scents[+n.dataset.atl].atl = n.checked; }; });
            card.querySelectorAll('[data-note]').forEach(n => { n.oninput = () => { scents[+n.dataset.note].note = n.value; }; });
            card.querySelectorAll('[data-color]').forEach(n => { n.oninput = () => { scents[+n.dataset.color].color = n.value; const tin = n.closest('.scent').querySelector('.tin'); if (tin) tin.style.setProperty('--dye', n.value); }; });
            card.querySelectorAll('[data-nophoto]').forEach(b => { b.onclick = () => { scents[+b.dataset.nophoto].img = ''; drawScents(); }; });
            card.querySelectorAll('[data-n]').forEach(n => { n.oninput = () => { scents[+n.dataset.n].name = n.value; }; });
            card.querySelectorAll('[data-sr]').forEach(b => { b.onclick = () => { scents.splice(+b.dataset.sr, 1); drawScents(); }; });
            card.querySelectorAll('[data-si]').forEach(n => { n.onchange = () => takeFiles(n, ([u]) => { scents[+n.dataset.si].img = u; drawScents(); }); });
        };
        drawShots(); drawExtra(); drawScents();
        $('#addextra', card).onchange = e => takeFiles(e.target, urls => { p.gallery = [...p.gallery, ...urls]; drawExtra(); });
        $('#f-soon', card).onchange = e => { if (e.target.checked) $('#f-hide', card).checked = false; };
        $('#f-hide', card).onchange = e => { if (e.target.checked) $('#f-soon', card).checked = false; };
        $('#addshot', card).onchange = e => takeFiles(e.target, urls => {
            p.images = [...p.images, ...urls];
            drawShots(); drawScents();
        });
        $('#f-color', card).oninput = e => { p.color = e.target.value; drawShots(); };
        $('#f-cat', card).onchange = () => { drawShots(); drawScents(); };
        $('#addscent', card).onclick = () => { scents.push({ name: '', img: '', note: '', color: '', atl: false }); drawScents(); card.querySelector(`[data-n="${scents.length - 1}"]`).focus(); };
        const read = () => {
            const name = $('#f-name', card).value.trim(), price = Math.round(parseFloat($('#f-price', card).value) * 100) / 100;
            if (!name) { toast('Give the product a name first.', true); return null; }
            const soon = $('#f-soon', card).checked, hide = $('#f-hide', card).checked;
            if (!(price > 0) && !soon && !hide) { toast('Add a price above $0, or turn on “Coming soon”.', true); return null; }
            const category = $('#f-cat', card).value;
            const list = scents.filter(s => s.name.trim());
            const out = { ...p, price: price > 0 ? price : 0, category, soon, inside: $('#f-inside', card).value.trim(), tabs: [...card.querySelectorAll('[data-tab]')].filter(t => t.checked && t.dataset.tab !== category).map(t => t.dataset.tab), size: $('#f-size', card).value.trim(), description: $('#f-desc', card).value.trim(), badge: $('#f-badge', card).value.trim(), soldOut: $('#f-sold', card).checked, hidden: soon || hide,
                scents: list.map(s => s.name.trim()), ...Object.fromEntries([['scentImages', 'img'], ['scentNotes', 'note'], ['scentColors', 'color']].map(([k, f]) => [k, Object.fromEntries(list.filter(s => s[f].trim()).map(s => [s.name.trim(), s[f].trim()]))])), image: p.images[0] || '' };
            if (p.displayName) { if (out.scents.length === 1 && out.scents[0] === p.displayName) out.scents = [name]; out.displayName = name; out.name = $('#f-sub', card).value.trim() || name; } else out.name = name;
            out.atlanta = out.scents.length > 1 ? list.filter(s => s.atl).map(s => s.name.trim()) : $('#f-atl', card).checked && !$('#f-atlbox', card).hidden ? [out.scents[0] || title(out)] : [];
            if (!original || original.category !== category) out.type = TYPES[category] || 'butter';
            const was = list.reduce((o, s) => renamed(o, s.was, s.name.trim()), p.scentWas || {});
            if (Object.keys(was).length) out.scentWas = was;
            return out;
        };
        const nextId = () => Math.max(1000, ...cfg.products.map(x => x.id), ...(cfg.trash || []).map(x => x.id)) + 1;
        const finish = note => { closeSheet(); changed(note); render(); };
        $('#done', card).onclick = () => {
            const out = read();
            if (!out) return;
            if (original) cfg.products[cfg.products.indexOf(original)] = out; else cfg.products.push({ ...out, id: nextId() });
            finish((original ? 'Edited ' : 'Added ') + title(out));
        };
        if (original) {
            $('#copy', card).onclick = () => {
                const out = read();
                if (!out) return;
                out[out.displayName ? 'displayName' : 'name'] += ' (copy)';
                cfg.products.splice(cfg.products.indexOf(original) + 1, 0, { ...out, id: nextId(), hidden: true, soon: false });
                finish('Copied ' + title(p)); toast('Copy added. It stays hidden until you turn it on.');
            };
            $('#del', card).onclick = () => {
                cfg.products.splice(cfg.products.indexOf(original), 1);
                (cfg.trash = cfg.trash || []).push({ ...original, deletedAt: new Date().toISOString() });
                finish('Deleted ' + title(p)); toast('Deleted. You can bring it back under Undo and history.');
            };
        }
    }

    /* ---------- ingredient editor: tap a drawing ---------- */
    const ART = { cupuacu: 'Cupuaçu', mango: 'Mango', carrot: 'Carrot', capsule: 'Vitamin capsule', shea: 'Shea nut', cocoa: 'Cocoa', coconut: 'Coconut', jojoba: 'Jojoba', argan: 'Argan', 'argan-hip': 'Argan and rosehip', avocado: 'Avocado', aloe: 'Aloe', castor: 'Castor', beans: 'Beans', tonka: 'Tonka bean', vanilla: 'Vanilla', rose: 'Rose', lavender: 'Lavender', orchid: 'Orchid', ylang: 'Ylang flower', lotus: 'Lotus', tea: 'Leaves', citrus: 'Citrus', grapefruit: 'Grapefruit', peach: 'Peach', fig: 'Fig', anise: 'Star anise', saffron: 'Saffron', wood: 'Wood', drop: 'Drop', sun: 'Sun', spark: 'Spark' };
    const face = x => (x.photo ? `<span class="pic pic-photo"><img src="${esc(x.photo)}" alt=""></span>` : `<span class="pic" style="--c:${esc(x.color)};--k:#000;--g:#000;--l:${esc(x.color)}">${HERBAN.art(x.art || 'spark')}</span>`);
    function editIngredient(list, i, keep) {
        const x = i < 0 ? { id: 'own' + Date.now().toString(36), name: '', symbol: '', art: 'spark', color: '#FFC63F', text: '', jar: false, at: '' } : clone(list[i]);
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${i < 0 ? 'New ingredient' : esc(x.name)}</h2><button class="btn small" data-close>Close</button></div>
        <div class="card stack"><label>Name<input id="g-name" value="${esc(x.name)}" maxlength="60"></label><label>One short line<input id="g-text" value="${esc(x.text)}" maxlength="120" placeholder="Light and never heavy."></label>
        <div class="two"><label>Two letters for the corner<input id="g-symbol" value="${esc(x.symbol)}" maxlength="3" placeholder="Cb"></label><label>Button under it<select id="g-at"><option value="">No button</option>${Object.entries(HERBAN_INGREDIENTS.LINKS).map(([k, [t]]) => `<option value="${k}" ${k === x.at ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
        ${sw('In the jar', x.jar, 'id="g-jar"', 'Also show it on your homepage')}</div>
        <div class="card stack"><h3>Picture</h3><div class="row">${fileBtn('Use my photo', 'id="g-photo"')}<button type="button" class="btn" id="g-nophoto">Use a drawing</button><label class="color">Color<input type="color" id="g-color" value="${esc(x.color.toLowerCase())}"></label></div>
        <div class="arts" id="g-art" role="group" aria-label="Drawing"></div></div>
        ${i >= 0 ? '<button class="btn danger" id="g-del">Remove this ingredient</button>' : ''}
        <div class="sheet-foot"><button class="btn primary" id="g-done">Done</button></div>`);
        const draw = () => {
            $('#g-nophoto', card).hidden = !x.photo;
            $('#g-art', card).innerHTML = x.photo ? `<img class="mine" src="${esc(x.photo)}" alt="Your photo">` : Object.entries(ART).map(([k, t]) => `<button type="button" data-art="${k}" aria-pressed="${k === x.art}" aria-label="${esc(t)}" style="--c:${esc(x.color)};--k:#000;--g:#000;--l:${esc(x.color)}"><svg viewBox="0 0 200 200" aria-hidden="true"><use href="assets/art.svg#${k}"/></svg></button>`).join('');
        };
        draw();
        $('#g-art', card).onclick = e => { const b = e.target.closest('[data-art]'); if (b) { x.art = b.dataset.art; draw(); } };
        $('#g-color', card).oninput = e => { x.color = e.target.value; draw(); };
        $('#g-photo', card).onchange = e => takeFiles(e.target, ([u]) => { x.photo = u; draw(); });
        $('#g-nophoto', card).onclick = () => { delete x.photo; draw(); };
        $('#g-done', card).onclick = () => {
            const v = k => $('#g-' + k, card).value.trim();
            if (!v('name')) return toast('Give it a name first.', true);
            Object.assign(x, { name: v('name'), text: v('text'), symbol: v('symbol') || v('name').replace(/[^a-z]/gi, '').slice(0, 2).replace(/^./, c => c.toUpperCase()), at: v('at'), jar: $('#g-jar', card).checked });
            if (i < 0) list.push(x); else list[i] = x;
            closeSheet(); keep();
        };
        if ($('#g-del', card)) $('#g-del', card).onclick = () => { if (list.length < 2) return toast('Keep at least one ingredient.', true); list.splice(i, 1); closeSheet(); keep(); };
    }

    /* ---------- complexion editor ---------- */
    function editShade(list, i, keep) {
        const s = i < 0 ? { id: 'tone' + Date.now().toString(36), label: '', swatch: '#cc9a6e', profile: '', defaultProduct: 'glaze' } : clone(list[i]);
        const prods = HERBAN_SHADES.products;
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${i < 0 ? 'New tone' : esc(s.label)}</h2><button class="btn small" data-close>Close</button></div>
        <div class="card stack"><div class="row" style="gap:20px;align-items:end"><label style="flex:1">Name<input id="s-label" value="${esc(s.label)}" placeholder="Light Sand"></label><label>Tone<input type="color" id="s-swatch" value="${esc(s.swatch)}"></label></div>
        <label>One short line for them<input id="s-profile" value="${esc(s.profile)}" placeholder="One scoop, whole body." maxlength="60"><span class="muted">About five words. It sits under the name.</span></label>
        <label>Start them with<select id="s-first">${prods.map(p => `<option value="${p.id}" ${p.id === s.defaultProduct ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>
        ${i >= 0 && list.length > 1 ? '<button class="btn danger" id="s-del">Remove this tone</button>' : ''}
        <div class="sheet-foot"><button class="btn primary" id="s-done">Done</button></div>`);
        $('#s-done', card).onclick = () => {
            s.label = $('#s-label', card).value.trim();
            if (!s.label) return toast('Give the tone a name first.', true);
            Object.assign(s, { swatch: $('#s-swatch', card).value, profile: $('#s-profile', card).value.trim(), defaultProduct: $('#s-first', card).value });
            if (i < 0) list.push(s); else list[i] = s;
            closeSheet(); keep();
        };
        if ($('#s-del', card)) $('#s-del', card).onclick = () => { list.splice(i, 1); closeSheet(); keep(); };
    }

    /* ---------- tap-to-edit on the real pages ---------- */
    function wireEditor(frame) {
        const win = frame.contentWindow, doc = frame.contentDocument, H = win.HERBAN;
        if (!H) return;
        H.preview = true;
        const real = H.setConfig;
        const refresh = () => real(clone(cfg));
        H.setConfig = refresh; // the page's own load must not replace unsaved changes
        refresh();
        const css = doc.createElement('style');
        css.textContent = `.pop,.chat-open,.flag{display:none!important}
        [data-e],[data-slot],[data-contact],[data-pid]{cursor:pointer!important}[data-e]:hover,[data-contact]:hover{outline:3px dashed #000!important;outline-offset:3px}
        [contenteditable=true]{outline:4px solid #000!important;outline-offset:4px;box-shadow:0 0 0 8px #fff;cursor:text!important;user-select:text!important}
        .lid-b,.tone-b{display:none}.lid{height:auto;min-height:250px}
        .hero-art{pointer-events:auto!important}.hero h1{z-index:3!important}
        .sea h2{pointer-events:auto!important}.sea h2 span{grid-area:auto!important;opacity:1!important}`;
        doc.head.append(css);
        const tools = $('#tools');
        let active = null;
        const stop = () => { if (!active) return; const el = active; active = null; el.contentEditable = 'false'; el.removeAttribute('contenteditable'); H.applyContent(); };
        const go = (msg, hash) => { stop(); tools.innerHTML = `<span class="muted">${msg}</span><a class="btn small primary" href="#${hash}">Open</a>`; };
        const picture = (src, label) => {
            stop();
            tools.innerHTML = `<b>${esc(label)}</b>${fileBtn('Use my photo', 'id="pic"', 'small primary')}${cfg.siteImages[src] ? '<button class="btn small" id="unpic">Go back to the first one</button>' : ''}`;
            $('#pic').onchange = e => takeFiles(e.target, ([u]) => { cfg.siteImages[src] = u; changed('Photos'); refresh(); picture(src, label); });
            if ($('#unpic')) $('#unpic').onclick = () => { delete cfg.siteImages[src]; changed('Photos'); refresh(); picture(src, label); };
        };
        doc.addEventListener('click', e => {
            const t = e.target;
            if (active && active.contains(t)) return e.preventDefault();
            const nav = t.closest('.links a[href], .foot-links a[href], a.mark');
            if (t.closest('.tabs, .filters, .track-nav')) return; // these only change what is showing
            e.preventDefault(); e.stopPropagation();
            if (nav) {
                const p = nav.getAttribute('href').split(/[.#]/)[0];
                if (PAGES[p]) { stop(); $('#page').value = p; frame.src = p + '.html'; }
                return;
            }
            const text = t.closest('[data-e]'), prod = t.closest('[data-pid]'), spot = t.closest('[data-slot]');
            if (spot && !(text && spot.contains(text))) return picture(spot.dataset.slot, (SPOTS.find(x => x[0] === spot.dataset.slot) || [0, 'Picture'])[1]);
            if (prod) { stop(); const p = cfg.products.find(x => x.id === Number(prod.dataset.pid)), in_ = t.closest('[data-scent]') || prod.querySelector('[data-scent]'); return p && openItem(p, prod.dataset.s || (in_ && in_.dataset.scent)); }
            if (t.closest('#lids article, #mix')) return go('This comes from your ingredient list.', 'ingredients');
            if (t.closest('#words, #said')) return go('These are your reviews.', 'reviews');
            if (t.closest('#banner-text')) return go('This is your top banner.', 'banner');
            if (t.closest('#skin-spectrum-console')) return go('This is your complexion chart.', 'shades');
            if (t.closest('[data-contact]')) return go('This is your contact info.', 'contact');
            if (!text) return stop();
            stop();
            active = text;
            text.contentEditable = 'true';
            text.focus();
            const key = text.dataset.e;
            tools.innerHTML = '<b>Type to change the words</b><button class="btn small" id="t-reset">Original words</button><button class="btn small primary" id="t-done">Done</button>';
            text.oninput = () => { cfg.content[key] = text.innerHTML; changed('Words on ' + PAGES[$('#page').value]); };
            $('#t-done').onclick = () => { stop(); tools.innerHTML = '<span class="muted">Tap something else, or save.</span>'; };
            $('#t-reset').onclick = () => { delete cfg.content[key]; stop(); changed('Words'); tools.innerHTML = '<span class="muted">Original words are back.</span>'; };
        }, true);
        doc.addEventListener('keydown', e => { if (active && e.key === 'Enter') { e.preventDefault(); doc.execCommand('insertLineBreak'); } }, true);
        doc.addEventListener('paste', e => { if (active) { e.preventDefault(); doc.execCommand('insertText', false, e.clipboardData.getData('text/plain')); } }, true);
        doc.addEventListener('submit', e => e.preventDefault(), true);
        wireEditor.refresh = refresh;
    }

    /* ---------- routing and sign in ---------- */
    function render() {
        if (!cfg) return;
        const id = screens[location.hash.slice(1)] ? location.hash.slice(1) : 'home';
        $('#nav').innerHTML = [['home', 'Home'], ...SECTIONS].map(([k, l]) => `<a href="#${k}" ${k === id ? 'aria-current="page"' : ''}>${l}</a>`).join('');
        if (id === 'edit' && $('#frame')) return wireEditor.refresh && wireEditor.refresh();
        view.oninput = view.onchange = view.onclick = null;
        screens[id]();
    }
    addEventListener('hashchange', () => { closeSheet(); view.innerHTML = ''; render(); scrollTo(0, 0); });

    async function load() {
        const fresh = await api('admin/config');
        cfg = fresh; saved = JSON.stringify(cfg); HERBAN.config = cfg; notes.clear();
        $('#gate').hidden = true; $('#app').hidden = false;
        changed(); render();
    }
    async function signOut() {
        token = ''; sessionStorage.removeItem('herbanAdminToken');
        $('#app').hidden = true; $('#savebar').hidden = true; $('#gate').hidden = false;
        const form = $('#gate-form');
        form.username.value = localStorage.getItem('herbanAdminUser') || '';
        let setup = false, door = {};
        try { door = await (await fetch('/api/admin-status')).json(); setup = !door.configured; } catch (e) { /* show sign in */ }
        if (setup) { $('#gate-title').textContent = 'Create your admin login'; $('#gate-help').textContent = 'Pick a username and a password of at least 8 characters.'; $('button', form).textContent = 'Create login'; }
        const enter = async body => {
            const err = $('#gate-error');
            err.hidden = true;
            try {
                const res = await fetch('/api/' + (setup ? 'admin-setup' : 'login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'That did not work. Try again.');
                token = data.token; sessionStorage.setItem('herbanAdminToken', token);
                if (data.username) localStorage.setItem('herbanAdminUser', data.username);
                form.password.value = '';
                if (cfg) { $('#gate').hidden = true; $('#app').hidden = false; changed(); } else await load();
            } catch (x) { err.textContent = x.message; err.hidden = false; }
        };
        form.onsubmit = e => { e.preventDefault(); enter({ username: form.username.value, password: form.password.value }); };
        // Only the preview copy has this door. The live store's server does not know it.
        if (door.preview && !$('#test-in')) {
            $('#gate-help').insertAdjacentHTML('beforebegin', '<button type="button" class="btn primary wide" id="test-in">Open the test admin</button><p class="muted">No password needed. The orders and messages are made up, and nothing here touches the live store.</p><hr>');
            $('#test-in').onclick = () => enter({ test: true });
        }
        if (door.preview && wantsTest) { wantsTest = false; enter({ test: true }); }
    }
    if (token) load().catch(e => { if (token) { $('#app').hidden = false; view.innerHTML = `<div class="card stack"><h2>Could not load your site</h2><p>${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Try again</button></div>`; } });
    else signOut();
})();
