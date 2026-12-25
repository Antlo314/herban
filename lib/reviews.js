/**
 * Customer reviews. Nobody's words go on the site until the owner has read them and tapped "Show it".
 * Emails are kept for her only and never leave the admin.
 */
const line = (v, max) => (typeof v === 'string' ? v : '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const words = (v, max) => (typeof v === 'string' ? v : '').replace(/[<>]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);

/** A review as it is stored, from the form on the site or typed in by the owner. Throws when something is missing. */
function makeReview(body, { by = 'site', now = Date.now() } = {}) {
    const stars = Math.round(Number(body.stars)), email = line(body.email, 200).toLowerCase();
    const r = { id: 'rev_' + now + '_' + Math.random().toString(36).slice(2, 8), name: line(body.name, 60), text: words(body.text, 1200), product: line(body.product, 160), scent: line(body.scent, 80), at: new Date(now).toISOString(), by, status: 'new' };
    if (stars >= 1 && stars <= 5) r.stars = stars; else if (by === 'site') throw new Error('Tap a star first.');
    if (!r.name) throw new Error('Add a name.');
    if (r.text.length < 3) throw new Error('Add a few words.');
    if (/@/.test(email)) r.email = email;
    return r;
}
/** What shoppers get: no email, nothing that is still waiting. */
const forShoppers = list => list.filter(r => r.status === 'shown').sort((a, b) => b.at.localeCompare(a.at)).map(({ id, name, stars, text, product, scent, at, sample }) => ({ id, name, stars, text, product, scent, at, ...(sample ? { sample } : {}) }));

/** For the test admin on the preview copy only: something to press the buttons on. */
function sampleReviews(now = Date.now()) {
    const at = d => new Date(now - d * 864e5).toISOString();
    return [
        { id: 'rev_sample_1', name: 'Sample review', stars: 5, text: 'This one is made up, so you can see how a review looks and try every button.', product: 'Body Gloss', scent: 'Mango Dream', at: at(.3), by: 'site', status: 'new', sample: true, email: 'jordan@example.com' },
        { id: 'rev_sample_2', name: 'Sample review', stars: 3, text: 'Also made up. Showing the honest ones, good and bad, is what makes people trust the rest.', product: 'Raw Mango Butter', scent: '', at: at(2), by: 'site', status: 'new', sample: true, email: 'taylor@example.com' }
    ];
}
module.exports = { makeReview, forShoppers, sampleReviews };
