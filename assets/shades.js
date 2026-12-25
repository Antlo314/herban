/**
 * "Every shade. One glow." The skin tones shown on the homepage.
 * One short line each: the color does the talking.
 * Kiara can edit these in the admin (Complexion chart); config.shades replaces this list once she does.
 */
window.HERBAN_SHADES = {
    shades: [
        { id: 'deep', label: 'Deep Espresso', short: 'Deep', swatch: '#2a1710', defaultProduct: 'glaze', profile: 'Shine back. No gray cast.' },
        { id: 'rich', label: 'Rich Cocoa', short: 'Rich', swatch: '#472818', defaultProduct: 'glaze', profile: 'One scoop, whole body.' },
        { id: 'warm', label: 'Warm Caramel', short: 'Warm', swatch: '#6d4227', defaultProduct: 'mango', profile: 'Melt it in your palms.' },
        { id: 'golden', label: 'Golden Honey', short: 'Golden', swatch: '#94602f', defaultProduct: 'oil', profile: 'Layer it over glaze.' },
        { id: 'amber', label: 'Soft Amber', short: 'Amber', swatch: '#b27d47', defaultProduct: 'oil', profile: 'Two pumps. Barely there.' },
        { id: 'beige', label: 'Warm Beige', short: 'Beige', swatch: '#cc9a6e', defaultProduct: 'glaze', profile: 'Thin layers, satin finish.' },
        { id: 'sand', label: 'Light Sand', short: 'Sand', swatch: '#e2bd97', defaultProduct: 'glaze', profile: 'Best on damp skin.' },
        { id: 'porcelain', label: 'Fair Porcelain', short: 'Fair', swatch: '#f3dac4', defaultProduct: 'shea', profile: 'No scent. Nice and simple.' }
    ],
    /** What "start with" can point to, and how to find it in the shop. */
    products: [
        { id: 'glaze', label: 'Body butter glaze', find: p => p.category === 'glaze' },
        { id: 'oil', label: 'Fragrance oil', find: p => p.category === 'oil' },
        { id: 'shea', label: 'Raw shea butter', find: p => p.category === 'raw' && /shea/i.test(p.name) },
        { id: 'mango', label: 'Raw mango butter', find: p => p.category === 'raw' && /mango/i.test(p.name) }
    ]
};
