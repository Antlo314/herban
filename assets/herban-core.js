/**
 * Herban core: makes every page follow what is saved in the admin.
 * Loaded in <head> so prices, pictures and wording are right on first paint.
 *  - products: config.products, with a color, a drawing and a picture for every scent
 *  - photos:   her own uploads (api/media/...). Until a product has one, a 3D shot of its packaging stands in.
 *  - wording:  config.content {"home.some-key": "text"} for elements with data-e
 *  - contact:  config.contact for elements with data-contact
 */
(function (root) {
    'use strict';
    /** Files shipped with the site are not her own photos. The ones in assets/photos are: she emailed those. */
    const isStockImage = src => !src || /^\/?assets\/(?!photos\/)/i.test(src) || /^data:/i.test(src);

    /** Which packaging shot stands in for a product that has no photo yet. */
    function packFor(p) {
        const n = `${p.name || ''} ${p.displayName || ''}`.toLowerCase(), c = p.category || '', t = p.type || '';
        let f = 'jar';
        if (c === 'men' || /^men/.test(t) || /finessin/.test(n)) f = 'jar-black';
        else if (c === 'raw' || t === 'raw') f = /mango/.test(n) ? 'pouch-mango' : 'pouch-shea';
        else if (c === 'carrier' || t === 'carrier_oil') f = 'drop-' + (/black castor/.test(n) ? 'black-castor' : (n.match(/aloe|avocado|castor/) || [])[0] || (/shea/.test(n) ? 'shea-nut' : /vitamin|tocopherol/.test(n) ? 'vitamin-e' : 'argan'));
        else if (c === 'oil' || t === 'oil') f = 'oil';
        return `assets/3d/${f}.webp`;
    }
    /** Her photo of one item. When a product comes in several scents, only that scent's own photo counts: a picture of one never stands in for the others. */
    function photoFor(p, scent) {
        const own = scent && p.scentImages && p.scentImages[scent];
        if (own && !isStockImage(own)) return own;
        if (scent && (p.scents || []).length > 1) return '';
        return (p.images && p.images.length ? p.images : [p.image]).find(src => !isStockImage(src)) || '';
    }
    /** The categories and what they are called. Kiara can rename any of them in her admin: config.names {raw: "…"}. "carrier" is the oils, on their own shelf inside the raw category. */
    const KIND = { atlanta: 'Atlanta Collection', glaze: 'Body Glaze', oil: 'Body Gloss', hair: 'Hair', kids: 'Kids', sets: 'Variety packs', travel: 'Travel sizes', raw: 'Herban Alchemy Raw', carrier: 'Customize your own', men: 'For him' };
    const kindName = (config, k) => ((config && config.names) || {})[k] || KIND[k] || '';
    if (typeof module !== 'undefined' && module.exports) { module.exports = { isStockImage, packFor, photoFor, KIND, kindName }; return; }

    const CACHE = 'herbanConfigCache';
    const H = root.HERBAN = { config: null, isStockImage, packFor };
    // What was saved on the last visit, so the page is right at first paint. Settings from an older version of the site don't fit this one.
    try { const c = JSON.parse(localStorage.getItem(CACHE)); if (c && c.version >= 6) H.config = c; } catch (e) { /* first visit */ }

    const esc = H.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    /** The carrier's own page for a package. Empty for a carrier we don't know. */
    const TRACK = { USPS: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=', UPS: 'https://www.ups.com/track?tracknum=', FedEx: 'https://www.fedex.com/fedextrack/?trknbr=', DHL: 'https://www.dhl.com/us-en/home/tracking.html?tracking-id=' };
    H.trackUrl = (carrier, number) => (number && TRACK[carrier] ? TRACK[carrier] + encodeURIComponent(String(number).replace(/\s+/g, '')) : '');
    H.money = n => { n = Number(n) || 0; return '$' + (Number.isInteger(n) ? n : n.toFixed(2)); };

    /* ---------- products ---------- */
    H.title = p => p.displayName || p.name;
    H.KIND = KIND;
    H.kind = k => kindName(H.config, k);
    /** How big a name may be where the room is fixed: 1 for the usual ones, less for a long one or a long word. */
    H.fit = name => Math.min(1, 22 / name.length, 10 / Math.max(...name.split(/[\s-]+/).map(w => w.length))).toFixed(2);
    /** Everything on the site. Coming-soon products are included: check H.canBuy before you offer a button. */
    H.products = category => ((H.config && H.config.products) || []).filter(p => (!p.hidden || p.soon) && (!category || p.category === category));
    H.canBuy = p => !!p && !p.hidden && !p.soon && !p.soldOut && p.price > 0;
    H.isAtlanta = (p, scent) => p.category === 'limited' || (p.atlanta || []).includes(scent || H.title(p));
    H.ingredients = () => { const mine = H.config && H.config.ingredients; return mine && mine.length ? mine : (root.HERBAN_INGREDIENTS || { LIST: [] }).LIST; };
    const WAS = { 'Full Body Fragrance Oil': 'Body Gloss' }; // older bags and orders still say the old name
    H.findProduct = item => {
        if (WAS[item.name]) item = { ...item, name: WAS[item.name] };
        const list = H.products();
        const same = list.filter(p => p.name === item.name || p.displayName === item.name);
        return list.find(p => item.pid != null && p.id === item.pid) || same.find(p => item.scent && (p.scents || []).includes(item.scent)) || same[0] || null;
    };

    /* ---------- color and drawing: every scent gets its own ----------
       [what to look for, tile color, drawing in assets/art.svg, main ink, second ink, light ink]
       Inks left out are mixed from the tile color. New scents with none of these words get the spark. */
    const LOOKS = [
        [/lenox/, '#FC7ABA', 'buck', '#B0125E'], [/peachtree/, '#FF9C62', 'princess', '#E5502B', '#FFE17A', '#FFB88C'], [/peach/, '#FF9C62', 'peach', '#E5502B', '#3F7F2C', '#FFB88C'],
        [/auburn/, '#FFC63F', 'vanilla', '#FFF7DF', '#6A3A17', '#F2A81D'], [/lithonia|stankon/, '#CFE02E', 'stone', '#4F6B0A', '#FF8A3C'],
        [/mango/, '#FFB02E', 'mango', '#EF5B2A', '#3F7F2C', '#FFC25C'], [/orchid/, '#E7B8F2', 'orchid', '#9C3FC4', '#FFD23F'], [/citrus|lemon/, '#FFE23D', 'citrus', '#F29A00', '#FFB81C', '#FFFBE3'],
        [/amber/, '#F9964A', 'anise', '#7E3210', '#FFD27A'], [/rose/, '#FF9FB2', 'rose', '#D31C48', '#3C7038'], [/coconut/, '#BFEAF5', 'coconut', '#1F8A68', '#8A5A32'],
        [/sandalwood/, '#E0A36B', 'wood', '#96501F', '#96501F'], [/teakwood|mahog/, '#E0A36B', 'grain', '#6B2E12', '#6B2E12', '#B06A38'], [/grapefruit/, '#FF8A70', 'grapefruit', '#D5331F', '#FF5B4C', '#FFEBDD'],
        [/ylang/, '#FFDB4D', 'ylang', '#FFF8D2', '#7F9E1C', '#E8B200'], [/tonka/, '#D3A176', 'tonka', '#4F2611', '#7A4120'], [/fig/, '#A9CF8F', 'fig', '#35733A', '#6D2A60', '#F6C6C4'],
        [/finessin/, '#E9B949', 'gem', '#1B1204', '#1B1204', '#E9B949'], [/brown baby/, '#FFC9DD', 'bow', '#C2477F', '#8A2C58'],
        [/oud|saffron/, '#F0764C', 'saffron', '#6E2584', '#FFC933'], [/lotus/, '#93B9FF', 'lotus', '#2450C8', '#16358F'], [/tea\b/, '#D7EBC0', 'tea', '#4F9340', '#2F6E34'], [/lavender/, '#C5AEF7', 'lavender', '#6236CC', '#3D7A4B'],
        [/eucalyptus/, '#8FDCC3', 'tea'], [/jasmine/, '#D9C6FF', 'vanilla', '#FFFFFF', '#5D8A4A', '#B497F0'], [/patchouli/, '#BFCC80', 'tea'],
        [/black castor/, '#EDBC95', 'beans', '#38190D', '#63301B'], [/aloe/, '#BFE8A0', 'aloe', '#2A8A56', '#45A86C'], [/argan/, '#FFC45C', 'argan', '#94551A', '#587C28'],
        [/avocado/, '#C9DC5C', 'avocado', '#2B5A27', '#8A4B22', '#F1F3B0'], [/castor/, '#FBEB9A', 'castor', '#CB4A2F', '#97301D'], [/shea/, '#FFC9DD', 'shea', '#8A4024', '#4C8B3A'],
        [/vitamin|tocopherol/, '#FFAB5E', 'capsule', '#E86800', '#FFF1CC', '#FFC98F'], [/vanilla/, '#FFE9A8', 'vanilla', '#FFFFFF', '#6A3A17', '#F2C14A'], [/pink/, '#FC7ABA', 'rose'],
        // no color of their own: words she might use in a new scent
        [/orange|lime|tangerine/, '', 'citrus'], [/spice|cinnamon|clove/, '', 'anise'], [/cedar|oak|wood|pine/, '', 'wood'], [/flower|floral|gardenia|magnolia|lily/, '', 'orchid'],
        [/mint|sage|herb|leaf/, '', 'tea'], [/coffee|mocha|cocoa/, '', 'cup'], [/smoke|musk|fire/, '', 'flame'], [/night|moon/, '', 'moon'], [/sun|honey/, '', 'sun'], [/rain|ocean|water/, '', 'drop']
    ];
    const SPARE = ['#FC7ABA', '#FF9C62', '#FFC63F', '#CFE02E', '#C5AEF7', '#93D9F0'];
    const look = (s, i) => { s = String(s || '').toLowerCase(); return s && LOOKS.find(l => l[i] && l[0].test(s)); };
    const hue = s => (look(s, 1) || [])[1];
    H.color = (p, scent) => (p.scentColors && p.scentColors[scent]) || hue(scent) || p.color || hue(H.title(p))
        || SPARE[[...(scent || p.name || '')].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % SPARE.length];
    const darker = (c, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('');
    /** The drawing for a scent, and its inks as CSS. If she picks her own color, the inks are mixed from it. */
    H.inks = (p, scent) => {
        const c = H.color(p, scent), m = look(scent, 2) || look(H.title(p), 2) || [], as = m[1] === c && m[3];
        return { art: m[2] || 'spark', css: `--c:${c};--k:${as ? m[3] : darker(c, .4)};--g:${as && m[4] || darker(c, .62)};--l:${as && m[5] || c}` };
    };

    /* ---------- pictures ---------- */
    H.photos = p => (p.images && p.images.length ? p.images : [p.image]).filter(s => !isStockImage(s));
    /** Her photo of this scent. With no scent: a photo of the whole line. Empty until she adds one. */
    H.photo = photoFor;
    H.productImage = (p, scent) => p ? photoFor(p, scent) || packFor(p) : 'assets/3d/jar.webp';
    const use = id => `<use href="assets/art.svg#${id}"/>`;
    H.art = id => `<svg class="art art-${id}" viewBox="0 0 200 200" aria-hidden="true">${use(id)}</svg>`;
    /** The same drawing, small and black, to tell scents apart at a glance. */
    H.mark = (p, scent) => `<svg class="mark-s" viewBox="0 0 200 200" aria-hidden="true">${use(H.inks(p, scent).art)}</svg>`;
    /** A drawing cut open like the H and A on her jar, with the words in the gap. Two drawings make a mix of both. */
    H.cut = (top, words, bottom = top) => `<span class="cut"><svg viewBox="0 0 200 100" aria-hidden="true">${use(top)}</svg><span class="gap"><b>${words}</b></span><svg viewBox="0 100 200 100" aria-hidden="true">${use(bottom)}</svg></span>`;
    /** The outline of the label on each 3D stand-in, traced from the 3D scene: [frame, outline]. */
    const LABEL = {
        jar: ['0 0 900 1080', 'M109.1,573.1 118.1,853.6 119.1,865.9 121.4,877.4 125.9,891.1 131.4,902.9 140.4,916.9 149.4,927.9 158.6,937.1 172.9,949.1 183.1,955.6 197.4,962.9 231.6,976.6 266.4,986.9 306.6,995.6 347.6,1001.9 389.9,1005.9 429.6,1007.6 492.9,1006.9 543.6,1002.9 587.9,996.6 633.6,986.9 676.1,973.9 704.9,961.9 725.1,950.6 745.1,933.6 760.4,915.9 766.6,906.4 771.9,896.1 778.9,876.4 781.6,857.9 791.1,573.9 790.4,572.6 788.6,572.9 785.1,579.9 777.4,588.4 772.1,592.6 758.6,600.9 732.9,612.1 692.9,624.1 651.4,632.9 596.6,640.9 542.9,645.9 474.1,648.9 415.4,648.6 347.1,645.1 289.1,639.1 261.6,635.1 229.1,629.1 209.1,624.6 181.1,616.9 166.4,611.9 148.9,604.6 138.1,599.1 124.6,590.1 116.1,581.6 111.6,573.4 110.6,572.6Z'],
        oil: ['170 0 560 1080', 'M356.9,492.1 356.4,561.1 357.1,710.1 368.1,712.9 391.4,715.6 440.9,717.9 491.9,716.9 518.9,714.6 542.4,710.6 543.1,708.6 543.6,492.6 542.6,491.9 522.4,493.1 480.4,494.4 419.6,494.4Z']
    };
    H.dye = (kind, frame) => `<svg class="dye" viewBox="${frame || LABEL[kind][0]}" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="${LABEL[kind][1]}"/></svg>`;
    /** Our 3D stand-in, with the label in this scent's color. The label is see-through in the picture, so any color sits under the print, the gold and the shine. */
    H.tin = (p, scent, attrs = 'alt=""', sizes = '') => {
        const pack = packFor(p), kind = (/\/(jar|oil)\.webp$/.exec(pack) || [])[1], src = kind ? pack.replace('.webp', '-tint.webp') : pack, line = !scent && (p.scents || []).length > 1; // a whole line has no color of its own
        return `<span class="tin"${kind ? ` style="--dye:${line ? '#fff' : H.color(p, scent)}"` : ''}>${kind ? H.dye(kind) : ''}<img src="${src}" ${sizes ? `srcset="${src.replace('.webp', '-s.webp')} 420w, ${src} 900w" sizes="${sizes}" ` : ''}${attrs} width="${kind === 'oil' ? 560 : 900}" height="1080"></span>`;
    };
    /** Ready-to-use picture: a photo fills the frame, a packaging shot stands in front of its scent. */
    H.picture = (p, scent, o = {}) => {
        const photo = photoFor(p, scent), ink = H.inks(p, scent);
        const attrs = `alt="${esc(o.alt != null ? o.alt : scent ? `${H.title(p)}, ${scent}` : H.title(p))}" ${o.eager ? '' : 'loading="lazy"'} decoding="async"`;
        return `<span class="pic ${photo ? 'pic-photo' : 'pic-pack'}${o.cls ? ' ' + o.cls : ''}" style="${ink.css}">${photo || o.plain ? '' : H.art(ink.art)}${photo ? `<img src="${esc(photo)}" ${attrs}>` : H.tin(p, scent, attrs)}</span>`;
    };

    /* ---------- ratings: only from reviews Kiara has read and approved ---------- */
    const row = `<span>${[1, 2, 3, 4, 5].map(() => `<svg viewBox="0 0 200 200" aria-hidden="true">${use('star5')}</svg>`).join('')}</span>`;
    /** Five stars, filled as far as the number says: 4.5 fills four and a half. */
    H.stars = n => `<p class="stars" role="img" aria-label="${n} out of 5 stars" style="--n:${Math.max(0, Math.min(5, n)) / 5}">${row}${row}</p>`;
    /** { avg, n } for one item, or for a whole product when no scent is given. Null until it has a rating. */
    H.rating = (p, scent) => {
        const all = (H.config && H.config.ratings) || {}, one = scent && (p.scents || []).length > 1 ? `${p.id}|${scent}` : '';
        const [sum, n] = Object.entries(all).filter(([k]) => (one ? k === one : k.startsWith(p.id + '|'))).reduce((t, [, v]) => [t[0] + v[0], t[1] + v[1]], [0, 0]);
        return n ? { avg: Math.round(sum / n * 10) / 10, n } : null;
    };

    /* ---------- wording, contact, and named photo spots ---------- */
    const seen = new WeakMap(); // original markup, so clearing an edit brings it back
    /** Where the category names are written on the pages: links by the place they lead to, headings by their key. */
    const LEADS = { 'atlanta-collection': 'atlanta', 'body-glaze': 'glaze', 'body-gloss': 'oil', hair: 'hair', kids: 'kids', 'variety-packs': 'sets', travel: 'travel', raw: 'raw', men: 'men' };
    const HEADS = { 'home.atlanta-title': 'atlanta', 'home.wall-glaze': 'glaze', 'home.wall-gloss': 'oil', 'home.wall-hair': 'hair', 'home.wall-kids': 'kids', 'home.wall-sets': 'sets', 'home.wall-travel': 'travel', 'home.wall-raw': 'raw', 'home.shelf-title': 'raw' };
    H.applyContent = (scope = document) => {
        const c = H.config || {}, content = c.content || {}, contact = c.contact, names = c.names || {};
        scope.querySelectorAll('[data-e]').forEach(el => {
            if (el.isContentEditable) return;
            if (!seen.has(el)) seen.set(el, el.innerHTML);
            const k = el.dataset.e, v = content[k], renamed = names[HEADS[k]], html = v !== undefined ? v : renamed ? esc(renamed) : seen.get(el); // words changed under Wording win
            if (el.innerHTML !== html) el.innerHTML = html;
        });
        scope.querySelectorAll('nav a[href*="#"]').forEach(a => {
            const k = LEADS[a.hash.slice(1)];
            if (!k || (!a.dataset.named && a.textContent !== KIND[k])) return;
            a.dataset.named = k; if (a.textContent !== H.kind(k)) a.textContent = H.kind(k);
        });
        if (contact) scope.querySelectorAll('[data-contact]').forEach(el => {
            const k = el.dataset.contact, v = (contact[k] || contact[el.dataset.or] || '').trim(); // data-or: what to show when this one is empty
            (el.closest('[data-contact-block]') || el).hidden = !v;
            el.innerHTML = esc(v).replace(/\n/g, '<br>').replace('@', '@<wbr>'); // long addresses may break after the @
            if (el.tagName === 'A') el.href = k === 'phone' ? 'tel:' + v.replace(/[^\d+]/g, '') : 'mailto:' + v;
        });
        scope.querySelectorAll('[data-slot]').forEach(el => {
            const src = (c.siteImages || {})[el.dataset.slot] || '', own = el.querySelectorAll('img.slot[data-was],img.slot:not([data-new])');
            el.classList.toggle('her-photo', !!src);
            if (own.length) {                                // a picture is built in here: hers takes its place, and it comes back if she removes hers
                own.forEach(img => {
                    if (!img.dataset.was) img.dataset.was = JSON.stringify([img.getAttribute('src'), img.getAttribute('srcset') || '']);
                    const [s0, set0] = JSON.parse(img.dataset.was), want = src || s0;
                    if (img.getAttribute('src') !== want) { src ? img.removeAttribute('srcset') : set0 && img.setAttribute('srcset', set0); img.src = want; }
                });
                el.querySelectorAll('source').forEach(x => { if (!x.dataset.was) x.dataset.was = x.srcset; x.srcset = src || x.dataset.was; });
                return;
            }
            el.classList.toggle('has-photo', !!src);
            let img = el.querySelector(':scope > img.slot');
            if (!src) { if (img) img.remove(); return; }
            if (!img) { img = new Image(); img.className = 'slot'; img.dataset.new = ''; img.alt = el.dataset.alt || ''; el.prepend(img); }
            if (img.getAttribute('src') !== src) img.src = src;
        });
    };

    /* ---------- theme ---------- */
    const lum = h => { const v = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
    H.on = hex => (lum(hex) > .3 ? '#000000' : '#ffffff');
    H.ink = hex => (/^#[0-9a-f]{6}$/i.test(hex) && lum(hex) > .179 ? '#000' : '#fff'); // whichever reads better on it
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
