(function () {
    'use strict';
    const $ = (s, r = document) => r.querySelector(s);
    const { esc, money, isStockImage } = HERBAN;
    HERBAN.preview = true;
    const clone = o => JSON.parse(JSON.stringify(o));
    const view = $('#view');
    let token = sessionStorage.getItem('herbanAdminToken') || '';
    let cfg = null, saved = null, notes = new Set(), inbox = null;

    const CATS = { glaze: 'Body glaze', limited: 'Limited edition', oil: 'Body oil', men: 'For him', raw: 'Raw butters', carrier: 'Carrier oils' };
    const TYPES = { glaze: 'butter', limited: 'butter', oil: 'oil', men: 'men_glaze', raw: 'raw', carrier: 'carrier_oil' };
    const PAGES = { index: 'Home', shop: 'Shop', about: 'About', ingredients: 'Ingredients', journal: 'Journal', contact: 'Contact', 'shipping-returns': 'Shipping & returns' };
    const POPUPS = [
        { id: 'atlanta', badge: 'LIMITED EDITION DROP', title: 'The Atlanta Collection', description: 'Three new glazes. One iconic city. Be first to shop & glow.', buttonText: 'NOTIFY ME & GET EARLY ACCESS', ctaText: 'SHOP THE ATLANTA COLLECTION' },
        { id: 'masterclass', badge: 'FREE RITUAL GUIDE', title: 'Your Glow Skincare Routine', description: 'Get our proprietary 5-step ritual for intense hydration & ashiness protection. Sent to your inbox.', buttonText: 'DOWNLOAD FREE GLOW GUIDE', ctaText: 'EXPLORE THE RITUAL FORMULAS' },
        { id: 'discount', badge: 'EXCLUSIVE WELCOME', title: 'Get 15% Off Your First Order', description: 'Join the Herban Inner Circle. Unlock skincare tips, VIP launches, and 15% off your first luxury ritual.', buttonText: 'CLAIM MY 15% DISCOUNT', ctaText: 'SHOP NEW ARRIVALS' }
    ];
    const SECTIONS = [
        ['edit', 'Edit your pages', 'Tap any words or picture on your site and change it'],
        ['products', 'Products', 'Prices, photos, scents, sold out, add or remove'],
        ['photos', 'Photos', 'See every picture on the site and swap it'],
        ['contact', 'Contact info', 'Email, phone, address, hours, social links'],
        ['shades', 'Complexion chart', 'Skin tones shown on your homepage'],
        ['banner', 'Banner and popups', 'Top message and the welcome popups'],
        ['layout', 'Homepage sections', 'Show or hide parts of the homepage'],
        ['look', 'Colors and fonts', 'Your brand look'],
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
            const waiting = cfg.products.filter(p => !p.hidden && HERBAN.productImages(p).every(HERBAN.isHidden)).length;
            const info = {
                products: `${cfg.products.length} products` + (waiting ? `, ${waiting} need a real photo` : ''),
                contact: [cfg.contact.email, cfg.contact.phone || 'no phone yet'].filter(Boolean).join(' · ')
            };
            view.innerHTML = `<h1>What do you want to change?</h1><div class="menu">${SECTIONS.map(([id, t, d], i) => `<a href="#${id}" class="${i ? '' : 'lead'}"><b>${t}</b><span>${esc(info[id] || d)}</span><i>›</i></a>`).join('')}</div>
            <button class="btn" id="out" style="margin-top:22px">Sign out</button>`;
            $('#out').onclick = () => { if (!isDirty() || confirm('You have unsaved changes. Sign out anyway?')) { cfg = null; signOut(); } };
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
            const groups = Object.entries(CATS).map(([k, label]) => [label, cfg.products.filter(p => p.category === k)]).filter(g => g[1].length);
            const other = cfg.products.filter(p => !CATS[p.category]);
            if (other.length) groups.push(['Other', other]);
            view.innerHTML = head('Products', 'Tap a product to change anything about it.', '<button class="btn primary" id="add">Add product</button>') +
                groups.map(([label, list]) => `<h2 class="group">${label}</h2><div class="list wide">${list.map(p => `
                <button class="item" data-id="${p.id}"><img src="${esc(HERBAN.productImage(p, (p.scents || [])[0]))}" alt="${esc(title(p))}"><span><b>${esc(title(p))}</b><span class="muted">${money(p.price)} · ${esc(p.size)}${p.scents.length > 1 ? ` · ${p.scents.length} scents` : ''}</span><br>
                ${p.hidden ? '<span class="tag bad">Hidden</span>' : ''} ${p.soldOut ? '<span class="tag bad">Sold out</span>' : ''} ${HERBAN.productImages(p).every(HERBAN.isHidden) ? '<span class="tag">Needs a photo</span>' : ''}</span><span class="muted">Edit</span></button>`).join('')}</div>`).join('');
            view.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => editProduct(Number(b.dataset.id)); });
            $('#add').onclick = () => editProduct(null);
        },

        async photos() {
            const top = () => head('Photos', 'Every picture on your pages. Product pictures are changed inside each product.') +
                `<div class="card">${sw('Hide AI pictures', cfg.hideStockImages, 'id="hide"', 'Until you add a real photo, a simple Herban Alchemy card shows in its place.')}</div>`;
            view.innerHTML = top() + '<p class="muted group">Loading your pictures…</p>';
            const found = new Map();
            await Promise.all(Object.keys(PAGES).map(async page => {
                const doc = new DOMParser().parseFromString(await (await fetch(page + '.html')).text(), 'text/html');
                doc.querySelectorAll('img[src]').forEach(img => {
                    const src = img.getAttribute('src');
                    if (!/^assets\//.test(src)) return;
                    if (!found.has(src)) found.set(src, { label: /logo/.test(src) ? 'Logo' : img.getAttribute('alt') || 'Picture', pages: new Set() });
                    found.get(src).pages.add(PAGES[page]);
                });
            }));
            if (location.hash !== '#photos') return;
            const cell = (src, label, where) => {
                const mine = cfg.siteImages[src];
                const stock = !mine && src !== 'hero' && isStockImage(src);
                const shown = src === 'hero' ? (mine || HERBAN.tile('Main picture')) : HERBAN.image(src, label);
                return `<div class="photo"><img src="${esc(shown)}" alt="${esc(label)}"><div><b>${esc(label)}</b><span class="muted">${esc(where)}</span>
                <span>${mine ? '<span class="tag ok">Your photo</span>' : stock ? `<span class="tag">${cfg.hideStockImages ? 'AI picture hidden' : 'AI picture'}</span>` : src === 'hero' ? '<span class="tag">No photo yet</span>' : ''}</span>
                ${fileBtn(mine ? 'Change photo' : 'Add your photo', `data-src="${esc(src)}"`)}${mine ? `<button class="btn" data-reset="${esc(src)}">Remove</button>` : ''}</div></div>`;
            };
            const draw = () => {
                view.innerHTML = top() + `<h2 class="group">On your pages</h2><div class="photos">${cell('hero', 'Main homepage picture', 'Behind the big title')}${[...found].map(([src, f]) => cell(src, f.label, f.pages.size > 3 ? 'Every page' : [...f.pages].join(', '))).join('')}</div>
                <h2 class="group">Product pictures</h2><div class="photos">${cfg.products.map(p => `<div class="photo"><img src="${esc(HERBAN.productImage(p, (p.scents || [])[0]))}" alt="${esc(title(p))}"><div><b>${esc(title(p))}</b><button class="btn" data-id="${p.id}">Change photos</button></div></div>`).join('')}</div>`;
                $('#hide').onchange = e => { cfg.hideStockImages = e.target.checked; changed('AI pictures'); draw(); };
                view.querySelectorAll('[data-src]').forEach(i => { i.onchange = () => takeFiles(i, ([url]) => { cfg.siteImages[i.dataset.src] = url; changed('Photos'); draw(); }); });
                view.querySelectorAll('[data-reset]').forEach(b => { b.onclick = () => { delete cfg.siteImages[b.dataset.reset]; changed('Photos'); draw(); }; });
                view.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => editProduct(Number(b.dataset.id)); });
            };
            draw();
        },

        contact() {
            const c = cfg.contact, so = cfg.footer.socials = cfg.footer.socials || {};
            const f = (k, label, type, hint = '') => `<label>${label}<input type="${type}" data-c="${k}" value="${esc(c[k])}">${hint ? `<small>${hint}</small>` : ''}</label>`;
            view.innerHTML = head('Contact info', 'This updates everywhere on your site. Anything you leave empty is not shown.') + `<div class="stack">
            <div class="card stack">${f('email', 'Email', 'email')}${f('phone', 'Phone', 'tel')}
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
                `<div class="list">${list.map((s, i) => `<div class="item" style="cursor:default"><span class="sw" style="background:radial-gradient(circle at 30% 30%,${esc(s.ring)},${esc(s.swatch)})"></span><span><b>${esc(s.label)}</b><span class="muted">${esc(s.short)}</span></span>
                <span class="row"><button class="btn small" data-up="${i}" ${i ? '' : 'disabled'} aria-label="Move ${esc(s.label)} up">↑</button><button class="btn small" data-i="${i}">Edit</button></span></div>`).join('')}</div>`;
            const keep = () => { cfg.shades = list; changed('Complexion chart'); screens.shades(); };
            view.querySelectorAll('[data-up]').forEach(b => { b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; keep(); }; });
            view.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => editShade(list, +b.dataset.i, keep); });
            $('#add').onclick = () => editShade(list, -1, keep);
        },

        banner() {
            const b = cfg.banner = cfg.banner || {};
            const pops = cfg.popups || clone(POPUPS).map(p => ({ ...p, enabled: true }));
            view.innerHTML = head('Banner and popups', 'The message across the top of your homepage, and the welcome popups that take turns.') + `<div class="stack">
            <div class="card stack">${sw('Show the top banner', b.enabled, 'data-b="enabled"')}<label>Message<input data-b="text" value="${esc(b.text)}"></label>
            <label>Where it goes when tapped<select data-b="link"><option value="">Nowhere</option>${Object.entries(PAGES).map(([k, v]) => `<option value="${k}.html" ${b.link === k + '.html' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
            <div class="row"><label>Background<input type="color" data-b="bgColor" value="${esc(b.bgColor || '#111111')}"></label><label>Words<input type="color" data-b="textColor" value="${esc(b.textColor || '#ffffff')}"></label></div></div>
            ${pops.map((p, i) => `<div class="card stack">${sw('Popup: ' + esc(p.title), p.enabled, `data-p="${i}" data-k="enabled"`)}
            ${[['title', 'Title'], ['badge', 'Small line above'], ['description', 'Message'], ['buttonText', 'Sign-up button'], ['ctaText', 'Shop button']].map(([k, l]) => `<label>${l}<input data-p="${i}" data-k="${k}" value="${esc(p[k])}"></label>`).join('')}</div>`).join('')}</div>`;
            view.oninput = e => {
                const d = e.target.dataset, v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
                if (d.b) { b[d.b] = v; changed('Banner'); }
                if (d.p) { pops[d.p][d.k] = v; cfg.popups = pops; changed('Popups'); }
            };
        },

        layout() {
            const p = cfg.placements = cfg.placements || {};
            const rows = [['mensCollection', "The Men's Collection"], ['rawIngredients', 'Raw Shea and Mango Butter'], ['carrierOils', 'Luxury Carrier Oils'], ['scentQuiz', 'Find your scent quiz'], ['shades', 'Complexion chart'], ['limited', 'Atlanta Collection'], ['scents', 'Signature scents']];
            view.innerHTML = head('Homepage sections', 'Turn a section off to hide it. Nothing is deleted. A product section also hides itself when it has no products.') + `<div class="card">${rows.map(([k, l]) => sw(l, p[k] !== false, `data-k="${k}"`)).join('')}</div>`;
            view.onchange = e => { p[e.target.dataset.k] = e.target.checked; changed('Homepage sections'); };
        },

        look() {
            const t = cfg.theme = cfg.theme || {};
            view.innerHTML = head('Colors and fonts', 'Save, then view your site to see it everywhere.') + `<div class="card stack">
            <div class="row" style="gap:20px">${[['primaryColor', 'Buttons', '#111111'], ['accentColor', 'Gold accents', '#C5A26F'], ['backgroundColor', 'Background', '#FAF7F2'], ['textColor', 'Words', '#111111']].map(([k, l, d]) => `<label>${l}<input type="color" data-k="${k}" value="${esc(t[k] || d)}"></label>`).join('')}</div>
            <label>Fonts<select data-k="fontPairing">${[['playfair-inter', 'Playfair and Inter (classic)'], ['lora-outfit', 'Lora and Outfit (soft)'], ['outfit', 'Outfit (modern)']].map(([k, l]) => `<option value="${k}" ${t.fontPairing === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <button class="btn" id="reset">Go back to the original colors</button></div>`;
            view.oninput = e => { if (e.target.dataset.k) { t[e.target.dataset.k] = e.target.value; changed('Colors and fonts'); } };
            $('#reset').onclick = () => { Object.assign(t, { primaryColor: '#111111', accentColor: '#C5A26F', backgroundColor: '#FAF7F2', textColor: '#111111', fontPairing: 'playfair-inter' }); changed('Colors and fonts'); screens.look(); };
        },

        async inbox() {
            view.innerHTML = head('Inbox', 'Messages from your contact page and people who joined your email list.') + '<p class="muted">Loading…</p>';
            try { inbox = await api('leads'); } catch (e) { return toast(e.message, true); }
            if (location.hash !== '#inbox') return;
            const msgs = (inbox.messages || []).slice().reverse(), leads = (inbox.leads || []).slice().reverse();
            const when = t => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            view.innerHTML = head('Inbox', 'Messages from your contact page and people who joined your email list.') + `
            <h2 class="group">Messages</h2><div class="list">${msgs.map(m => `<div class="card stack"><div><b>${esc(m.name || m.email)}</b><p class="muted">${esc([m.subject, when(m.timestamp)].filter(Boolean).join(' · '))}</p></div><p class="msg">${esc(m.message)}</p><div class="row"><a class="btn small" href="mailto:${esc(encodeURIComponent(m.email).replace('%40', '@'))}">Reply by email</a><button class="btn small danger" data-del="${esc(m.id)}">Delete</button></div></div>`).join('') || '<p class="card muted">No messages yet. New ones from your contact page will show here.</p>'}</div>
            <div class="row between group"><h2>Email list (${leads.length})</h2>${leads.length ? '<button class="btn small" id="csv">Download list</button>' : ''}</div>
            <div class="card">${leads.length ? `<table class="table">${leads.map(l => `<tr><td>${esc(l.email)}<br><span class="muted">${esc(l.variantTitle || '')} · ${when(l.timestamp)}</span></td><td style="text-align:right"><button class="btn small danger" data-del="${esc(l.id)}" aria-label="Remove ${esc(l.email)}">Remove</button></td></tr>`).join('')}</table>` : '<p class="muted">Nobody has signed up yet.</p>'}</div>`;
            view.querySelectorAll('[data-del]').forEach(b => { b.onclick = async () => { if (!confirm('Delete this? It cannot be undone.')) return; try { await api('leads?id=' + encodeURIComponent(b.dataset.del), { method: 'DELETE' }); screens.inbox(); } catch (e) { toast(e.message, true); } }; });
            if (leads.length) $('#csv').onclick = () => {
                const q = v => { v = String(v || ''); return '"' + (/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"'; };
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([['Email,Signed up from,Date', ...leads.map(l => [l.email, l.variantTitle, l.timestamp].map(q).join(','))].join('\n')], { type: 'text/csv' }));
                a.download = 'herban-email-list.csv'; a.click();
            };
        },

        async undo() {
            const trash = () => (cfg.trash || []).map((p, i) => `<div class="item" style="cursor:default"><img src="${esc(HERBAN.productImage(p))}" alt="${esc(title(p))}"><span><b>${esc(title(p))}</b><span class="muted">${money(p.price)}</span></span><button class="btn small" data-back="${i}">Bring back</button></div>`).reverse().join('') || '<p class="card muted">Nothing here. Products you delete can be brought back from this page.</p>';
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

    /* ---------- product editor ---------- */
    function editProduct(id) {
        const original = id == null ? null : cfg.products.find(p => p.id === id);
        const p = original ? clone(original) : { id: null, category: 'glaze', name: '', price: '', size: '8 oz', description: '', scents: [], images: [] };
        p.images = p.images && p.images.length ? p.images : [p.image].filter(Boolean);
        p.scentImages = p.scentImages || {};
        const scents = (p.scents || []).map(name => ({ name, img: p.scentImages[name] || '' }));
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${original ? esc(title(p)) : 'New product'}</h2><button class="btn small" data-close>Close</button></div>
        <div class="card stack"><h3>Photos</h3><div class="shots" id="shots"></div>${fileBtn('Add photos', 'multiple id="addshot"', 'primary')}</div>
        <div class="card stack"><label>Name<input id="f-name" value="${esc(title(p))}"></label>${p.displayName ? `<label>Small line under the name<input id="f-sub" value="${esc(p.name)}"></label>` : ''}
        <div class="two"><label>Price ($)<input id="f-price" type="number" min="0" step="0.01" inputmode="decimal" value="${esc(p.price)}"></label><label>Size<input id="f-size" value="${esc(p.size)}"></label></div>
        <label>Description<textarea id="f-desc" rows="4">${esc(p.description)}</textarea></label>
        <div class="two"><label>Section<select id="f-cat">${Object.entries({ ...CATS, ...(CATS[p.category] ? {} : { [p.category]: p.category }) }).map(([k, l]) => `<option value="${esc(k)}" ${k === p.category ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label><label>Badge<input id="f-badge" value="${esc(p.badge)}" placeholder="NEW, BEST SELLER"></label></div></div>
        <div class="card stack"><h3>Scents</h3><p class="muted">Leave empty if there is only one kind. Each scent can have its own photo.</p><div class="stack" id="scents"></div><button class="btn" id="addscent">Add a scent</button></div>
        <div class="card">${sw('Sold out', p.soldOut, 'id="f-sold"', 'Stays on the site, but nobody can buy it')}${sw('Hide from the site', p.hidden, 'id="f-hide"')}</div>
        ${original ? '<div class="row"><button class="btn" id="copy">Make a copy</button><button class="btn danger" id="del">Delete product</button></div>' : ''}
        <div class="sheet-foot"><button class="btn primary" id="done">${original ? 'Done' : 'Add product'}</button></div>`);
        const label = () => $('#f-name', card).value || 'Product';
        const drawShots = () => {
            $('#shots', card).innerHTML = p.images.map((s, i) => `<div class="shot">${i ? '' : '<span class="tag ok">Main</span>'}<img src="${esc(HERBAN.image(s, label()))}" alt="Photo ${i + 1}">${i ? `<button class="btn" data-main="${i}">Make main</button>` : ''}${fileBtn('Swap', `data-swap="${i}"`)}<button class="btn danger" data-rm="${i}">Remove</button></div>`).join('') || '<p class="muted">No photos yet.</p>';
            $('#shots', card).querySelectorAll('[data-main]').forEach(b => { b.onclick = () => { p.images.unshift(...p.images.splice(+b.dataset.main, 1)); drawShots(); }; });
            $('#shots', card).querySelectorAll('[data-rm]').forEach(b => { b.onclick = () => { p.images.splice(+b.dataset.rm, 1); drawShots(); }; });
            $('#shots', card).querySelectorAll('[data-swap]').forEach(n => { n.onchange = () => takeFiles(n, ([u]) => { p.images[+n.dataset.swap] = u; drawShots(); }); });
        };
        const drawScents = () => {
            $('#scents', card).innerHTML = scents.map((s, i) => `<div class="scent"><img src="${esc(s.img ? HERBAN.image(s.img, s.name) : HERBAN.productImage({ ...p, image: p.images[0], scentImages: {} }, s.name))}" alt="${esc(s.name)}"><input value="${esc(s.name)}" data-n="${i}" aria-label="Scent name">${fileBtn('Photo', `data-si="${i}"`)}<button class="btn danger" data-sr="${i}" aria-label="Remove ${esc(s.name)}">✕</button></div>`).join('');
            card.querySelectorAll('[data-n]').forEach(n => { n.oninput = () => { scents[+n.dataset.n].name = n.value; }; });
            card.querySelectorAll('[data-sr]').forEach(b => { b.onclick = () => { scents.splice(+b.dataset.sr, 1); drawScents(); }; });
            card.querySelectorAll('[data-si]').forEach(n => { n.onchange = () => takeFiles(n, ([u]) => { scents[+n.dataset.si].img = u; drawScents(); }); });
        };
        drawShots(); drawScents();
        $('#addshot', card).onchange = e => takeFiles(e.target, urls => {
            // A first real photo takes the place of the AI artwork instead of sitting behind it.
            p.images = p.images.every(isStockImage) ? urls : [...p.images, ...urls];
            drawShots(); drawScents();
        });
        $('#addscent', card).onclick = () => { scents.push({ name: '', img: '' }); drawScents(); card.querySelector(`[data-n="${scents.length - 1}"]`).focus(); };
        const read = () => {
            const name = $('#f-name', card).value.trim(), price = Math.round(parseFloat($('#f-price', card).value) * 100) / 100;
            if (!name) { toast('Give the product a name first.', true); return null; }
            if (!(price > 0)) { toast('Add a price above $0.', true); return null; }
            const category = $('#f-cat', card).value;
            const list = scents.filter(s => s.name.trim());
            const out = { ...p, price, category, size: $('#f-size', card).value.trim(), description: $('#f-desc', card).value.trim(), badge: $('#f-badge', card).value.trim(), soldOut: $('#f-sold', card).checked, hidden: $('#f-hide', card).checked,
                scents: list.map(s => s.name.trim()), scentImages: Object.fromEntries(list.filter(s => s.img).map(s => [s.name.trim(), s.img])), image: p.images[0] || '' };
            if (p.displayName) { if (out.scents.length === 1 && out.scents[0] === p.displayName) out.scents = [name]; out.displayName = name; out.name = $('#f-sub', card).value.trim() || name; } else out.name = name;
            if (!original || original.category !== category) out.type = TYPES[category] || 'butter';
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
                cfg.products.splice(cfg.products.indexOf(original) + 1, 0, { ...out, id: nextId(), hidden: true });
                finish('Copied ' + title(p)); toast('Copy added. It stays hidden until you turn it on.');
            };
            $('#del', card).onclick = () => {
                cfg.products.splice(cfg.products.indexOf(original), 1);
                (cfg.trash = cfg.trash || []).push({ ...original, deletedAt: new Date().toISOString() });
                finish('Deleted ' + title(p)); toast('Deleted. You can bring it back under Undo and history.');
            };
        }
    }

    /* ---------- complexion editor ---------- */
    function editShade(list, i, keep) {
        const s = i < 0 ? { id: 'tone' + Date.now().toString(36), label: '', short: '', swatch: '#c08f63', ring: '#dbb48a', profile: '', traits: [], metrics: { hydration: 85, luminosity: 85, barrier: 85, comfort: 90 }, scores: { glaze: 3, oil: 2, shea: 2, mango: 2, atlanta: 2 }, defaultProduct: 'glaze' } : clone(list[i]);
        const prods = HERBAN_SHADES.products;
        const card = sheet(`<div class="sheet-head"><h2 id="sheet-title">${i < 0 ? 'New tone' : esc(s.label)}</h2><button class="btn small" data-close>Close</button></div>
        <div class="card stack"><div class="two"><label>Name<input id="s-label" value="${esc(s.label)}" placeholder="Light Sand"></label><label>Short name<input id="s-short" value="${esc(s.short)}" placeholder="Sand"></label></div>
        <div class="row" style="gap:20px"><label>Tone<input type="color" id="s-swatch" value="${esc(s.swatch)}"></label><label>Highlight<input type="color" id="s-ring" value="${esc(s.ring)}"></label></div>
        <label>What you want to tell them<textarea id="s-profile" rows="4">${esc(s.profile)}</textarea></label><label>Quick points<textarea id="s-traits" rows="3">${esc((s.traits || []).join('\n'))}</textarea><small>One per line</small></label></div>
        <div class="card stack"><h3>How well each product fits</h3><div class="scores">${prods.map(p => `<label for="sc-${p.id}">${esc(p.label)}</label><select id="sc-${p.id}">${[[3, 'Best match'], [2, 'Good'], [1, 'Extra']].map(([v, l]) => `<option value="${v}" ${(s.scores || {})[p.id] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`).join('')}</div>
        <label>Show this product first<select id="s-first">${prods.map(p => `<option value="${p.id}" ${p.id === s.defaultProduct ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label></div>
        ${i >= 0 && list.length > 1 ? '<button class="btn danger" id="s-del">Remove this tone</button>' : ''}
        <div class="sheet-foot"><button class="btn primary" id="s-done">Done</button></div>`);
        $('#s-done', card).onclick = () => {
            s.label = $('#s-label', card).value.trim();
            if (!s.label) return toast('Give the tone a name first.', true);
            Object.assign(s, { short: $('#s-short', card).value.trim() || s.label.split(' ').pop(), swatch: $('#s-swatch', card).value, ring: $('#s-ring', card).value, profile: $('#s-profile', card).value.trim(), traits: $('#s-traits', card).value.split('\n').map(t => t.trim()).filter(Boolean), defaultProduct: $('#s-first', card).value, scores: Object.fromEntries(prods.map(p => [p.id, +$('#sc-' + p.id, card).value])) });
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
        css.textContent = `#launch-modal,#cookie-banner,#herban-chatbot-root{display:none!important}
        [data-e],img,[data-contact]{cursor:pointer!important}[data-e]:hover,img:hover,[data-contact]:hover{outline:2px dashed #b08d57!important;outline-offset:3px}
        [contenteditable=true]{outline:3px solid #b08d57!important;outline-offset:4px;cursor:text!important;user-select:text!important}
        html.ha-motion [data-reveal],html.ha-motion [data-reveal-item],.glow-reveal{opacity:1!important;translate:none!important;transform:none!important}`;
        doc.head.append(css);
        const tools = $('#tools');
        let active = null;
        const stop = () => { if (!active) return; const el = active; active = null; el.contentEditable = 'false'; el.removeAttribute('contenteditable'); H.applyContent(); };
        const go = (msg, hash) => { stop(); tools.innerHTML = `<span class="muted">${msg}</span><a class="btn small primary" href="#${hash}">Open</a>`; };
        const picture = (src, label) => {
            stop();
            tools.innerHTML = `<b>${esc(label)}</b>${fileBtn('Use my photo', 'id="pic"', 'small primary')}${cfg.siteImages[src] ? '<button class="btn small" id="unpic">Remove my photo</button>' : ''}`;
            $('#pic').onchange = e => takeFiles(e.target, ([u]) => { cfg.siteImages[src] = u; changed('Photos'); refresh(); picture(src, label); });
            if ($('#unpic')) $('#unpic').onclick = () => { delete cfg.siteImages[src]; changed('Photos'); refresh(); picture(src, label); };
        };
        doc.addEventListener('click', e => {
            const t = e.target;
            if (active && active.contains(t)) return e.preventDefault();
            const nav = t.closest('nav a[href], #mobile-menu a[href]');
            if (t.closest('nav button')) return;
            e.preventDefault(); e.stopPropagation();
            if (nav) {
                const p = nav.getAttribute('href').split(/[.#]/)[0];
                if (PAGES[p]) { stop(); $('#page').value = p; frame.src = p + '.html'; }
                return;
            }
            const text = t.closest('[data-e]'), prod = t.closest('[data-pid]');
            if (prod) { stop(); return editProduct(Number(prod.dataset.pid)); }
            if (t.closest('#banner-text')) return go('This is your top banner.', 'banner');
            if (t.closest('#skin-spectrum-console')) return go('This is your complexion chart.', 'shades');
            if (t.closest('[data-contact]')) return go('This is your contact info.', 'contact');
            if (t.tagName === 'IMG' && t.id !== 'hero-img') return picture(t.dataset.orig || t.getAttribute('src'), t.alt || 'Picture');
            if (!text) { if (t.closest('#hero')) picture('hero', 'Main homepage picture'); else stop(); return; }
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
        view.oninput = view.onchange = null;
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
        let setup = false;
        try { setup = !(await (await fetch('/api/admin-status')).json()).configured; } catch (e) { /* show sign in */ }
        if (setup) { $('#gate-title').textContent = 'Create your admin login'; $('#gate-help').textContent = 'Pick a username and a password of at least 8 characters.'; $('button', form).textContent = 'Create login'; }
        form.onsubmit = async e => {
            e.preventDefault();
            const err = $('#gate-error');
            err.hidden = true;
            try {
                const res = await fetch('/api/' + (setup ? 'admin-setup' : 'login'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: form.username.value, password: form.password.value }) });
                const data = await res.json();
                if (!res.ok) throw new Error(data.error || 'That did not work. Try again.');
                token = data.token; sessionStorage.setItem('herbanAdminToken', token);
                if (data.username) localStorage.setItem('herbanAdminUser', data.username);
                form.password.value = '';
                if (cfg) { $('#gate').hidden = true; $('#app').hidden = false; changed(); } else await load();
            } catch (x) { err.textContent = x.message; err.hidden = false; }
        };
    }
    if (token) load().catch(e => { if (token) { $('#app').hidden = false; view.innerHTML = `<div class="card stack"><h2>Could not load your site</h2><p>${esc(e.message)}</p><button class="btn primary" onclick="location.reload()">Try again</button></div>`; } });
    else signOut();
})();
