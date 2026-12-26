/**
 * Customer reviews. Nobody's words go on the site until the owner has read them and tapped "Show it".
 * Emails are kept for her only and never leave the admin.
 */
const line = (v, max) => (typeof v === 'string' ? v : '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const words = (v, max) => (typeof v === 'string' ? v : '').replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

/** A review as it is stored, from the form on the site or typed in by the owner. A rating on a product can be stars alone. Throws when something is missing. */
function makeReview(body, { by = 'site', now = Date.now() } = {}) {
    const stars = Math.round(Number(body.stars)), email = line(body.email, 200).toLowerCase(), pid = Number(body.pid);
    const r = { id: 'rev_' + now + '_' + Math.random().toString(36).slice(2, 8), name: line(body.name, 60), text: words(body.text, 1200), product: line(body.product, 160), scent: line(body.scent, 80), at: new Date(now).toISOString(), by, status: 'new' };
    if (Number.isInteger(pid) && pid > 0) r.pid = pid;
    if (stars >= 1 && stars <= 5) r.stars = stars; else if (by === 'site') throw new Error('Tap a star first.');
    if (!r.name) throw new Error('Add a name.');
    if (r.text.length < 3 && (by !== 'site' || !r.product)) throw new Error('Add a few words.');
    if (/@/.test(email)) r.email = email;
    return r;
}
/** The same person pressing the button twice, not two people who gave the same product five stars. */
const isRepeat = (list, r) => list.some(x => ['name', 'text', 'product', 'scent', 'stars'].every(k => x[k] === r[k]) && (r.text || Date.parse(r.at) - Date.parse(x.at) < 120000));
/** Which item a review is about, under the names it has today. A renamed scent keeps its reviews. */
function place(r, products) {
    const own = products.filter(p => (r.pid ? r.pid === p.id : !!r.product && (r.product === p.displayName || r.product === p.name)));
    const now = p => { const s = (p.scents || []).includes(r.scent) ? r.scent : (p.scentWas || {})[r.scent]; return (p.scents || []).length > 1 && p.scents.includes(s) ? s : ''; };
    const p = own.find(now) || own[0];
    return p ? { p, scent: now(p) } : null;
}
/** Star totals for every item: { "2|Mango Dream": [sum, count] }. Only approved reviews count. */
function ratings(list, products) {
    const out = {};
    list.filter(r => r.status === 'shown' && r.stars).forEach(r => {
        const at = place(r, products); if (!at) return;
        const k = `${at.p.id}|${at.scent}`, t = out[k] = out[k] || [0, 0];
        t[0] += r.stars; t[1]++;
    });
    return out;
}
/** What shoppers get: no email, nothing that is still waiting. */
const forShoppers = (list, products = []) => list.filter(r => r.status === 'shown').sort((a, b) => b.at.localeCompare(a.at)).map(r => {
    const at = place(r, products), { id, name, stars, text, product, scent, pid, sample } = r;
    return { id, name, stars, text, product: at ? at.p.displayName || at.p.name : product, scent: at ? at.scent : scent, pid: at ? at.p.id : pid, at: r.at, ...(sample ? { sample } : {}) };
});

/** For the preview copy only, so there is something to look at and press. Two already show, two wait to be read. Each one says it is a sample. */
const SAMPLES = 2; // goes up when the samples change, so the preview picks up the new ones
function sampleReviews(now = Date.now()) {
    const one = (n, days, stars, status, product, scent, text = '', email) => ({ id: 'rev_sample_' + n, name: 'Sample review', stars, text, product, scent, at: new Date(now - days * 864e5).toISOString(), by: 'site', status, sample: true, ...(email ? { email } : {}) });
    return [
        one(1, .3, 5, 'new', 'Body Gloss', 'Vanilla Orchid', 'This one is made up. Press “Show it” and it goes on the Vanilla Orchid page.', 'jordan@example.com'),
        one(2, 1, 3, 'new', 'Raw Mango Butter', '', 'Also made up. Showing the honest ones, good and bad, is what makes people trust the rest.', 'taylor@example.com'),
        one(3, 2, 5, 'shown', 'Body Gloss', 'Mango Dream', 'This one is made up, so you can see how a review looks on a product.'),
        one(4, 3, 4, 'shown', 'Body Gloss', 'Mango Dream')
    ];
}
/** The preview's reviews with the samples in place. Real test entries stay. */
const withSamples = data => (data.filled === SAMPLES ? data : { ...data, filled: SAMPLES, reviews: [...sampleReviews(), ...(data.reviews || []).filter(r => !r.sample)] });
module.exports = { makeReview, isRepeat, ratings, forShoppers, withSamples };
