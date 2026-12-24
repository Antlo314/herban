/**
 * Herban core: makes every page follow what is saved in the admin.
 * Loaded in <head> so swapped photos and wording are right on first paint.
 *  - photos:  config.siteImages {"assets/original.jpg": "api/media/new.jpg"}
 *  - wording: config.content {"home.some-key": "text"} for elements with data-e
 *  - contact: config.contact for elements with data-contact
 */
(function (root) {
    // Everything under assets/ is a generated or mock-up picture except these plain product shots.
    const PLAIN = /^assets\/(herban-logo|herban|herban1|men_body_glaze|raw-(white-shea|mango)-butter|raw-(white-shea|mango-butter)-photo-enhanced)\.\w+$/;
    const isStockImage = src => /^\/?assets\/.+\.(jpe?g|jfif|png|webp)$/i.test(src || '') && !PLAIN.test(String(src).replace(/^\//, ''));
    if (typeof module !== 'undefined' && module.exports) { module.exports = { isStockImage }; return; }

    const CACHE = 'herbanConfigCache';
    const H = root.HERBAN = { config: null, isStockImage };
    try { H.config = JSON.parse(localStorage.getItem(CACHE)); } catch (e) { /* first visit */ }
    if (H.config) root.currentConfig = H.config;

    const esc = H.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    H.money = n => { n = Number(n) || 0; return '$' + (Number.isInteger(n) ? n : n.toFixed(2)); };

    /* ---------- photos ---------- */
    const hiding = () => !H.config || H.config.hideStockImages !== false;
    const swapped = src => (H.config && H.config.siteImages && H.config.siteImages[src]) || '';
    H.isHidden = src => !src || (!swapped(src) && hiding() && isStockImage(src));

    /** Clean brand card shown where there is no real photo yet. */
    H.tile = label => {
        const words = String(label || '').replace(/\s+/g, ' ').trim().split(' ');
        const lines = [''];
        words.forEach(w => { const l = lines[lines.length - 1]; (l + ' ' + w).trim().length > 17 && l ? lines.push(w) : lines[lines.length - 1] = (l + ' ' + w).trim(); });
        const text = lines.slice(0, 3).map((l, i) => `<text x="200" y="${318 + i * 34}" font-size="27" fill="#2b2620" text-anchor="middle" font-family="Georgia,serif">${esc(l)}</text>`).join('');
        return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice"><rect width="400" height="500" fill="#f3ece1"/><circle cx="200" cy="195" r="66" fill="none" stroke="#b08d57" stroke-width="1.5"/><text x="200" y="214" font-size="54" letter-spacing="2" fill="#a37f49" text-anchor="middle" font-family="Georgia,serif">HA</text>${text}</svg>`);
    };
    H.image = (src, label) => swapped(src) || (H.isHidden(src) ? H.tile(label) : src);

    function fixImg(img) {
        const now = img.getAttribute('src');
        if (!now || now === img.__out) return;
        const orig = now.replace(/^\//, '').split('?t=')[0];
        const out = H.image(orig, img.alt);
        img.dataset.orig = orig;
        if (out === orig) { img.__out = now; return; }
        img.__out = out;
        img.src = out;
    }
    new MutationObserver(list => list.forEach(m => {
        if (m.type === 'attributes') return m.target.tagName === 'IMG' && fixImg(m.target);
        m.addedNodes.forEach(n => {
            if (n.nodeType !== 1) return;
            if (n.tagName === 'IMG') fixImg(n);
            else n.querySelectorAll('img').forEach(fixImg);
        });
    })).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });

    /* ---------- products ---------- */
    H.products = category => ((H.config && H.config.products) || []).filter(p => !p.hidden && (!category || p.category === category));
    H.findProduct = item => {
        const list = H.products();
        const same = list.filter(p => p.name === item.name || p.displayName === item.name);
        return list.find(p => item.pid != null && p.id === item.pid) || same.find(p => item.scent && (p.scents || []).includes(item.scent)) || same[0] || null;
    };
    H.productImages = p => {
        const all = (p.images && p.images.length ? p.images : [p.image]).filter(Boolean);
        const real = all.filter(s => !H.isHidden(s));
        return real.length ? real : all.slice(0, 1);
    };
    /** Best picture for a product and scent. Her own photos always beat the original artwork. */
    H.productImage = (p, scent) => {
        if (!p) return 'assets/herban.jpg';
        const maps = root.HERBAN_CART_IMAGES || {};
        const legacy = scent && !p.images?.some(s => /^api\/media/.test(s)) && !/^api\/media/.test(p.image || '') && p.category !== 'limited'
            ? ({ butter: maps.butterImages, oil: maps.oilImages, men_glaze: maps.menGlazeImages, men_cleanser: maps.menCleanserImages }[p.type] || {})[scent] : '';
        const picks = [scent && p.scentImages && p.scentImages[scent], legacy, ...H.productImages(p)].filter(Boolean);
        return picks.find(s => !H.isHidden(s)) || picks[0] || 'assets/none.jpg';
    };

    /* ---------- wording and contact ---------- */
    const seen = new WeakMap(); // original markup, so clearing an edit brings it back
    H.applyContent = (scope = document) => {
        const content = (H.config && H.config.content) || {};
        scope.querySelectorAll('[data-e]').forEach(el => {
            if (el.isContentEditable) return;
            if (!seen.has(el)) seen.set(el, el.innerHTML);
            const v = content[el.dataset.e];
            const html = v === undefined ? seen.get(el) : v;
            if (el.innerHTML !== html) el.innerHTML = html;
        });
        const c = H.config && H.config.contact;
        if (c) scope.querySelectorAll('[data-contact]').forEach(el => {
            const v = (c[el.dataset.contact] || '').trim();
            const block = el.closest('[data-contact-block]') || el;
            block.style.display = v ? '' : 'none';
            el.innerHTML = esc(v).replace(/\n/g, '<br>');
            if (el.tagName === 'A') el.href = el.dataset.contact === 'phone' ? 'tel:' + v.replace(/[^\d+]/g, '') : 'mailto:' + v;
        });
    };

    function applyHero() {
        const media = document.querySelector('#hero .hero-media');
        if (!media) return;
        const video = document.getElementById('hero-video');
        const pic = (H.config && H.config.siteImages && H.config.siteImages.hero) || '';
        let img = document.getElementById('hero-img');
        if (pic && !img) {
            img = document.createElement('img');
            img.id = 'hero-img';
            img.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover';
            media.prepend(img);
        }
        if (img) { img.style.display = pic ? '' : 'none'; if (pic) img.src = pic; }
        if (video) video.style.display = pic || hiding() ? 'none' : '';
    }

    H.apply = () => {
        document.querySelectorAll('img').forEach(img => {
            if (img.dataset.orig) { img.__out = null; const o = img.dataset.orig; if (img.getAttribute('src') !== o) img.setAttribute('src', o); }
            fixImg(img);
        });
        applyHero();
        H.applyContent();
        document.dispatchEvent(new CustomEvent('herban:config'));
    };
    H.setConfig = config => {
        H.config = root.currentConfig = config;
        if (!H.preview) try { localStorage.setItem(CACHE, JSON.stringify(config)); } catch (e) { /* private mode */ }
        H.apply();
    };
    H.failed = () => { H.offline = true; document.dispatchEvent(new CustomEvent('herban:config')); };
    if (H.config) document.addEventListener('DOMContentLoaded', H.apply);
    else document.addEventListener('DOMContentLoaded', applyHero);
})(typeof window !== 'undefined' ? window : globalThis);
