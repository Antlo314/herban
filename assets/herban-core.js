/**
 * Herban core: makes every page follow what is saved in the admin.
 * Loaded in <head> so prices, pictures and wording are right on first paint.
 *  - products: config.products, with a color and a picture for every scent
 *  - photos:   her own uploads (api/media/...). Until a product has one, a 3D shot of its packaging stands in.
 *  - wording:  config.content {"home.some-key": "text"} for elements with data-e
 *  - contact:  config.contact for elements with data-contact
 */
(function (root) {
    'use strict';
    /** Files shipped with the site are not her own photos. */
    const isStockImage = src => !src || /^\/?assets\//i.test(src) || /^data:/i.test(src);

    /** Which packaging shot stands in for a product that has no photo yet. */
    function packFor(p) {
        const n = `${p.name || ''} ${p.displayName || ''}`.toLowerCase(), c = p.category || '', t = p.type || '';
        let f = 'jar';
        if (c === 'men' || /^men/.test(t)) f = 'jar-black';
        else if (c === 'raw' || t === 'raw') f = /mango/.test(n) ? 'pouch-mango' : 'pouch-shea';
        else if (c === 'carrier' || t === 'carrier_oil') f = 'drop-' + (/black castor/.test(n) ? 'black-castor' : (n.match(/aloe|avocado|castor/) || [])[0] || (/shea/.test(n) ? 'shea-nut' : /vitamin|tocopherol/.test(n) ? 'vitamin-e' : 'argan'));
        else if (c === 'oil' || t === 'oil') f = 'oil';
        return `assets/pack/${f}.webp`;
    }
    if (typeof module !== 'undefined' && module.exports) { module.exports = { isStockImage, packFor }; return; }

    const CACHE = 'herbanConfigCache';
    const H = root.HERBAN = { config: null, isStockImage, packFor };
    try { H.config = JSON.parse(localStorage.getItem(CACHE)); } catch (e) { /* first visit */ }

    const esc = H.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    /** The carrier's own page for a package. Empty for a carrier we don't know. */
    const TRACK = { USPS: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=', UPS: 'https://www.ups.com/track?tracknum=', FedEx: 'https://www.fedex.com/fedextrack/?trknbr=', DHL: 'https://www.dhl.com/us-en/home/tracking.html?tracking-id=' };
    H.trackUrl = (carrier, number) => (number && TRACK[carrier] ? TRACK[carrier] + encodeURIComponent(String(number).replace(/\s+/g, '')) : '');
    H.money = n => { n = Number(n) || 0; return '$' + (Number.isInteger(n) ? n : n.toFixed(2)); };

    /* ---------- products ---------- */
    H.title = p => p.displayName || p.name;
    H.products = category => ((H.config && H.config.products) || []).filter(p => !p.hidden && (!category || p.category === category));
    H.findProduct = item => {
        const list = H.products();
        const same = list.filter(p => p.name === item.name || p.displayName === item.name);
        return list.find(p => item.pid != null && p.id === item.pid) || same.find(p => item.scent && (p.scents || []).includes(item.scent)) || same[0] || null;
    };

    /* ---------- color: every scent gets its own ---------- */
    const HUES = [
        [/lenox/, '#FC7ABA'], [/peach/, '#FF9C62'], [/auburn/, '#FFC63F'], [/lithonia|stankon/, '#CFE02E'], [/mango/, '#FFB02E'], [/orchid/, '#E7B8F2'],
        [/citrus|lemon/, '#FFE23D'], [/amber/, '#F9964A'], [/rose/, '#FF9FB2'], [/coconut/, '#BFEAF5'], [/sandalwood|teakwood|mahog/, '#E0A36B'], [/grapefruit/, '#FF8A70'],
        [/ylang/, '#FFDB4D'], [/tonka/, '#D3A176'], [/fig/, '#A9CF8F'], [/oud|saffron/, '#F0764C'], [/lotus/, '#93B9FF'], [/tea\b/, '#D7EBC0'], [/lavender/, '#C5AEF7'],
        [/eucalyptus/, '#8FDCC3'], [/jasmine/, '#D9C6FF'], [/patchouli/, '#BFCC80'], [/black castor/, '#EDBC95'], [/aloe/, '#BFE8A0'], [/argan/, '#FFC45C'], [/avocado/, '#C9DC5C'],
        [/castor/, '#FBEB9A'], [/shea/, '#FFC9DD'], [/vitamin|tocopherol/, '#FFAB5E'], [/vanilla/, '#FFE9A8'], [/pink/, '#FC7ABA']
    ];
    const SPARE = ['#FC7ABA', '#FF9C62', '#FFC63F', '#CFE02E', '#C5AEF7', '#93D9F0'];
    const hue = s => { s = String(s || '').toLowerCase(); const m = HUES.find(h => h[0].test(s)); return m && m[1]; };
    H.color = (p, scent) => (p.scentColors && p.scentColors[scent]) || hue(scent) || p.color || hue(H.title(p))
        || SPARE[[...(scent || p.name || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length];

    /* ---------- pictures ---------- */
    H.photos = p => (p.images && p.images.length ? p.images : [p.image]).filter(s => !isStockImage(s));
    /** Her photo for this scent, or for the product. Empty until she adds one. */
    H.photo = (p, scent) => { const s = scent && p.scentImages && p.scentImages[scent]; return s && !isStockImage(s) ? s : H.photos(p)[0] || ''; };
    H.productImage = (p, scent) => p ? H.photo(p, scent) || packFor(p) : 'assets/pack/jar.webp';
    /** Ready-to-use picture: a photo fills the frame, a packaging shot stands on its scent color. */
    H.picture = (p, scent, o = {}) => {
        const photo = H.photo(p, scent);
        const alt = o.alt != null ? o.alt : scent ? `${H.title(p)}, ${scent}` : H.title(p);
        return `<span class="pic ${photo ? 'pic-photo' : 'pic-pack'}${o.cls ? ' ' + o.cls : ''}" style="--c:${H.color(p, scent)}"><img src="${esc(photo || packFor(p))}" alt="${esc(alt)}" ${o.eager ? '' : 'loading="lazy"'} decoding="async"${photo ? '' : ' width="900" height="1080"'}></span>`;
    };

    /* ---------- wording, contact, and named photo spots ---------- */
    const seen = new WeakMap(); // original markup, so clearing an edit brings it back
    H.applyContent = (scope = document) => {
        const c = H.config || {}, content = c.content || {}, contact = c.contact;
        scope.querySelectorAll('[data-e]').forEach(el => {
            if (el.isContentEditable) return;
            if (!seen.has(el)) seen.set(el, el.innerHTML);
            const v = content[el.dataset.e], html = v === undefined ? seen.get(el) : v;
            if (el.innerHTML !== html) el.innerHTML = html;
        });
        if (contact) scope.querySelectorAll('[data-contact]').forEach(el => {
            const k = el.dataset.contact, v = (contact[k] || contact[el.dataset.or] || '').trim(); // data-or: what to show when this one is empty
            (el.closest('[data-contact-block]') || el).hidden = !v;
            el.innerHTML = esc(v).replace(/\n/g, '<br>').replace('@', '@<wbr>'); // long addresses may break after the @
            if (el.tagName === 'A') el.href = k === 'phone' ? 'tel:' + v.replace(/[^\d+]/g, '') : 'mailto:' + v;
        });
        scope.querySelectorAll('[data-slot]').forEach(el => {
            const src = (c.siteImages || {})[el.dataset.slot] || '';
            el.classList.toggle('has-photo', !!src);
            let img = el.querySelector(':scope > img.slot');
            if (!src) { if (img) img.remove(); return; }
            if (!img) { img = new Image(); img.className = 'slot'; img.alt = el.dataset.alt || ''; el.prepend(img); }
            if (img.getAttribute('src') !== src) img.src = src;
        });
    };

    /* ---------- theme ---------- */
    const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    H.on = hex => (lum(hex) > .3 ? '#000000' : '#ffffff');
    const FONTS = {
        'playfair-inter': ["'Playfair Display',Georgia,serif", "'Inter',system-ui,sans-serif", 'Playfair+Display:wght@800&family=Inter:wght@400;500;600;700;800'],
        'lora-outfit': ["'Lora',Georgia,serif", "'Outfit',system-ui,sans-serif", 'Lora:wght@700&family=Outfit:wght@400;500;600;700;800'],
        outfit: ["'Outfit',system-ui,sans-serif", "'Outfit',system-ui,sans-serif", 'Outfit:wght@400;500;600;700;800;900']
    };
    H.applyTheme = () => {
        const t = (H.config && H.config.theme) || {}, s = document.documentElement.style, ok = v => /^#[0-9a-f]{6}$/i.test(v || '');
        [['--btn', t.primaryColor, '--on-btn'], ['--pop', t.accentColor, '--on-pop'], ['--paper', t.backgroundColor], ['--ink', t.textColor]].forEach(([k, v, on]) => {
            if (!ok(v)) return;
            s.setProperty(k, v);
            if (on) s.setProperty(on, H.on(v));
        });
        const f = FONTS[t.fontPairing];
        if (f) {
            s.setProperty('--display', f[0]); s.setProperty('--text', f[1]);
            if (!document.getElementById('herban-fonts')) document.head.insertAdjacentHTML('beforeend', `<link id="herban-fonts" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${f[2]}&display=swap">`);
        } else { s.removeProperty('--display'); s.removeProperty('--text'); }
    };

    H.apply = () => { H.applyTheme(); H.applyContent(); document.dispatchEvent(new CustomEvent('herban:config')); };
    H.setConfig = config => {
        H.config = config;
        if (!H.preview) try { localStorage.setItem(CACHE, JSON.stringify(config)); } catch (e) { /* private mode */ }
        H.apply();
    };
    H.failed = () => { H.offline = true; document.dispatchEvent(new CustomEvent('herban:config')); };
    if (H.config) { H.applyTheme(); document.addEventListener('DOMContentLoaded', H.apply); }
})(typeof window !== 'undefined' ? window : globalThis);
