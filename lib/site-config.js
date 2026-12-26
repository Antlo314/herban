/**
 * Site config rules shared by the API: upgrades older saved configs on read,
 * and cleans whatever the admin sends before it is stored.
 */
const { isStockImage, KIND } = require('../assets/herban-core.js');
const { LIST: INGREDIENTS } = require('../assets/ingredients.js');
const VERSION = 6;

// Where customers write to, from Kiara in Dec 2026. The address the site launched with is not on a
// domain the store owns, so it is replaced wherever it was saved.
const EMAILS = { email: 'kiara@herbanalchemyskincare.com', service: 'customerservice@herbanalchemyskincare.com', wholesale: 'wholesale@herbanalchemyskincare.com' };

// Brand wording: "melanated" and "ritual" were retired in Dec 2026. The line is for every skin tone.
const sameCase = to => from => (from === from.toUpperCase() ? to.toUpperCase() : /^[A-Z]/.test(from) ? to[0].toUpperCase() + to.slice(1) : to);
const WORDING = [
    [/luxurious body care for melanated skin/gi, 'Luxurious body care for every skin tone'],
    [/luxury body care for melanated skin/gi, 'Luxury body care for every skin tone'],
    [/a luxury body care brand for melanated skin/gi, 'a luxury body care brand for every skin tone'],
    [/for (melanated|melanin-rich) skin/gi, 'for every skin tone'],
    [/(melanated|melanin-rich) skin/gi, 'all skin tones'],
    [/melanated\s*/gi, ''],
    [/\brituals\b/gi, sameCase('routines')],
    [/\britual\b/gi, sameCase('routine')],
    [/glow@herbanalchemy\.com/gi, EMAILS.email],
    // Kiara, Dec 25 2026: "The body oils are going to be called Body Gloss", and the raw line is Herban Alchemy Raw
    [/fragrance oils, raw butters, and carrier oils/gi, 'Body Gloss (our body oil), and Herban Alchemy Raw (raw butters and carrier oils)'],
    [/full body fragrance oil/gi, 'Body Gloss']
];
function rewriteWording(v) {
    if (typeof v === 'string' && /^(https?:\/\/|assets\/|api\/)\S*$/i.test(v)) return v; // a file address, not wording
    if (typeof v === 'string') return WORDING.reduce((s, [a, b]) => s.replace(a, b), v);
    if (Array.isArray(v)) return v.map(rewriteWording);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rewriteWording(x)]));
    return v;
}

// The look: white with black accents and color from the scents, per Kiara's intake form.
// Only a store still wearing the old default gold-and-ivory theme is moved over.
const THEME = { name: 'Color', primaryColor: '#000000', accentColor: '#FC7ABA', backgroundColor: '#FFFFFF', textColor: '#000000', fontPairing: 'signature' };
const OLD_THEME = { primaryColor: '#111111', accentColor: '#c5a26f', backgroundColor: '#faf7f2' };

// Kiara's flyer lines for the first three. Order follows the map: Buckhead, Peachtree, Auburn, out to Lithonia.
const SCENTS = [
    ['Pink Lenox', 'Bold. Luxe. Unapologetic.'],
    ['Peachtree Princess', 'Fresh. Vibrant. Iconic.'],
    ['Sweet Auburn & Vanilla', 'Warm. Rich. Timeless.'],
    ['Lithonia Stankonya', 'Loud. Smooth. Eastside.']
];

// These three were typed into the old homepage, so the admin never listed them. Their scents now
// come as part of the main glaze, so they are kept hidden: ready to bring back, not sold twice.
const ATLANTA = [
    ['Sweet Auburn', 'Warm. Rich. Timeless. Inspired by heritage, culture & community.'],
    ['Peachtree', 'Fresh. Vibrant. Iconic. A tribute to sunshine, growth & southern charm.'],
    ['Lenox', 'Bold. Luxe. Unapologetic. Inspired by style, ambition & the new ATL.']
];

// Deleted before the admin had an undo; offered back in "Recently deleted".
const CLEANSER = {
    id: 301, category: 'men', type: 'men_cleanser', name: "Men's Face Cleanser", price: 32, size: '4 oz', badge: 'FOR HIM',
    description: 'Deep cleanses, refines pores, and balances the skin without stripping. Packed exclusively with nourishing argan and rosehip oils in our signature black squeeze bottle.',
    image: '', scents: []
};

// New from Kiara's emails on Dec 25, 2026. She hasn't given prices yet, so they show as "Coming soon" and can't be bought.
const NEW_PRODUCTS = [
    { id: 104, category: 'glaze', type: 'butter', name: 'Luxury Moisturizing Body Glaze', displayName: 'Finessin’', price: 0, size: '4 oz', badge: 'NEW', color: '#E9B949',
        description: 'New to the Atlanta Collection.', images: ['assets/photos/finessin.webp', 'assets/photos/finessin-jar.webp'], scents: ['Finessin’'], singleScent: true, atlanta: ['Finessin’'], tabs: [] },
    { id: 501, category: 'kids', type: 'butter', name: 'Brown Baby Body Soufflé', price: 0, size: '4 oz', color: '#FFC9DD',
        description: 'Ultra-rich whipped body butter for little ones.', inside: 'Mango butter, cocoa butter, jojoba oil, coconut oil, vitamin E', images: ['assets/photos/brown-baby.webp'], scents: [], atlanta: [], tabs: [] }
].map(p => ({ ...p, image: p.images[0], soon: true, hidden: true }));
// Her photos open with the product. The card in the shop keeps its drawing.
const GALLERY = { 1: ['glaze', 'lid', 'robe'], 2: ['gloss', 'shoulders', 'duo-orange'] };

/** Version 5: collections, more tabs, coming-soon products, her photos and her own ingredient list. Version 6: Body Gloss is 4 oz. */
function addCollections(c) {
    c.products = Array.isArray(c.products) ? c.products : [];
    const atlanta = SCENTS.map(x => x[0]), known = new Set([...c.products, ...(c.trash || [])].map(p => p.id));
    c.products.forEach(p => {
        if (!Array.isArray(p.atlanta)) p.atlanta = (p.scents || []).filter(x => atlanta.includes(x));
        if (!Array.isArray(p.tabs)) p.tabs = ['raw', 'carrier'].includes(p.category) && /\bhair\b|split ends/i.test(p.description || '') ? ['hair'] : [];
        if (!Array.isArray(p.gallery)) p.gallery = (GALLERY[p.id] || []).map(n => `assets/photos/${n}.webp`);
        if (p.id === 2 && /^2 ?oz$/i.test(p.size || '')) p.size = '4 oz'; // Kiara, Dec 25 2026: "Body oil is 4oz"
    });
    NEW_PRODUCTS.forEach(p => { if (!known.has(p.id)) c.products.push(JSON.parse(JSON.stringify(p))); });
    // Words she changed on the ingredients page move into the ingredient list.
    const mine = Object.keys(c.content || {}).filter(k => INGREDIENTS.some(i => k === 'ing.' + i.id || k === `ing.${i.id}-name`));
    if (mine.length && !c.ingredients) {
        const text = k => String(c.content[k]).replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '').trim();
        c.ingredients = INGREDIENTS.map(i => ({ ...i, name: text2(text, c, `ing.${i.id}-name`) || i.name, text: text2(text, c, 'ing.' + i.id) || i.text }));
        mine.forEach(k => delete c.content[k]);
    }
    return c;
}
const text2 = (read, c, k) => (c.content[k] === undefined ? '' : read(k));

/** Coming-soon products have no price yet, so they are stored on their own: the version before this one can't save a product without a price, and never has to meet one. */
function join(c) {
    if (!c || !Array.isArray(c.later)) return c;
    const { later, ...rest } = c, products = Array.isArray(rest.products) ? rest.products : [];
    return { ...rest, products: [...products, ...later.filter(p => !products.some(x => x.id === p.id))] };
}

function upgrade(config) {
    config = join(config);
    if (!config || (config.version || 0) >= VERSION) return config;
    const from = config.version || 0;
    const c = rewriteWording(config);
    c.version = VERSION;
    if (c.contact) c.contact = { ...EMAILS, ...c.contact }; // customer service and wholesale arrived in version 4
    if (from >= 2) return addCollections(c); // already on the new layout
    c.rev = c.rev || 0;
    c.products = Array.isArray(c.products) ? c.products : [];
    c.trash = Array.isArray(c.trash) ? c.trash : [];
    c.content = c.content || {};
    c.siteImages = c.siteImages || {};
    // The AI pictures are gone from the site, so forget where they were.
    [...c.products, ...c.trash].forEach(p => {
        p.images = (p.images && p.images.length ? p.images : [p.image]).filter(src => !isStockImage(src));
        p.image = p.images[0] || '';
        if (p.scentImages) p.scentImages = Object.fromEntries(Object.entries(p.scentImages).filter(([, src]) => !isStockImage(src)));
    });
    delete c.hideStockImages;
    const t = c.theme || {};
    if (Object.keys(OLD_THEME).every(k => !t[k] || String(t[k]).toLowerCase() === OLD_THEME[k])) c.theme = { ...t, ...THEME };
    if (c.banner && /^free shipping on orders over \$\d+$/i.test(c.banner.text || '')) {
        c.banner.text = c.banner.text.replace(/^free/i, 'Free');
        if (/^#111111$/.test(c.banner.bgColor || '')) c.banner.bgColor = '#000000';
    }

    const glaze = c.products.find(p => p.category === 'glaze');
    if (glaze) {
        const order = SCENTS.map(x => x[0]), have = glaze.scents || [];
        glaze.scents = [...order.filter(x => have.includes(x)), ...have.filter(x => !order.includes(x))];
        glaze.scentNotes = { ...Object.fromEntries(SCENTS.filter(x => have.includes(x[0]))), ...glaze.scentNotes };
    }
    if (!c.products.some(p => p.category === 'limited')) {
        ATLANTA.forEach(([displayName, description], i) => {
            c.products.push({
                id: 101 + i, category: 'limited', type: 'butter', name: 'Luxury Body Butter Glaze', displayName,
                price: glaze ? glaze.price : 38, size: '8 oz', badge: 'LIMITED', description,
                image: '', scents: [displayName], singleScent: true, hidden: true
            });
        });
    }
    if (!c.products.some(p => p.id === 301) && !c.trash.some(p => p.id === 301)) {
        c.trash.push({ ...CLEANSER, deletedAt: null });
    }

    const footer = c.footer || {};
    c.contact = c.contact || {
        ...EMAILS, email: footer.contactEmail || EMAILS.email,
        phone: '', address: '',
        hours: 'Monday – Friday: 9am – 6pm EST\nSaturday: 10am – 4pm EST\nSunday: Closed'
    };
    const hero = c.theme && c.theme.images && c.theme.images.hero;
    if (hero && !c.siteImages.hero && !/^assets\/generated/.test(hero)) c.siteImages.hero = hero;
    return addCollections(c);
}

const str = (v, max = 2000) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max);

/** Page text may keep simple inline formatting; everything else is stripped. */
function cleanHtml(v) {
    return str(v, 6000)
        .replace(/<(script|style|iframe|object|svg)[\s\S]*?(<\/\1\s*>|$)/gi, '')
        .replace(/<(\/?)([a-z0-9]+)([^>]*)(>|$)/gi, (m, slash, tag, attrs) => {
            tag = tag.toLowerCase();
            if (tag === 'div' || tag === 'p') return slash ? '' : '<br>';
            if (!['b', 'strong', 'em', 'i', 'span', 'br', 'u'].includes(tag)) return '';
            const cls = !slash && /\bclass\s*=\s*"([^"<>]*)"/i.exec(attrs);
            return `<${slash}${tag}${cls ? ` class="${cls[1]}"` : ''}>`;
        });
}

/** Only our own files and https links can be used as pictures. */
function cleanImage(v) {
    v = str(v, 600).trim().split('?t=')[0];
    return /^(assets|api\/media)\/[\w./ -]+$/.test(v) && !v.includes('..') || /^https:\/\/[^\s"'<>()]+$/.test(v) ? v : '';
}
const cleanLink = v => { v = str(v, 600).trim(); return /^(https?:\/\/|mailto:|tel:|[\w#][\w./#?=&-]*$)/i.test(v) && !/^javascript/i.test(v) ? v.replace(/["'<>]/g, '') : ''; };
const plain = (v, max) => str(v, max).replace(/[<>]/g, '');
const mapValues = (o, f) => Object.fromEntries(Object.entries(o || {}).slice(0, 2000).map(([k, v]) => [str(k, 200), f(v)]).filter(([k]) => !['__proto__', 'constructor'].includes(k)));
const hexOnly = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '');
const HEX = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#c5a26f');

const names = (list, max) => [...new Set((Array.isArray(list) ? list : []).map(v => plain(v, max).trim()).filter(Boolean))].slice(0, 60);

function cleanProduct(p) {
    const price = Math.round(Number(p.price) * 100) / 100;
    const name = plain(p.name, 160).trim();
    if (!name) throw new Error('Every product needs a name.');
    const soon = !!p.soon;                  // on the site as "Coming soon": no price, and nobody can buy it
    if (!soon && !p.hidden && !(price > 0)) throw new Error(`"${name}" needs a price above $0.`);
    const images = [...new Set((Array.isArray(p.images) && p.images.length ? p.images : [p.image]).map(cleanImage).filter(Boolean))].slice(0, 12);
    const out = {
        ...p, id: Number(p.id), name, price: price > 0 ? price : 0, images, image: images[0] || '',
        gallery: [...new Set((Array.isArray(p.gallery) ? p.gallery : []).map(cleanImage).filter(Boolean))].slice(0, 12),
        tabs: names(p.tabs, 40), atlanta: names(p.atlanta, 80),
        category: plain(p.category, 40) || 'glaze', type: plain(p.type, 40) || 'butter',
        size: plain(p.size, 60), description: plain(p.description, 2000),
        scents: (Array.isArray(p.scents) ? p.scents : []).map(s => plain(s, 80).trim()).filter(Boolean).slice(0, 60),
        scentImages: mapValues(p.scentImages, cleanImage),
        scentNotes: mapValues(p.scentNotes, v => plain(v, 120).trim()),
        scentColors: Object.fromEntries(Object.entries(mapValues(p.scentColors, hexOnly)).filter(([, v]) => v)),
        scentWas: Object.fromEntries(Object.entries(mapValues(p.scentWas, v => plain(v, 80).trim())).filter(([, v]) => v).slice(-60))
    };
    if (!Object.keys(out.scentWas).length) delete out.scentWas;
    if (hexOnly(p.color)) out.color = p.color; else delete out.color;
    ['badge', 'displayName', 'packaging', 'inside'].forEach(k => { out[k] = plain(p[k], k === 'inside' ? 900 : 300).trim(); if (!out[k]) delete out[k]; });
    // A coming-soon product is also marked hidden, so nothing that sells products will ever pick it up.
    out.soon = soon; out.hidden = soon || !!p.hidden; out.soldOut = !!p.soldOut;
    return out;
}

function clean(input) {
    const c = upgrade(JSON.parse(JSON.stringify(input))); // an admin page left open since before an update still saves the right thing
    c.version = VERSION;
    if (!Array.isArray(c.products)) throw new Error('The product list is missing, so nothing was saved.');
    c.products = c.products.map(cleanProduct);
    if (new Set(c.products.map(p => p.id)).size !== c.products.length) throw new Error('Two products share the same id.');
    c.later = c.products.filter(p => p.soon); c.products = c.products.filter(p => !p.soon);
    if (!c.later.length) delete c.later;
    c.trash = (Array.isArray(c.trash) ? c.trash : []).slice(-40);
    c.content = mapValues(c.content, cleanHtml);
    c.names = Object.fromEntries(Object.keys(KIND).map(k => [k, plain((c.names || {})[k], 32).trim()]).filter(([k, v]) => v && v !== KIND[k])); // only the ones she renamed
    if (!Object.keys(c.names).length) delete c.names;
    c.siteImages = Object.fromEntries(Object.entries(mapValues(c.siteImages, cleanImage)).filter(([, v]) => v));
    delete c.hideStockImages; delete c.preview; delete c.ratings;
    if (c.theme) {
        for (const k of ['primaryColor', 'accentColor', 'backgroundColor', 'textColor']) c.theme[k] = hexOnly(c.theme[k]) || THEME[k];
        c.theme.fontPairing = plain(c.theme.fontPairing, 40).replace(/[^\w-]/g, '') || 'signature';
    }
    const k = c.contact || {};
    c.contact = { email: plain(k.email, 200).trim(), service: plain(k.service, 200).trim(), wholesale: plain(k.wholesale, 200).trim(), phone: plain(k.phone, 60).trim(), address: plain(k.address, 400), hours: plain(k.hours, 600) };
    c.footer = c.footer || {};
    c.footer.contactEmail = c.contact.email;
    c.footer.socials = mapValues(c.footer.socials, cleanLink);
    c.footer.instagramLink = c.footer.socials.instagram || '';
    if (c.banner) { c.banner.text = plain(c.banner.text, 300); c.banner.link = cleanLink(c.banner.link); }
    if (Array.isArray(c.shades)) {
        c.shades = c.shades.slice(0, 14).map(s => ({
            id: plain(s.id, 40).replace(/[^\w-]/g, '') || 'tone', label: plain(s.label, 60), short: plain(s.short, 24),
            swatch: HEX(s.swatch), profile: plain(s.profile, 600), tip: plain(s.tip, 300),
            defaultProduct: plain(s.defaultProduct, 20) || 'glaze'
        }));
        if (!c.shades.length) delete c.shades;
    }
    if (Array.isArray(c.ingredients)) {
        c.ingredients = c.ingredients.slice(0, 40).map((i, n) => ({
            id: plain(i.id, 40).replace(/[^\w-]/g, '') || 'ing' + n, name: plain(i.name, 60).trim(), symbol: plain(i.symbol, 3).trim(), art: plain(i.art, 30).replace(/[^\w-]/g, ''),
            color: hexOnly(i.color) || '#FFC63F', text: plain(i.text, 200).trim(), jar: !!i.jar, at: plain(i.at, 20), photo: cleanImage(i.photo)
        })).filter(i => i.name);
        if (!c.ingredients.length) delete c.ingredients;
    }
    if (Array.isArray(c.popups)) {
        c.popups = c.popups.slice(0, 6).map(p => ({
            id: plain(p.id, 30), enabled: p.enabled !== false, badge: plain(p.badge, 80), title: plain(p.title, 120),
            description: plain(p.description, 400), buttonText: plain(p.buttonText, 60), ctaText: plain(p.ctaText, 60)
        }));
    }
    // Derived from the environment on every read — never store them.
    if (c.stripe) ['ready', 'keySource', 'keyValid', 'keyMode', 'keyLength', 'keyRawLength', 'keyHasInvalidChars', 'keyInvalidChars'].forEach(x => delete c.stripe[x]);
    return c;
}

/** Finds the real product behind a cart line, so the browser can't set prices. Hidden and coming-soon ones can't be bought. */
function findCartProduct(products, item) {
    const live = products.filter(p => !p.hidden && !p.soon && p.price > 0);
    const same = live.filter(p => p.name === item.name || p.displayName === item.name);
    return live.find(p => item.pid != null && p.id === Number(item.pid))
        || same.find(p => item.scent && (p.scents || []).includes(item.scent))
        || same[0] || null;
}

module.exports = { VERSION, upgrade, clean, cleanImage, findCartProduct, rewriteWording };
