/**
 * Orders for the admin. What was bought and paid comes straight from Stripe, so an order is never
 * missed because the shopper closed the tab before the thank-you page. What the owner marks on it
 * (shipped, carrier, tracking) is kept by the API in its own small file.
 */
const crypto = require('crypto');

/** The same checkout always gets the same number, so the admin, the thank-you page and the customer's account agree. */
const orderNumber = id => 'HA-' + (100000 + parseInt(crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 12), 16) % 900000);

/** Stripe knows an item as "Luxury Body Butter Glaze (Pink Lenox)". But "Tocopherol (Vitamin E)" is all name, no scent. */
function splitItem(text, products) {
    text = String(text || 'Item');
    if (products.some(p => p.name === text || p.displayName === text)) return { name: text, scent: '' };
    const m = /^(.*\S) \(([^()]+(?:\([^()]*\)[^()]*)*)\)$/.exec(text);
    return m ? { name: m[1], scent: m[2] } : { name: text, scent: '' };
}

const dollars = cents => Math.round(Number(cents) || 0) / 100;
const object = v => (v && typeof v === 'object' ? v : null);

/** One paid Stripe checkout as the admin shows it. `recorded` is the order on the customer's account, if there is one. */
function fromCheckout(s, { products = [], recorded, mark } = {}) {
    // Newer Stripe accounts report the address under collected_information.
    const ship = s.shipping_details || (s.collected_information || {}).shipping_details || {}, a = ship.address || {}, buyer = s.customer_details || {};
    const pay = object(s.payment_intent), charge = pay && object(pay.latest_charge), payId = pay ? pay.id : s.payment_intent || '';
    return {
        id: s.id, number: (recorded && recorded.orderId) || orderNumber(s.id),
        paidAt: new Date(((charge && charge.created) || s.created || 0) * 1000).toISOString(),
        name: ship.name || buyer.name || '', email: buyer.email || s.customer_email || '', phone: buyer.phone || '',
        address: a.line1 ? { line1: a.line1, line2: a.line2 || '', city: a.city || '', state: a.state || '', zip: a.postal_code || '', country: a.country || '' } : null,
        items: ((s.line_items || {}).data || []).map(l => ({ ...splitItem(l.description, products), qty: l.quantity || 1, total: dollars(l.amount_total) })),
        shipping: dollars((s.shipping_cost || s.total_details || {})[s.shipping_cost ? 'amount_total' : 'amount_shipping']),
        total: dollars(s.amount_total), refunded: dollars(charge && charge.amount_refunded), disputed: !!(charge && charge.disputed),
        stripeUrl: payId ? `https://dashboard.stripe.com/${s.livemode === false ? 'test/' : ''}payments/${payId}` : '',
        shippedAt: '', carrier: '', tracking: '', ...mark
    };
}

/** Only checkouts that were paid and that this store opened. The same Stripe account may also be used elsewhere. */
const isStoreOrder = s => s.status === 'complete' && s.payment_status !== 'unpaid' && /\/success\.html\?session_id=/.test(s.success_url || '');

/* ---------- made-up data for the test admin on the preview copy ---------- */
const GLAZE = 'Luxury Body Butter Glaze', OIL = 'Body Gloss';
function sampleOrders(now = Date.now()) {
    const make = (n, daysAgo, name, address, items, extra = {}) => {
        const lines = items.map(([item, scent, qty, each]) => ({ name: item, scent, qty, total: Math.round(qty * each * 100) / 100 }));
        const sum = lines.reduce((t, l) => t + l.total, 0), shipping = sum >= 65 ? 0 : 5.99, id = 'sample_' + n;
        return {
            id, number: orderNumber(id), paidAt: new Date(now - daysAgo * 864e5).toISOString(), name, email: name.split(' ')[0].toLowerCase() + '@example.com', phone: '',
            address: { line2: '', country: 'US', ...address }, items: lines, shipping, total: Math.round((sum + shipping) * 100) / 100, refunded: 0, disputed: false, stripeUrl: '', shippedAt: '', carrier: '', tracking: '', ...extra
        };
    };
    const refund = make(5, 9, 'Casey Sample', { line1: '5 Sample Lane', city: 'Decatur', state: 'GA', zip: '30030' }, [["Men's Body Glaze", 'Mahogony Teakwood', 1, 22]]);
    return [
        make(1, .1, 'Jordan Sample', { line1: '123 Sample Street', line2: 'Apt 4', city: 'Atlanta', state: 'GA', zip: '30303' }, [[GLAZE, 'Pink Lenox', 2, 18], [OIL, 'Mango Dream', 1, 32]]),
        make(2, 1.2, 'Taylor Sample', { line1: '48 Example Avenue', city: 'Lithonia', state: 'GA', zip: '30058' }, [[GLAZE, 'Sweet Auburn & Vanilla', 1, 18]]),
        make(3, 3.1, 'Riley Sample', { line1: '900 Test Road', line2: 'Unit 12', city: 'Toronto', state: 'ON', zip: 'M5V 2T6', country: 'CA' }, [[OIL, 'Vanilla Orchid', 1, 32], [OIL, 'White Tea', 1, 32], [GLAZE, 'Lithonia Stankonya', 1, 18]]),
        make(4, 5.3, 'Morgan Sample', { line1: '77 Pretend Place', city: 'Charlotte', state: 'NC', zip: '28202' }, [['Raw White Shea Butter', '', 1, 34], ['Jamaican Black Castor Oil', '', 1, 18]], { shippedAt: new Date(now - 4.2 * 864e5).toISOString(), carrier: 'USPS', tracking: '9400 1000 0000 0000 0000 00' }),
        { ...refund, refunded: refund.total }
    ];
}
function sampleInbox(now = Date.now()) {
    const at = d => new Date(now - d * 864e5).toISOString();
    return {
        messages: [
            { id: 'msg_sample_1', email: 'avery@example.com', name: 'Avery Sample', subject: 'Wholesale or partnership', message: 'Hi! I run a small shop and would love to carry the body butters. Do you have wholesale prices?', timestamp: at(2.4) },
            { id: 'msg_sample_2', email: 'jordan@example.com', name: 'Jordan Sample', subject: 'My order', message: 'Can I add a Mango Dream gloss to the order I just placed?', timestamp: at(.05) }
        ],
        leads: [['quinn@example.com', 'Footer signup', 6], ['drew@example.com', 'Get first dibs', 3], ['sam@example.com', 'Footer signup', 1], ['casey@example.com', 'Tell me first: Finessin’', .4, ['Finessin’']]]
            .map(([email, variantTitle, d, wants], i) => ({ id: 'lead_sample_' + i, email, variantId: 'sample', variantTitle, ...(wants ? { wants } : {}), timestamp: at(d), status: 'Subscribed' }))
    };
}

module.exports = { orderNumber, splitItem, fromCheckout, isStoreOrder, sampleOrders, sampleInbox };
