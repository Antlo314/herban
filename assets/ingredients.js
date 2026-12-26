/**
 * What's in Kiara's products. She can edit this list in the admin (Ingredients); config.ingredients replaces it once she does.
 *  - jar: also shown in "What's in the jar" on the homepage
 *  - at:  where the button leads (see INGREDIENT_LINKS)
 * The words inside each tile are one short line.
 */
(function (root) {
    'use strict';
    const LINKS = { glaze: ['In the glaze', 'body-glaze'], gloss: ['In the gloss', 'body-gloss'], raw: ['Buy it raw', 'raw'], carrier: ['Buy a bottle', 'customize-your-own'], men: ['In the men’s glaze', 'men'], kids: ['In Brown Baby', 'kids'], hair: ['For hair', 'hair'] };
    const LIST = [
        { id: 'cupuacu', name: 'Cupuaçu', symbol: 'Cp', art: 'cupuacu', color: '#FC7ABA', text: 'Cacao’s rainforest cousin. Holds on to water, so soft lasts.', jar: true, at: 'glaze' },
        { id: 'mango', name: 'Mango butter', symbol: 'Mb', art: 'mango', color: '#FFC63F', text: 'Lighter than shea. Rich going on, never greasy.', jar: true, at: 'raw' },
        { id: 'carrot', name: 'Carrot', symbol: 'Cs', art: 'carrot', color: '#FF9C62', text: 'That’s the Carota sativa on the lid.', jar: true, at: 'glaze' },
        { id: 'vitamin-e', name: 'Vitamin E', symbol: 'Ve', art: 'capsule', color: '#CFE02E', text: 'Conditions skin and keeps the butters fresh.', jar: true, at: 'carrier' },
        { id: 'argan', name: 'Argan & rosehip', symbol: 'Ar', art: 'argan-hip', color: '#FFC45C', text: 'Two light oils. Soft, never heavy.', jar: false, at: 'men' },
        { id: 'shea', name: 'Raw white shea', symbol: 'Sh', art: 'shea', color: '#FFC9DD', text: 'Dense and creamy. For elbows, knees and heels.', jar: false, at: 'raw' },
        { id: 'black-castor', name: 'Black castor', symbol: 'Bc', art: 'beans', color: '#EDBC95', text: 'Thick and dark. Seals moisture into scalp and ends.', jar: false, at: 'carrier' },
        { id: 'aloe', name: 'Aloe vera', symbol: 'Av', art: 'aloe', color: '#BFE8A0', text: 'Light, for skin that likes things simple.', jar: false, at: 'carrier' },
        { id: 'avocado', name: 'Avocado', symbol: 'Ao', art: 'avocado', color: '#C9DC5C', text: 'Rich and cushiony, for very dry skin.', jar: false, at: 'carrier' },
        { id: 'castor', name: 'Castor', symbol: 'Co', art: 'castor', color: '#FBEB9A', text: 'Slow and glossy. A little goes a long way.', jar: false, at: 'carrier' },
        { id: 'shea-nut', name: 'Shea nut oil', symbol: 'Sn', art: 'shea', color: '#C5AEF7', text: 'Shea that stays liquid. Nothing to melt.', jar: false, at: 'carrier' },
        { id: 'cocoa', name: 'Cocoa butter', symbol: 'Cb', art: 'cocoa', color: '#E0A36B', text: 'Thick and comforting.', jar: false, at: 'kids' },
        { id: 'jojoba', name: 'Jojoba', symbol: 'Jj', art: 'jojoba', color: '#8FDCC3', text: 'A light oil that sinks right in.', jar: false, at: 'kids' },
        { id: 'coconut', name: 'Coconut oil', symbol: 'Cn', art: 'coconut', color: '#BFEAF5', text: 'Soft, silky and melts on contact.', jar: false, at: 'kids' }
    ];
    const out = { LIST, LINKS };
    if (typeof module !== 'undefined' && module.exports) { module.exports = out; return; }
    root.HERBAN_INGREDIENTS = out;
})(typeof window !== 'undefined' ? window : globalThis);
