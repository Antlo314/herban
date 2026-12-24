/**
 * "Every shade. One ritual." The skin tones shown on the homepage.
 * Kiara can edit these in the admin (Skin tones); config.shades replaces this list once she does.
 */
window.HERBAN_SHADES = {
    shades: [
        { id: 'deep', label: 'Deep Espresso', short: 'Deep', swatch: '#2a1710', defaultProduct: 'glaze', profile: 'Dryness shows up fast on deep skin, as ash or flat, matte patches. A dense butter brings the shine back without a gray cast.', tip: 'Smooth it on while your skin is still damp from the shower.' },
        { id: 'rich', label: 'Rich Cocoa', short: 'Rich', swatch: '#472818', defaultProduct: 'glaze', profile: 'Everything in the line works for you. Glaze for every day, oil for scent and sheen, raw shea where elbows and knees stay rough.', tip: 'One scoop covers your whole body. Warm it in your hands first.' },
        { id: 'warm', label: 'Warm Caramel', short: 'Warm', swatch: '#6d4227', defaultProduct: 'mango', profile: 'Warm undertones love how mango butter melts in and leaves a soft finish. Add a little oil on your shoulders when you want them to catch the light.', tip: 'Melt a small piece between your palms, then press it in.' },
        { id: 'golden', label: 'Golden Honey', short: 'Golden', swatch: '#94602f', defaultProduct: 'oil', profile: 'You are here for radiance. Fragrance oil over glaze gives that lit-from-within finish.', tip: 'Put the oil on while the glaze is still dewy.' },
        { id: 'amber', label: 'Soft Amber', short: 'Amber', swatch: '#b27d47', defaultProduct: 'oil', profile: 'A light hand goes a long way on sun-warmed skin. A sheer oil adds glow without feeling heavy.', tip: 'Two pumps for arms and legs. Citrus scents stay fresh in the heat.' },
        { id: 'beige', label: 'Warm Beige', short: 'Beige', swatch: '#cc9a6e', defaultProduct: 'glaze', profile: 'Skin like yours can turn dull or tight in dry weather. A thin layer of glaze keeps it cushioned, with a satin finish instead of shine.', tip: 'Thin layers. You can always add a second.' },
        { id: 'sand', label: 'Light Sand', short: 'Sand', swatch: '#e2bd97', defaultProduct: 'glaze', profile: 'Dryness tends to look pink and rough on lighter skin. Glaze over damp skin seals the water in.', tip: 'Follow with a few drops of oil for a healthy sheen.' },
        { id: 'porcelain', label: 'Fair Porcelain', short: 'Fair', swatch: '#f3dac4', defaultProduct: 'shea', profile: 'Fair skin can feel tight right after a shower. Start simple with unscented raw shea, then bring in scent.', tip: 'Try any fragrance on a small patch first.' }
    ],
    /** What "start with" can point to, and how to find it in the shop. */
    products: [
        { id: 'glaze', label: 'Body butter glaze', find: p => p.category === 'glaze' },
        { id: 'oil', label: 'Fragrance oil', find: p => p.category === 'oil' },
        { id: 'shea', label: 'Raw shea butter', find: p => p.category === 'raw' && /shea/i.test(p.name) },
        { id: 'mango', label: 'Raw mango butter', find: p => p.category === 'raw' && /mango/i.test(p.name) }
    ]
};
