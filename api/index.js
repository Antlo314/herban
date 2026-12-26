const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const os = require('os');
const Stripe = require('stripe');
const crypto = require('crypto');
const dns = require('dns');
const https = require('https');

dotenv.config();

// Prefer IPv4 when resolving outbound hosts. Vercel's serverless egress can
// fail fast on IPv6 (ENETUNREACH/ECONNREFUSED), which surfaced as Stripe
// "StripeConnectionError / Could not reach Stripe" at checkout even though the
// secret key was valid and the same code connects fine locally. Forcing
// IPv4-first makes the Stripe (and Blob) HTTPS calls take the routable path.
try {
    dns.setDefaultResultOrder('ipv4first');
} catch (e) {
    // Older Node without this API — safe to ignore.
}

const app = express();
const PORT = process.env.PORT || 3000;

app.enable('trust proxy');

app.use(cors());
app.use((req, res, next) => {
    console.log(`[HTTP] ${req.method} ${req.url}`);
    next();
});
app.use(express.json({
    limit: '10mb',
    verify: (req, res, buf) => {
        req.rawBody = buf;
    }
}));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Serve static frontend files
app.use(express.static(path.join(process.cwd(), './')));

const siteConfig = require('../lib/site-config');
const { orderNumber, fromCheckout, isStoreOrder, sampleOrders, sampleInbox } = require('../lib/orders');
const { makeReview, isRepeat, ratings, forShoppers, withSamples } = require('../lib/reviews');
const { packFor, photoFor, kindName } = require('../assets/herban-core.js');

const CONFIG_PATH = path.join(__dirname, '..', 'data', 'config.json');
const SECRETS_PATH = path.join(__dirname, '..', 'data', 'secrets.json');
const LEADS_PATH = path.join(__dirname, '..', 'data', 'leads.json');
const CUSTOMERS_PATH = path.join(__dirname, '..', 'data', 'customers.json');
const PENDING_ORDERS_PATH = path.join(__dirname, '..', 'data', 'pending_orders.json');
const ORDERS_PATH = path.join(__dirname, '..', 'data', 'orders.json'); // what the owner marked: shipped, carrier, tracking
const REVIEWS_PATH = path.join(__dirname, '..', 'data', 'reviews.json');

const TMP_CONFIG_PATH = path.join(os.tmpdir(), 'herban_config.json');
const TMP_SECRETS_PATH = path.join(os.tmpdir(), 'herban_secrets.json');
const TMP_LEADS_PATH = path.join(os.tmpdir(), 'herban_leads.json');
const TMP_CUSTOMERS_PATH = path.join(os.tmpdir(), 'herban_customers.json');
const TMP_PENDING_ORDERS_PATH = path.join(os.tmpdir(), 'herban_pending_orders.json');
const TMP_ORDERS_PATH = path.join(os.tmpdir(), 'herban_orders.json');
const TMP_REVIEWS_PATH = path.join(os.tmpdir(), 'herban_reviews.json');

// ==========================================
// PERSISTENT STORAGE (Vercel Blob)
// ------------------------------------------
// Vercel's deployment filesystem is read-only and /tmp is per-instance,
// so anything saved via the admin panel (Stripe/LLM keys, config, leads,
// customers) used to evaporate between serverless invocations. When a
// Vercel Blob store is connected (BLOB_READ_WRITE_TOKEN present), all
// four JSON stores read/write through Blob instead. Local dev keeps the
// original filesystem behavior.
// ==========================================
const { put: blobPut, del: blobDel, list: blobList, get: blobGet } = require('@vercel/blob');

// Vercel injects BLOB_READ_WRITE_TOKEN by default, but a custom Blob store name/prefix
// yields <PREFIX>_READ_WRITE_TOKEN instead. Accept either so an already-connected store
// is detected regardless of its env-var name (and pass the token explicitly to the SDK).
function getBlobToken() {
    if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
    const key = Object.keys(process.env).find(k => /_READ_WRITE_TOKEN$/.test(k) && process.env[k]);
    return key ? process.env[key] : '';
}
const BLOB_TOKEN = getBlobToken();
const useBlob = !!BLOB_TOKEN;

// A Vercel preview is handed the same keys as the live store. It keeps its own copies in its
// own folders, only ever READS the live settings, photos and login, starts with an empty
// inbox and no customers, and cannot take payments.
const PREVIEW = !!process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production';
const LIVE_DIR = 'herban', LIVE_MEDIA = 'herban-media';
const STORE_DIR = PREVIEW ? 'herban-preview' : LIVE_DIR;
// The redesign keeps its own copy of the site settings. The ones the previous site uses are only ever
// read, never changed or cleaned up, so the old pages can be put back at any time exactly as they were.
// Everything about people (login, customers, orders, signups, messages) stays shared by both.
const REDESIGN_DIR = 'herban-v2';
const dirFor = name => (name === 'config' && !PREVIEW ? REDESIGN_DIR : STORE_DIR);
const READ_FIRST = { config: [REDESIGN_DIR, LIVE_DIR], secrets: [LIVE_DIR] }; // where to look until there is a copy
const MEDIA_STORE = PREVIEW ? 'herban-preview-media' : LIVE_MEDIA;
const PREVIEW_NO_PAYMENTS = 'This is a preview copy, so checkout is switched off and nothing is charged.';

const STORE_NAMES = {
    [CONFIG_PATH]: 'config',
    [SECRETS_PATH]: 'secrets',
    [LEADS_PATH]: 'leads',
    [CUSTOMERS_PATH]: 'customers',
    [PENDING_ORDERS_PATH]: 'pending_orders',
    [ORDERS_PATH]: 'orders',
    [REVIEWS_PATH]: 'reviews'
};

// Blob URLs are publicly accessible, so the secrets store is encrypted
// at rest with a key derived from the blob token (never leaves Vercel).
function getEncryptionKey() {
    return crypto.createHash('sha256').update(BLOB_TOKEN).digest();
}

function encryptPayload(text) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
    return JSON.stringify({
        __enc: true,
        iv: iv.toString('base64'),
        tag: cipher.getAuthTag().toString('base64'),
        data: encrypted.toString('base64')
    });
}

function decryptPayload(text) {
    const parsed = JSON.parse(text);
    if (!parsed || parsed.__enc !== true) return parsed;
    const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(parsed.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const decrypted = Buffer.concat([decipher.update(Buffer.from(parsed.data, 'base64')), decipher.final()]);
    return JSON.parse(decrypted.toString('utf8'));
}

// Each write creates a new random-suffixed blob (avoids CDN cache staleness
// on overwrites); reads pick the newest and writes clean up older versions.
async function listStoreVersions(name, dir = dirFor(name)) {
    const { blobs } = await blobList({ prefix: `${dir}/${name}`, token: BLOB_TOKEN, limit: 1000 });
    return (blobs || []).sort((x, y) => new Date(y.uploadedAt) - new Date(x.uploadedAt));
}

async function fetchBlobText(blob) {
    // Private-store blobs aren't publicly fetchable — read them with auth. Try the
    // pre-signed downloadUrl first, then the URL with the read-write token as a bearer.
    const auth = { Authorization: `Bearer ${BLOB_TOKEN}` };
    const attempts = [];
    if (blob.downloadUrl) attempts.push([blob.downloadUrl, {}]);
    if (blob.url) attempts.push([blob.url, auth]);
    if (blob.downloadUrl) attempts.push([blob.downloadUrl, auth]);
    let res = null;
    for (const [u, headers] of attempts) {
        res = await fetch(u, { cache: 'no-store', headers });
        if (res && res.ok) return res.text();
    }
    throw new Error(`Blob fetch failed: ${res ? res.status : 'no response'}`);
}

async function blobReadStore(name) {
    // A save can replace the file between listing and fetching it, so re-list on failure.
    let lastErr;
    for (let i = 0; i < 3; i++) {
        try {
            let latest;
            for (const dir of new Set([dirFor(name), ...(READ_FIRST[name] || [])])) {
                [latest] = await listStoreVersions(name, dir);
                if (latest) break;
            }
            if (!latest) return null;
            const text = await fetchBlobText(latest);
            return name === 'secrets' ? decryptPayload(text) : JSON.parse(text);
        } catch (err) {
            lastErr = err;
            await new Promise(r => setTimeout(r, 150 * (i + 1)));
        }
    }
    throw lastErr;
}

const KEEP_VERSIONS = 30;

async function blobWriteStore(name, data) {
    let body = JSON.stringify(data, null, 2);
    if (name === 'secrets') body = encryptPayload(body);
    const written = await blobPut(`${dirFor(name)}/${name}.json`, body, {
        access: 'private',
        addRandomSuffix: true,
        contentType: 'application/json',
        token: BLOB_TOKEN
    });
    // Best-effort cleanup of superseded versions. The site config keeps its last
    // KEEP_VERSIONS saves so the owner can undo from the admin.
    try {
        const versions = await listStoreVersions(name);
        const older = versions.filter(b => b.url !== written.url);
        const stale = name === 'config' ? older.slice(KEEP_VERSIONS) : older;
        if (stale.length > 0) await blobDel(stale.map(b => b.url), { token: BLOB_TOKEN });
    } catch (err) {
        console.error(`Blob cleanup error for ${name}:`, err);
    }
}

// Helper to read JSON — Vercel Blob first, then local file / tmp fallback
async function readJSON(filePath, defaultData = {}) {
    const storeName = STORE_NAMES[filePath];

    if (useBlob && storeName) {
        try {
            const data = await blobReadStore(storeName);
            if (data !== null) return data;
            if (PREVIEW && !READ_FIRST[storeName]) return defaultData;
            // No blob yet — fall through to the bundled repo file as seed data
        } catch (err) {
            // Never fall back to the bundled defaults here: the next save would then
            // overwrite the real store with them.
            console.error(`Blob read error for ${storeName}:`, err);
            throw Object.assign(new Error('Storage is temporarily unavailable. Please try again in a moment.'), { status: 503 });
        }
    }

    let tmpPath;
    if (filePath === CONFIG_PATH) tmpPath = TMP_CONFIG_PATH;
    if (filePath === SECRETS_PATH) tmpPath = TMP_SECRETS_PATH;
    if (filePath === LEADS_PATH) tmpPath = TMP_LEADS_PATH;
    if (filePath === CUSTOMERS_PATH) tmpPath = TMP_CUSTOMERS_PATH;
    if (filePath === PENDING_ORDERS_PATH) tmpPath = TMP_PENDING_ORDERS_PATH;
    if (filePath === ORDERS_PATH) tmpPath = TMP_ORDERS_PATH;
    if (filePath === REVIEWS_PATH) tmpPath = TMP_REVIEWS_PATH;

    if (tmpPath && fs.existsSync(tmpPath)) {
        try {
            const raw = fs.readFileSync(tmpPath, 'utf8');
            return JSON.parse(raw);
        } catch (err) {
            console.error(`Error reading temp file ${tmpPath}:`, err);
        }
    }

    try {
        if (!fs.existsSync(filePath)) {
            // Ensure dir exists
            fs.mkdirSync(path.dirname(filePath), { recursive: true });
            fs.writeFileSync(filePath, JSON.stringify(defaultData, null, 2));
            return defaultData;
        }
        const raw = fs.readFileSync(filePath, 'utf8');
        return JSON.parse(raw);
    } catch (err) {
        console.error(`Error reading ${filePath}:`, err);
        return defaultData;
    }
}

// Helper to write JSON — Vercel Blob first, then local file / tmp fallback
async function writeJSON(filePath, data) {
    const storeName = STORE_NAMES[filePath];

    if (useBlob && storeName) {
        try {
            await blobWriteStore(storeName, data);
            return true;
        } catch (err) {
            // Report it. Falling back to /tmp looked like a save but vanished minutes later.
            console.error(`Blob write error for ${storeName}:`, err);
            return false;
        }
    }

    try {
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error(`Error writing ${filePath}, attempting temp fallback:`, err);
        try {
            let tmpPath;
            if (filePath === CONFIG_PATH) tmpPath = TMP_CONFIG_PATH;
            if (filePath === SECRETS_PATH) tmpPath = TMP_SECRETS_PATH;
            if (filePath === LEADS_PATH) tmpPath = TMP_LEADS_PATH;
            if (filePath === CUSTOMERS_PATH) tmpPath = TMP_CUSTOMERS_PATH;
            if (filePath === PENDING_ORDERS_PATH) tmpPath = TMP_PENDING_ORDERS_PATH;
            if (filePath === ORDERS_PATH) tmpPath = TMP_ORDERS_PATH;
            if (filePath === REVIEWS_PATH) tmpPath = TMP_REVIEWS_PATH;

            if (tmpPath) {
                fs.mkdirSync(path.dirname(tmpPath), { recursive: true });
                fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
                console.log(`Successfully wrote to temp fallback ${tmpPath}`);
                return true;
            }
        } catch (tmpErr) {
            console.error(`Error writing to temp fallback:`, tmpErr);
        }
        return false;
    }
}

// Prefer IPv4 for Stripe HTTPS — Vercel serverless egress can fail on IPv6.
const stripeHttpAgent = new https.Agent({ keepAlive: true, family: 4 });

function sanitizeStripeKey(key) {
    // Stripe keys are plain printable ASCII. Only trim whitespace — never rewrite
    // characters. Any other corruption is reported by getStripeKeyDiagnostics, not
    // silently "fixed" (which only produced a wrong key that Stripe then rejected).
    if (typeof key !== 'string') return '';
    return key.replace(/\s+/g, '');
}

function getStripeEnvRaw() {
    return process.env.STRIPE_SECRET_KEY ||
        process.env.STRIPE_API_KEY ||
        process.env.STRIPE_KEY ||
        '';
}

function getStripeKeyDiagnostics(rawKey = getStripeEnvRaw()) {
    const sanitized = sanitizeStripeKey(rawKey);
    const invalidPositions = [];
    [...sanitized].forEach((ch, i) => {
        // Stripe keys are printable ASCII only; anything else is copy-paste corruption.
        if (!/[\x21-\x7e]/.test(ch)) invalidPositions.push(i);
    });
    return {
        rawLength: sanitized.length,
        sanitizedLength: sanitized.length,
        invalidChars: invalidPositions.length,
        invalidPositions,
        hasInvalidChars: invalidPositions.length > 0
    };
}

function createStripeClient(secretKey) {
    return new Stripe(secretKey, {
        httpAgent: stripeHttpAgent,
        maxNetworkRetries: 3,
        timeout: 30000
    });
}

function flattenStripeParams(value, prefix = '', parts = []) {
    if (value === undefined || value === null) return parts;

    if (Array.isArray(value)) {
        const primitiveArray = value.every(v => v === null || typeof v !== 'object');
        if (primitiveArray) {
            value.forEach((item) => {
                if (item === undefined || item === null) return;
                parts.push([`${prefix}[]`, String(item)]);
            });
            return parts;
        }
        value.forEach((item, index) => {
            flattenStripeParams(item, `${prefix}[${index}]`, parts);
        });
        return parts;
    }

    if (typeof value === 'object') {
        Object.entries(value).forEach(([key, nested]) => {
            const nextPrefix = prefix ? `${prefix}[${key}]` : key;
            flattenStripeParams(nested, nextPrefix, parts);
        });
        return parts;
    }

    parts.push([prefix, String(value)]);
    return parts;
}

function encodeStripeFormBody(payload) {
    return flattenStripeParams(payload)
        .map(([key, val]) => `${encodeURIComponent(key)}=${encodeURIComponent(val)}`)
        .join('&');
}

function stripeHttpsRequest(secretKey, path, payload) {
    const body = encodeStripeFormBody(payload);
    return new Promise((resolve, reject) => {
        const request = https.request({
            hostname: 'api.stripe.com',
            port: 443,
            path: `/v1${path}`,
            method: 'POST',
            agent: stripeHttpAgent,
            headers: {
                Authorization: `Bearer ${secretKey}`,
                'Content-Type': 'application/x-www-form-urlencoded',
                'Content-Length': Buffer.byteLength(body)
            },
            timeout: 30000
        }, (response) => {
            let raw = '';
            response.on('data', (chunk) => { raw += chunk; });
            response.on('end', () => {
                let parsed;
                try {
                    parsed = JSON.parse(raw);
                } catch (err) {
                    return reject(new Error(`Stripe returned invalid JSON (${response.statusCode})`));
                }
                if (response.statusCode >= 400) {
                    const err = new Error(parsed.error?.message || 'Stripe API error');
                    err.type = parsed.error?.type || 'StripeAPIError';
                    err.code = parsed.error?.code;
                    return reject(err);
                }
                resolve(parsed);
            });
        });

        request.on('timeout', () => {
            request.destroy();
            reject(new Error('Stripe HTTPS request timed out'));
        });
        request.on('error', reject);
        request.write(body);
        request.end();
    });
}

async function createCheckoutSession(secretKey, payload) {
    // On Vercel, the Stripe SDK can throw StripeConnectionError even with a valid
    // secret key. Direct IPv4-forced HTTPS to api.stripe.com is more reliable.
    if (process.env.VERCEL) {
        return stripeHttpsRequest(secretKey, '/checkout/sessions', payload);
    }

    const stripe = createStripeClient(secretKey);
    return stripe.checkout.sessions.create(payload);
}

function isStripeAuthError(err) {
    return err?.type === 'StripeAuthenticationError' ||
        err?.message?.includes('Invalid API Key') ||
        err?.code === 'invalid_api_key';
}

function stripeHttpsGet(secretKey, path) {
    return new Promise((resolve, reject) => {
        const request = https.request({
            hostname: 'api.stripe.com',
            port: 443,
            path: `/v1${path}`,
            method: 'GET',
            agent: stripeHttpAgent,
            headers: {
                Authorization: `Bearer ${secretKey}`
            },
            timeout: 30000
        }, (response) => {
            let raw = '';
            response.on('data', (chunk) => { raw += chunk; });
            response.on('end', () => {
                let parsed;
                try {
                    parsed = JSON.parse(raw);
                } catch (err) {
                    return reject(new Error(`Stripe returned invalid JSON (${response.statusCode})`));
                }
                if (response.statusCode >= 400) {
                    const err = new Error(parsed.error?.message || 'Stripe API error');
                    err.type = parsed.error?.type || 'StripeAPIError';
                    err.code = parsed.error?.code;
                    return reject(err);
                }
                resolve(parsed);
            });
        });

        request.on('timeout', () => {
            request.destroy();
            reject(new Error('Stripe HTTPS request timed out'));
        });
        request.on('error', reject);
        request.end();
    });
}

async function retrieveCheckoutSession(secretKey, sessionId) {
    if (process.env.VERCEL) {
        return stripeHttpsGet(secretKey, `/checkout/sessions/${sessionId}`);
    }

    const stripe = createStripeClient(secretKey);
    return stripe.checkout.sessions.retrieve(sessionId);
}

/** Paid checkouts of this store, newest first, with what was bought and whether it was refunded. */
async function listPaidCheckouts(secretKey, after, limit = 30) {
    const params = { limit, status: 'complete', expand: ['data.line_items', 'data.payment_intent.latest_charge'], ...(after ? { starting_after: after } : {}) };
    const direct = !!process.env.VERCEL, stripe = direct ? null : createStripeClient(secretKey);
    const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (Array.isArray(v) ? v.map(x => [k + '[]', x]) : [[k, String(v)]])));
    const page = await (direct ? stripeHttpsGet(secretKey, `/checkout/sessions?${query}`) : stripe.checkout.sessions.list(params));
    const all = page.data || [], mine = all.filter(isStoreOrder);
    for (const s of mine) { // Stripe sends only the first ten different items along
        if (s.line_items && s.line_items.has_more) s.line_items = await (direct ? stripeHttpsGet(secretKey, `/checkout/sessions/${s.id}/line_items?limit=100`) : stripe.checkout.sessions.listLineItems(s.id, { limit: 100 }));
    }
    return { mine, more: !!page.has_more, last: all.length ? all[all.length - 1].id : after };
}

// Stripe secret key: Vercel env vars in production; secrets.json fallback for local dev/tests.
async function getStripeSecretKey() {
    const envKey = sanitizeStripeKey(getStripeEnvRaw());
    if (envKey) return envKey;

    if (!process.env.VERCEL) {
        const secrets = await readJSON(SECRETS_PATH);
        return sanitizeStripeKey(secrets.stripeSecretKey || '');
    }

    return '';
}

// Helper to merge config with environment variables dynamically
async function getMergedConfig() {
    const config = siteConfig.upgrade(await readJSON(CONFIG_PATH));
    
    if (!config.stripe) {
        config.stripe = {
            enabled: false,
            publicKey: '',
            currency: 'usd',
            shippingFlatRate: 5.99,
            freeShippingThreshold: 65
        };
    }
    if (!config.chatbot) {
        config.chatbot = {
            enabled: true,
            name: "Aura",
            greeting: "Hi there! I'm Aura, your Herban Alchemy skincare guide.",
            systemPrompt: "",
            model: "gemini"
        };
    }

    // Merge Stripe overrides
    const stripeSecretKey = await getStripeSecretKey();
    const hasPublishableKey = !!(
        (config.stripe.publicKey && config.stripe.publicKey.trim()) ||
        process.env.STRIPE_PUBLISHABLE_KEY ||
        process.env.STRIPE_PUBLIC_KEY
    );

    config.stripe.ready = !!stripeSecretKey && stripeSecretKey.startsWith('sk_');
    config.stripe.keySource = stripeSecretKey ? 'env' : 'none';
    config.stripe.keyValid = stripeSecretKey.startsWith('sk_');
    config.stripe.keyMode = stripeSecretKey.startsWith('sk_live_') ? 'live' : (stripeSecretKey.startsWith('sk_test_') ? 'test' : 'unknown');
    config.stripe.keyLength = stripeSecretKey.length;
    const keyDiagnostics = getStripeKeyDiagnostics();
    config.stripe.keyRawLength = keyDiagnostics.rawLength;
    config.stripe.keyHasInvalidChars = keyDiagnostics.hasInvalidChars;
    config.stripe.keyInvalidChars = keyDiagnostics.invalidChars;

    if (process.env.STRIPE_ENABLED !== undefined) {
        config.stripe.enabled = process.env.STRIPE_ENABLED === 'true';
    } else if (stripeSecretKey) {
        // Secret key present (typically via Vercel env) — enable checkout automatically.
        config.stripe.enabled = true;
    } else if (hasPublishableKey) {
        config.stripe.enabled = true;
    }
    
    if (process.env.STRIPE_PUBLISHABLE_KEY) {
        config.stripe.publicKey = sanitizeStripeKey(process.env.STRIPE_PUBLISHABLE_KEY);
    } else if (process.env.STRIPE_PUBLIC_KEY) {
        config.stripe.publicKey = sanitizeStripeKey(process.env.STRIPE_PUBLIC_KEY);
    } else if (config.stripe.publicKey) {
        config.stripe.publicKey = sanitizeStripeKey(config.stripe.publicKey);
    }

    if (process.env.STRIPE_CURRENCY) {
        config.stripe.currency = process.env.STRIPE_CURRENCY;
    }
    if (process.env.STRIPE_SHIPPING_FLAT_RATE) {
        config.stripe.shippingFlatRate = parseFloat(process.env.STRIPE_SHIPPING_FLAT_RATE);
    }
    if (process.env.STRIPE_FREE_SHIPPING_THRESHOLD) {
        config.stripe.freeShippingThreshold = parseFloat(process.env.STRIPE_FREE_SHIPPING_THRESHOLD);
    }

    // Merge Chatbot overrides
    if (process.env.CHATBOT_ENABLED !== undefined) {
        config.chatbot.enabled = process.env.CHATBOT_ENABLED === 'true';
    }
    if (process.env.CHATBOT_NAME) {
        config.chatbot.name = process.env.CHATBOT_NAME;
    }
    if (process.env.CHATBOT_GREETING) {
        config.chatbot.greeting = process.env.CHATBOT_GREETING;
    }
    if (process.env.CHATBOT_MODEL) {
        config.chatbot.model = process.env.CHATBOT_MODEL;
    }
    if (process.env.CHATBOT_SYSTEM_PROMPT) {
        config.chatbot.systemPrompt = process.env.CHATBOT_SYSTEM_PROMPT;
    }

    return config;
}

// Auth Middleware
// Admin credentials: panel-saved values (in the Blob/secrets store) are the source
// of truth so they can be changed from inside the admin panel. The ADMIN_PASSWORD /
// ADMIN_USERNAME env vars are the bootstrap + break-glass recovery login (always
// accepted — see checkAuth and /api/login). There is intentionally NO hardcoded
// password default (public repo). Username defaults to 'admin' (not a secret).
async function getAdminPassword() {
    const secrets = await readJSON(SECRETS_PATH, {}).catch(err => {
        if (process.env.ADMIN_PASSWORD) return {};
        throw err;
    });
    return secrets.adminPassword || process.env.ADMIN_PASSWORD || '';
}

async function getAdminUsername() {
    const secrets = await readJSON(SECRETS_PATH, {}).catch(err => {
        if (process.env.ADMIN_PASSWORD) return {};
        throw err;
    });
    return secrets.adminUsername || process.env.ADMIN_USERNAME || 'admin';
}

// The preview copy can be opened without a password, to look around. It only ever holds made-up orders
// and messages and its own settings. None of this exists on the live store, where PREVIEW is false.
const TEST_ADMIN = 'test-admin';
const notInTest = (req, res, next) => (req.testAdmin ? res.status(400).json({ error: 'That part is switched off in the test admin.' }) : next());

async function checkAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const token = authHeader.split(' ')[1];
    if (PREVIEW && token === TEST_ADMIN) { req.testAdmin = true; return next(); }
    const adminPassword = await getAdminPassword();
    const envPassword = process.env.ADMIN_PASSWORD || '';
    const valid = (adminPassword && token === adminPassword) || (envPassword && token === envPassword);
    if (!valid) {
        return res.status(403).json({ error: 'Forbidden: Invalid password' });
    }
    next();
}

// PUBLIC CONFIG
app.get('/api/config', async (req, res) => {
    const [config, { reviews = [] }] = await Promise.all([getMergedConfig(), readReviews().catch(() => ({}))]);
    delete config.trash; // admin only
    config.ratings = ratings(reviews, config.products || []);
    if (PREVIEW) config.preview = true;
    res.set('Cache-Control', 'no-store').json(config);
});

// ADMIN: the saved config, including recently deleted products
app.get('/api/admin/config', checkAuth, async (req, res) => {
    const config = await getMergedConfig();
    if (PREVIEW) config.preview = true;
    res.set('Cache-Control', 'no-store').json(config);
});

async function saveConfigVersion(updated, res) {
    const current = siteConfig.upgrade(await readJSON(CONFIG_PATH));
    if ((Number(updated.rev) || 0) !== (current.rev || 0)) {
        return res.status(409).json({ error: 'The site was changed somewhere else since you opened this page. Reload to get the latest, then make your change again.' });
    }
    let next;
    try {
        next = siteConfig.clean(updated);
    } catch (err) {
        return res.status(400).json({ error: err.message });
    }
    next.rev = (current.rev || 0) + 1;
    next.savedAt = new Date().toISOString();
    next.savedNote = String(updated.savedNote || 'Changes').replace(/[<>]/g, '').slice(0, 140);
    if (!Array.isArray(updated.trash)) next.trash = current.trash || [];
    if (!(await writeJSON(CONFIG_PATH, next))) {
        return res.status(500).json({ error: 'Your changes did not save because storage did not respond. Please try again.' });
    }
    if (!useBlob) saveLocalHistory(next);
    res.json({ success: true, rev: next.rev, savedAt: next.savedAt });
}

app.post('/api/config', checkAuth, async (req, res) => {
    const updated = req.body;
    if (!updated || typeof updated !== 'object' || Array.isArray(updated)) {
        return res.status(400).json({ error: 'Invalid config structure' });
    }
    await saveConfigVersion(updated, res);
});

// HISTORY — earlier saves of the site, newest first
const HISTORY_DIR = path.join(process.cwd(), 'data', 'config-history');
function saveLocalHistory(config) {
    try {
        fs.mkdirSync(HISTORY_DIR, { recursive: true });
        fs.writeFileSync(path.join(HISTORY_DIR, `${Date.now()}.json`), JSON.stringify(config));
    } catch (err) { console.error('Local history error:', err); }
}
async function readHistory() {
    if (useBlob) {
        // the settings from before the redesign stay at the bottom of the list for good
        const versions = [...(await listStoreVersions('config')).slice(0, 20), ...(await listStoreVersions('config', LIVE_DIR)).slice(0, 1)];
        return Promise.all(versions.map(async b => {
            try { return { id: b.pathname, at: b.uploadedAt, config: JSON.parse(await fetchBlobText(b)) }; } catch (e) { return null; }
        })).then(list => list.filter(Boolean));
    }
    if (!fs.existsSync(HISTORY_DIR)) return [];
    return fs.readdirSync(HISTORY_DIR).sort().reverse().slice(0, 20).map(f => ({
        id: f, at: new Date(parseInt(f, 10)).toISOString(), config: JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, f), 'utf8'))
    }));
}
app.get('/api/admin/history', checkAuth, async (req, res) => {
    const list = await readHistory();
    res.set('Cache-Control', 'no-store').json({ versions: list.map(v => ({ id: v.id, at: v.at, note: v.config.savedNote || (v.id.startsWith(LIVE_DIR + '/') ? 'Before the redesign' : 'Earlier save'), products: (v.config.products || []).length })) });
});
app.post('/api/admin/restore', checkAuth, async (req, res) => {
    const version = (await readHistory()).find(v => v.id === req.body.id);
    if (!version) return res.status(404).json({ error: 'That version is no longer available.' });
    const current = siteConfig.upgrade(await readJSON(CONFIG_PATH));
    const restored = siteConfig.upgrade(version.config);
    await saveConfigVersion({ ...restored, rev: current.rev || 0, savedNote: `Went back to ${new Date(version.at).toLocaleString('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' })} ET` }, res);
});

// SECRETS
app.get('/api/secrets', checkAuth, async (req, res) => {
    const secrets = await readJSON(SECRETS_PATH);
    const geminiApiKey = secrets.geminiApiKey || process.env.GEMINI_API_KEY;
    const openaiApiKey = secrets.openaiApiKey || process.env.OPENAI_API_KEY;
    const stripeSecretKey = await getStripeSecretKey();
    const stripeFromEnv = !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_SECRET_KEY.trim());
    const adminUsername = req.testAdmin ? 'test' : await getAdminUsername();
    // Exclude actual password for safety, return mask details. The username is not a secret.
    res.json({
        adminUsername,
        geminiApiKey: geminiApiKey ? '••••••••••••••••' : '',
        openaiApiKey: openaiApiKey ? '••••••••••••••••' : '',
        hasGemini: !!geminiApiKey,
        hasOpenai: !!openaiApiKey,
        hasStripe: !!stripeSecretKey,
        stripeFromEnv
    });
});

app.post('/api/secrets', checkAuth, notInTest, async (req, res) => {
    const { geminiApiKey, openaiApiKey, adminUsername, adminPassword } = req.body;
    const secrets = await readJSON(SECRETS_PATH);

    if (geminiApiKey !== undefined && geminiApiKey !== '••••••••••••••••') {
        secrets.geminiApiKey = typeof geminiApiKey === 'string' ? geminiApiKey.trim() : geminiApiKey;
    }
    if (openaiApiKey !== undefined && openaiApiKey !== '••••••••••••••••') {
        secrets.openaiApiKey = typeof openaiApiKey === 'string' ? openaiApiKey.trim() : openaiApiKey;
    }
    if (adminUsername && adminUsername.trim() !== '') {
        secrets.adminUsername = adminUsername.trim();
    }
    if (adminPassword && adminPassword.trim() !== '') {
        secrets.adminPassword = typeof adminPassword === 'string' ? adminPassword.trim() : adminPassword;
    }

    const success = await writeJSON(SECRETS_PATH, secrets);
    if (success) {
        res.json({ success: true, message: 'Secrets updated successfully' });
    } else {
        res.status(500).json({ error: 'Failed to save secrets' });
    }
});

// TEST ADMIN — a few made-up messages, and a way to put the preview copy back to how the live store is now
async function fillTestInbox() {
    const now = await readJSON(LEADS_PATH, { leads: [] });
    if (now.filled) return;
    const made = sampleInbox();
    await writeJSON(LEADS_PATH, { ...now, filled: true, leads: [...made.leads, ...(now.leads || [])], messages: [...made.messages, ...(now.messages || [])] });
}
if (PREVIEW) app.post('/api/admin/start-over', checkAuth, async (req, res) => {
    if (useBlob) {
        const { blobs } = await blobList({ prefix: 'herban-preview/', token: BLOB_TOKEN, limit: 1000 });
        if (blobs.length) await blobDel(blobs.map(b => b.url), { token: BLOB_TOKEN });
    } else [LEADS_PATH, ORDERS_PATH, REVIEWS_PATH].forEach(f => fs.rmSync(f, { force: true }));
    await fillTestInbox();
    res.json({ success: true });
});

// LOGIN
app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (PREVIEW && req.body.test === true) {
        await fillTestInbox();
        return res.json({ success: true, token: TEST_ADMIN, username: '' });
    }
    const adminPassword = await getAdminPassword();
    const adminUsername = await getAdminUsername();
    if (!adminPassword) {
        return res.status(503).json({ error: 'Admin access is not configured. Set ADMIN_USERNAME and ADMIN_PASSWORD in your Vercel environment variables and redeploy; after logging in you can change them here.' });
    }
    const norm = (s) => (s || '').trim().toLowerCase();
    const envUsername = process.env.ADMIN_USERNAME || 'admin';
    const envPassword = process.env.ADMIN_PASSWORD || '';
    // Primary = current (panel-saved, else env) credentials. Break-glass = the env
    // credentials are always accepted too, so a forgotten panel password can be
    // recovered from Vercel without losing access.
    const primaryOk = norm(username) === norm(adminUsername) && password === adminPassword;
    const breakGlassOk = !!envPassword && norm(username) === norm(envUsername) && password === envPassword;
    if (primaryOk || breakGlassOk) {
        res.json({ success: true, token: password, username: primaryOk ? adminUsername : envUsername });
    } else {
        res.status(401).json({ error: 'Invalid username or password' });
    }
});

// ADMIN SETUP STATUS (public, no secrets) — tells the panel whether to show the
// first-run "create admin" screen or the normal login, and whether storage persists.
app.get('/api/admin-status', async (req, res) => {
    const adminPassword = await getAdminPassword();
    // Persistent unless we're on Vercel with no Blob store (then writes hit ephemeral /tmp).
    const persistentStorage = useBlob || !process.env.VERCEL;
    res.json({ configured: !!adminPassword, persistentStorage, preview: PREVIEW });
});

// FIRST-RUN ADMIN SETUP — lets the owner create the admin login from the page itself,
// with no Vercel env var. Works ONLY while no admin password exists yet; once one is
// set it returns 403, so it can't hijack a configured panel.
app.post('/api/admin-setup', async (req, res) => {
    const existing = await getAdminPassword();
    if (existing) {
        return res.status(403).json({ error: 'Admin is already set up. Log in and change your credentials in Settings.' });
    }
    if (process.env.VERCEL && !useBlob) {
        return res.status(503).json({ error: 'Storage is not connected, so a password set here would not be saved. Connect a Vercel Blob store to this project (Storage tab), or set ADMIN_PASSWORD in the environment variables, then reload.' });
    }
    const { username, password } = req.body;
    const cleanUser = typeof username === 'string' ? username.trim() : '';
    if (!cleanUser) {
        return res.status(400).json({ error: 'Choose a username.' });
    }
    if (typeof password !== 'string' || password.length < 6) {
        return res.status(400).json({ error: 'Choose a password of at least 6 characters.' });
    }
    const secrets = await readJSON(SECRETS_PATH, {});
    secrets.adminUsername = cleanUser;
    secrets.adminPassword = password;
    const saved = await writeJSON(SECRETS_PATH, secrets);
    if (!saved) {
        return res.status(500).json({ error: 'Could not save the admin login. Please try again.' });
    }
    res.json({ success: true, token: password, username: cleanUser });
});

// ==========================================
// CUSTOMER AUTHENTICATION & MANAGEMENT
// ==========================================

// CUSTOMER AUTH HELPERS
// Customer passwords. This version reads two formats but still writes the older one (sha256), because
// the previous site cannot read the other. When the redesign is here to stay, set STRONG_PASSWORDS to
// true: new accounts are then salted and slow to guess, and each older one is upgraded at its next sign-in.
const STRONG_PASSWORDS = false;
const sha256 = text => crypto.createHash('sha256').update(String(text)).digest('hex');
const strongHash = (password, salt = crypto.randomBytes(16).toString('hex')) => `s2$${salt}$${crypto.scryptSync(String(password), salt, 32).toString('hex')}`;
const hashPassword = password => (STRONG_PASSWORDS ? strongHash(password) : sha256(password));
function passwordMatches(password, saved) {
    const [kind, salt] = String(saved || '').split('$');
    const made = kind === 's2' ? strongHash(password, salt) : sha256(password);
    const a = Buffer.from(made), b = Buffer.from(String(saved || ''));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// New accounts used to be created with two sample orders. A real order always has a Stripe session.
const SAMPLE_ORDERS = { 'Sweet Auburn Butter Glaze': 76, 'Raw White Shea Butter': 34 };
const realOrders = orders => (orders || []).filter(o => o.stripeSessionId || !(o.items && o.items.length === 1 && SAMPLE_ORDERS[o.items[0].name] === o.total && o.status === 'Delivered'));
const publicCustomer = ({ passwordHash, sessionToken, ...c }) => ({ ...c, orders: realOrders(c.orders) });

async function checkCustomerAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: Missing token' });
    }
    const token = authHeader.split(' ')[1];
    const customersData = await readJSON(CUSTOMERS_PATH, { customers: [] });
    const customer = customersData.customers.find(c => c.sessionToken === token);
    if (!customer) {
        return res.status(403).json({ error: 'Forbidden: Invalid token' });
    }
    req.customer = customer;
    req.customersData = customersData;
    next();
}

// CUSTOMER REGISTER
app.post('/api/customer/register', async (req, res) => {
    const { name, email, password, phone, address } = req.body;
    if (!name || !email || !password) {
        return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    const customersData = await readJSON(CUSTOMERS_PATH, { customers: [] });
    const cleanEmail = email.trim().toLowerCase();
    if (customersData.customers.some(c => c.email === cleanEmail)) {
        return res.status(400).json({ error: 'An account with this email already exists' });
    }

    const customerId = 'cust_' + Math.random().toString(36).substr(2, 9);
    const token = crypto.randomBytes(16).toString('hex');

    const newCustomer = {
        id: customerId,
        name: name.trim(),
        email: cleanEmail,
        passwordHash: hashPassword(password),
        phone: phone ? phone.trim() : '',
        address: address || { street: '', city: '', state: '', zip: '' },
        orders: [],
        sessionToken: token,
        createdAt: new Date().toISOString()
    };

    customersData.customers.push(newCustomer);
    const success = await writeJSON(CUSTOMERS_PATH, customersData);
    if (!success) {
        return res.status(500).json({ error: 'Failed to register customer' });
    }

    res.json({ success: true, token, customer: publicCustomer(newCustomer) });
});

// CUSTOMER LOGIN
app.post('/api/customer/login', async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ error: 'Email and password are required' });
    }
    const customersData = await readJSON(CUSTOMERS_PATH, { customers: [] });
    const cleanEmail = email.trim().toLowerCase();
    const customer = customersData.customers.find(c => c.email === cleanEmail);
    if (!customer) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!passwordMatches(password, customer.passwordHash)) {
        return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (STRONG_PASSWORDS && !String(customer.passwordHash).startsWith('s2$')) customer.passwordHash = strongHash(password);

    const token = crypto.randomBytes(16).toString('hex');
    customer.sessionToken = token;

    const success = await writeJSON(CUSTOMERS_PATH, customersData);
    if (!success) {
        return res.status(500).json({ error: 'Failed to create session' });
    }

    res.json({ success: true, token, customer: publicCustomer(customer) });
});

// CUSTOMER GET PROFILE
app.get('/api/customer/profile', checkCustomerAuth, (req, res) => {
    res.json({ success: true, customer: publicCustomer(req.customer) });
});

// CUSTOMER UPDATE PROFILE
app.post('/api/customer/update', checkCustomerAuth, async (req, res) => {
    const { name, email, phone, address } = req.body;
    const customer = req.customer;
    
    if (name) customer.name = name.trim();
    if (email) {
        const cleanEmail = email.trim().toLowerCase();
        if (cleanEmail !== customer.email) {
            const exists = req.customersData.customers.some(c => c.email === cleanEmail);
            if (exists) {
                return res.status(400).json({ error: 'An account with this email already exists' });
            }
            customer.email = cleanEmail;
        }
    }
    if (phone !== undefined) customer.phone = phone.trim();
    if (address) {
        customer.address = {
            street: address.street ? address.street.trim() : '',
            city: address.city ? address.city.trim() : '',
            state: address.state ? address.state.trim() : '',
            zip: address.zip ? address.zip.trim() : ''
        };
    }

    const success = await writeJSON(CUSTOMERS_PATH, req.customersData);
    if (!success) {
        return res.status(500).json({ error: 'Failed to update profile' });
    }

    res.json({ success: true, customer: publicCustomer(customer) });
});

// GET LEADS (Protected)
app.get('/api/leads', checkAuth, async (req, res) => {
    const leadsData = await readJSON(LEADS_PATH, { leads: [] });
    res.json(leadsData);
});

// POST LEAD (Public)
app.post('/api/leads', async (req, res) => {
    const { email, variantId, variantTitle } = req.body;
    if (typeof email !== 'string' || !email.includes('@') || email.length > 200) {
        return res.status(400).json({ error: 'A valid email is required' });
    }

    const leadsData = await readJSON(LEADS_PATH, { leads: [] });
    leadsData.leads = leadsData.leads || [];
    const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const message = text(req.body.message, 5000);
    if (message) {
        leadsData.messages = leadsData.messages || [];
        leadsData.messages.push({
            id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7), email: text(email, 200), name: text(req.body.name, 160),
            subject: text(req.body.subject, 160), message, timestamp: new Date().toISOString()
        });
        leadsData.messages = leadsData.messages.slice(-1000);
        if (!(await writeJSON(LEADS_PATH, leadsData))) return res.status(500).json({ error: 'Failed to send message' });
        return res.json({ success: true });
    }

    // One entry per email. Someone already on the list can still ask to hear about a coming-soon product.
    const wants = text(req.body.wants, 120).replace(/[<>]/g, ''), known = leadsData.leads.find(l => l.email === email.trim().toLowerCase());
    if (!known || (wants && !(known.wants || []).includes(wants))) {
        if (known) known.wants = [...(known.wants || []), wants].slice(-20);
        else leadsData.leads.push({
            id: Date.now().toString() + '_' + Math.random().toString(36).substr(2, 5),
            email: email.trim().toLowerCase(),
            variantId: text(variantId, 60) || 'default',
            variantTitle: text(variantTitle, 160) || 'The Atlanta Collection',
            ...(wants ? { wants: [wants] } : {}),
            timestamp: new Date().toISOString(),
            status: 'Subscribed'
        });
        const success = await writeJSON(LEADS_PATH, leadsData);
        if (!success) {
            return res.status(500).json({ error: 'Failed to save lead' });
        }
    }
    
    res.json({ success: true });
});

// DELETE LEAD (Protected)
app.delete('/api/leads', checkAuth, async (req, res) => {
    const { id, clearAll } = req.query;

    if (clearAll === 'true') {
        const success = await writeJSON(LEADS_PATH, { ...(await readJSON(LEADS_PATH, { leads: [] })), leads: [] });
        if (success) {
            return res.json({ success: true, message: 'All leads cleared' });
        } else {
            return res.status(500).json({ error: 'Failed to clear leads' });
        }
    }

    if (!id) {
        return res.status(400).json({ error: 'Lead ID is required' });
    }

    const leadsData = await readJSON(LEADS_PATH, { leads: [] });
    const count = () => leadsData.leads.length + (leadsData.messages || []).length;
    const originalLength = count();
    leadsData.leads = leadsData.leads.filter(l => l.id !== id);
    if (leadsData.messages) leadsData.messages = leadsData.messages.filter(m => m.id !== id);
    
    if (count() === originalLength) {
        return res.status(404).json({ error: 'Lead not found' });
    }

    const success = await writeJSON(LEADS_PATH, leadsData);
    if (success) {
        res.json({ success: true, message: 'Lead deleted successfully' });
    } else {
        res.status(500).json({ error: 'Failed to delete lead' });
    }
});

// REVIEWS. Anyone can send one. It shows on the site only after the owner reads it and says so.
async function readReviews() {
    const data = await readJSON(REVIEWS_PATH, { reviews: [] });
    return PREVIEW ? withSamples(data) : data;
}
app.get('/api/reviews', async (req, res) => {
    const [{ reviews = [] }, config] = await Promise.all([readReviews(), getMergedConfig()]);
    res.set('Cache-Control', 'no-store').json({ reviews: forShoppers(reviews, config.products) });
});
app.post('/api/reviews', async (req, res) => {
    const body = req.body || {};
    if (body.website) return res.json({ success: true }); // a box people never see: only robots fill it in
    let review;
    try { review = makeReview(body); } catch (err) { return res.status(400).json({ error: err.message }); }
    const data = await readReviews(), list = data.reviews || [];
    if (list.filter(r => r.status === 'new').length >= 300) return res.status(429).json({ error: 'We have a lot of reviews to read right now. Please try again in a few days.' });
    if (!isRepeat(list, review)) { // a double tap sends it once
        if (!(await writeJSON(REVIEWS_PATH, { ...data, reviews: [...list, review] }))) return res.status(500).json({ error: 'That did not send. Please try again.' });
    }
    res.json({ success: true });
});
app.get('/api/admin/reviews', checkAuth, async (req, res) => {
    const { reviews = [] } = await readReviews();
    res.set('Cache-Control', 'no-store').json({ reviews: [...reviews].sort((a, b) => b.at.localeCompare(a.at)) });
});
app.post('/api/admin/reviews', checkAuth, async (req, res) => {
    const { id, action } = req.body || {}, data = await readReviews();
    let list = data.reviews || [];
    if (action === 'add') {
        try { list = [...list, { ...makeReview(req.body, { by: 'owner' }), status: 'shown' }]; } catch (err) { return res.status(400).json({ error: err.message }); }
    } else {
        const r = list.find(x => x.id === id);
        if (!r) return res.status(404).json({ error: 'That review is no longer here.' });
        if (action === 'delete') list = list.filter(x => x !== r);
        else if (action === 'show' || action === 'hide') r.status = action === 'show' ? 'shown' : 'hidden';
        else return res.status(400).json({ error: 'Nothing to do.' });
    }
    if (!(await writeJSON(REVIEWS_PATH, { ...data, reviews: list }))) return res.status(500).json({ error: 'That did not save because storage did not respond. Please try again.' });
    res.json({ success: true });
});

// AI PROXY CHAT
app.post('/api/chat', async (req, res) => {
    const { message, history } = req.body;
    if (!message) {
        return res.status(400).json({ error: 'Message is required' });
    }

    const config = await getMergedConfig();
    const secrets = await readJSON(SECRETS_PATH);
    const chatbot = config.chatbot || { enabled: true, model: 'gemini', systemPrompt: '' };
    const isThemeGen = req.body.isThemeGen || false;

    // Only the signed-in admin's theme tool may bring its own instructions. Otherwise anyone
    // could run their own bot on the store's AI account.
    if (isThemeGen || req.body.systemPrompt) {
        let signedIn = false;
        await checkAuth(req, res, () => notInTest(req, res, () => { signedIn = true; }));
        if (!signedIn) return;
    }

    if (!chatbot.enabled && !isThemeGen) {
        return res.status(400).json({ error: 'Chatbot is currently disabled' });
    }

    const { email, service, wholesale, phone } = config.contact || {};
    const reach = [service && `${service} for orders, returns and help`, wholesale && `${wholesale} for wholesale`, email && `${email} for everything else`, phone && `phone ${phone}`].filter(Boolean).join('; ') || 'the Contact page on this site';
    const soon = (config.products || []).filter(p => p.soon).map(p => `${p.displayName || p.name} (${p.size})`).join(', ');
    const systemPrompt = (req.body.systemPrompt || chatbot.systemPrompt || 'You are Aura, an AI assistant for Herban Alchemy.')
        + (isThemeGen ? '' : '\n\nHouse style: never use the words "ritual" or "melanated". Say "routine" and "every skin tone" instead.'
            + ` In the shop, the whipped butter is under "${kindName(config, 'glaze')}", the body oil under "${kindName(config, 'oil')}", and the raw butters and carrier oils under "${kindName(config, 'raw')}", where the oils are called "${kindName(config, 'carrier')}".`
            + (soon ? `\n\nComing soon, not for sale yet: ${soon}. Never give a price or a date for these.` : '')
            + `\n\nHow customers reach the store: ${reach}. Never give out any other email, phone number or address.`);
    const activeModel = chatbot.model || 'gemini';
    const geminiApiKey = secrets.geminiApiKey || process.env.GEMINI_API_KEY;
    const openaiApiKey = secrets.openaiApiKey || process.env.OPENAI_API_KEY;

    try {
        if (activeModel === 'gemini') {
            if (!geminiApiKey) {
                return res.status(400).json({ error: 'Gemini API key is not configured' });
            }

            // Construct Gemini content with system instruction and history
            const contents = [];
            
            // Add conversation history
            if (history && Array.isArray(history)) {
                history.forEach(turn => {
                    contents.push({
                        role: turn.role === 'assistant' ? 'model' : 'user',
                        parts: [{ text: turn.content }]
                    });
                });
            }
            
            // Add current message
            contents.push({
                role: 'user',
                parts: [{ text: message }]
            });

            const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${geminiApiKey}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: contents,
                    systemInstruction: {
                        parts: [{ text: systemPrompt }]
                    },
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 2048
                    }
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Gemini API Error: ${response.status} ${errText}`);
            }

            const data = await response.json();
            const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || 'I am sorry, I was unable to formulate a response.';
            res.json({ reply: siteConfig.rewriteWording(reply) });

        } else if (activeModel === 'openai') {
            if (!openaiApiKey) {
                return res.status(400).json({ error: 'OpenAI API key is not configured' });
            }

            const messages = [
                { role: 'system', content: systemPrompt }
            ];

            // Add history
            if (history && Array.isArray(history)) {
                history.forEach(turn => {
                    messages.push({ role: turn.role, content: turn.content });
                });
            }

            // Add current user message
            messages.push({ role: 'user', content: message });

            const response = await fetch('https://api.openai.com/v1/chat/completions', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${openaiApiKey}`
                },
                body: JSON.stringify({
                    model: 'gpt-4o-mini',
                    messages: messages,
                    temperature: 0.7,
                    max_tokens: 2048
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`OpenAI API Error: ${response.status} ${errText}`);
            }

            const data = await response.json();
            const reply = data.choices?.[0]?.message?.content || 'I am sorry, I was unable to formulate a response.';
            res.json({ reply: siteConfig.rewriteWording(reply) });
        } else {
            res.status(400).json({ error: 'Unsupported active AI model' });
        }
    } catch (error) {
        console.error('AI Proxy Error:', error);
        res.status(500).json({ error: error.message || 'Error communicating with AI service' });
    }
});

// IMAGE GENERATION PROXY (Protected)
app.post('/api/generate-image', checkAuth, notInTest, async (req, res) => {
    const { prompt, target, engine } = req.body;
    if (!prompt || !target || !engine) {
        return res.status(400).json({ error: 'Prompt, target, and engine are required' });
    }

    const isValidTarget = typeof target === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(target);
    if (!isValidTarget) {
        return res.status(400).json({ error: 'Invalid target identifier. Must be alphanumeric with underscores/hyphens only.' });
    }

    const secrets = await readJSON(SECRETS_PATH);
    const geminiApiKey = secrets.geminiApiKey || process.env.GEMINI_API_KEY;
    const openaiApiKey = secrets.openaiApiKey || process.env.OPENAI_API_KEY;
    const targetFilename = `generated_${target}.jpg`;
    const targetPath = path.join(process.cwd(), 'assets', targetFilename);

    try {
        let base64Data = '';

        if (engine === 'gemini') {
            if (!geminiApiKey) {
                return res.status(400).json({ error: 'Gemini API key is not configured' });
            }

            const url = `https://generativelanguage.googleapis.com/v1beta/models/imagen-4.0-fast-generate-001:predict?key=${geminiApiKey}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    instances: [
                        { prompt: prompt }
                    ],
                    parameters: {
                        sampleCount: 1,
                        outputMimeType: 'image/jpeg',
                        aspectRatio: '1:1'
                    }
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`Gemini Imagen Error: ${response.status} ${errText}`);
            }

            const data = await response.json();
            base64Data = data.predictions?.[0]?.bytesBase64Encoded;
            if (!base64Data) {
                throw new Error('No image data returned from Gemini Imagen');
            }

        } else if (engine === 'openai') {
            if (!openaiApiKey) {
                return res.status(400).json({ error: 'OpenAI API key is not configured' });
            }

            const response = await fetch('https://api.openai.com/v1/images/generations', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${openaiApiKey}`
                },
                body: JSON.stringify({
                    model: 'dall-e-3',
                    prompt: prompt,
                    n: 1,
                    size: '1024x1024',
                    response_format: 'b64_json'
                })
            });

            if (!response.ok) {
                const errText = await response.text();
                throw new Error(`OpenAI DALL-E Error: ${response.status} ${errText}`);
            }

            const data = await response.json();
            base64Data = data.data?.[0]?.b64_json;
            if (!base64Data) {
                throw new Error('No image data returned from OpenAI DALL-E');
            }
        } else {
            return res.status(400).json({ error: 'Unsupported active image generation engine' });
        }

        // Save base64 string to file
        const imageBuffer = Buffer.from(base64Data, 'base64');
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.writeFileSync(targetPath, imageBuffer);

        res.json({
            success: true,
            imageUrl: `assets/${targetFilename}?t=${Date.now()}`
        });

    } catch (error) {
        console.error('Image Generation Error:', error);
        res.status(500).json({ error: error.message || 'Error generating image' });
    }
});

// PHOTO UPLOADS — kept in Blob storage (the deployed disk is read-only) and served
// back through /api/media, since the store is private.
const MEDIA_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const MEDIA_DIR = path.join(process.cwd(), 'data', 'media');

function sniffImage(buf) {
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
    if (buf.slice(0, 8).toString('hex') === '89504e470d0a1a0a') return 'png';
    if (buf.slice(0, 4).toString() === 'RIFF' && buf.slice(8, 12).toString() === 'WEBP') return 'webp';
    if (buf.slice(0, 4).toString() === 'GIF8') return 'gif';
    return null;
}

app.post('/api/upload', checkAuth, async (req, res) => {
    const { filename, base64Data } = req.body || {};
    const match = /^data:[^;,]*;base64,(.+)$/.exec(base64Data || '');
    if (!match) return res.status(400).json({ error: 'No picture was received. Please pick it again.' });
    const buffer = Buffer.from(match[1], 'base64');
    const ext = sniffImage(buffer);
    if (!ext) return res.status(400).json({ error: 'That file is not a photo this site can show. Use a JPG or PNG.' });

    const base = path.basename(String(filename || 'photo')).replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';
    const name = `${base}-${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}.${ext}`;
    try {
        if (useBlob) {
            await blobPut(`${MEDIA_STORE}/${name}`, buffer, { access: 'private', addRandomSuffix: false, contentType: MEDIA_TYPES[ext], token: BLOB_TOKEN });
        } else if (process.env.VERCEL) {
            return res.status(503).json({ error: 'Photo storage is not connected to this site.' });
        } else {
            fs.mkdirSync(MEDIA_DIR, { recursive: true });
            fs.writeFileSync(path.join(MEDIA_DIR, name), buffer);
        }
        res.json({ success: true, url: `api/media/${name}` });
    } catch (err) {
        console.error('File Upload Error:', err);
        res.status(500).json({ error: 'The photo did not upload. Please try again.' });
    }
});

app.get('/api/media/:name', async (req, res) => {
    const m = /^[a-z0-9-]+\.(jpg|png|webp|gif)$/.exec(req.params.name);
    if (!m) return res.status(404).end();
    let body;
    if (useBlob) {
        const fetchFrom = dir => blobGet(`${dir}/${m[0]}`, { access: 'private', token: BLOB_TOKEN }).catch(() => null);
        let file = await fetchFrom(MEDIA_STORE);
        if (!(file && file.stream) && PREVIEW) file = await fetchFrom(LIVE_MEDIA);
        if (!file || !file.stream) return res.status(404).end();
        body = Buffer.from(await new Response(file.stream).arrayBuffer());
    } else {
        const f = path.join(MEDIA_DIR, m[0]);
        if (!fs.existsSync(f)) return res.status(404).end();
        body = fs.readFileSync(f);
    }
    res.set({ 'Content-Type': MEDIA_TYPES[m[1]], 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable', 'X-Content-Type-Options': 'nosniff' }).send(body);
});

// CREATE STRIPE CHECKOUT SESSION ENDPOINT (Public)
app.post('/api/create-checkout-session', async (req, res) => {
    if (PREVIEW) return res.status(503).json({ error: PREVIEW_NO_PAYMENTS });
    let { items, email } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Cart items are required' });
    }

    try {
        const config = await getMergedConfig();
        const stripeSecretKey = sanitizeStripeKey(getStripeEnvRaw());
        const stripeEnabled = config.stripe && config.stripe.enabled;

        if (!stripeSecretKey) {
            return res.status(400).json({ error: 'Stripe is not configured. Add STRIPE_SECRET_KEY (sk_live_... or sk_test_...) in your Vercel project environment variables, then redeploy.' });
        }
        const keyDiagnostics = getStripeKeyDiagnostics();
        if (keyDiagnostics.hasInvalidChars) {
            return res.status(400).json({
                error: `STRIPE_SECRET_KEY is corrupted: it contains ${keyDiagnostics.invalidChars} non-ASCII character(s) at position(s) ${keyDiagnostics.invalidPositions.join(', ')}. In Stripe Dashboard, click Reveal on the Secret key, copy it with the copy button, and paste it directly into Vercel — do not retype it or paste through email, Word, or Notes.`
            });
        }
        if (!stripeSecretKey.startsWith('sk_')) {
            return res.status(400).json({
                error: 'STRIPE_SECRET_KEY must be a Stripe secret key (starts with sk_live_ or sk_test_). A publishable key (pk_) was detected — check your Vercel environment variables.'
            });
        }
        if (!stripeEnabled) {
            return res.status(400).json({ error: 'Stripe payments are disabled. Enable them in the admin Payments tab.' });
        }

        // Authenticate the customer if an Authorization token is provided
        let customerId = null;
        let customerEmail = email || '';

        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            const token = authHeader.split(' ')[1];
            const customersData = await readJSON(CUSTOMERS_PATH, { customers: [] });
            const customer = customersData.customers.find(c => c.sessionToken === token);
            if (customer) {
                customerId = customer.id;
                customerEmail = customer.email;
            }
        }

        const currency = config.stripe.currency || 'usd';
        const shippingFlatRate = parseFloat(config.stripe.shippingFlatRate || 5.99);
        const freeShippingThreshold = parseFloat(config.stripe.freeShippingThreshold || 65);

        // Prices come from the saved products, never from the shopper's browser. This also
        // means a price change in the admin reaches carts that were filled earlier.
        const unavailable = [];
        items = items.map(item => {
            const product = siteConfig.findCartProduct(config.products || [], item);
            if (!product || product.soldOut) { unavailable.push(item.scent ? `${item.name} (${item.scent})` : item.name); return null; }
            return { ...item, name: product.displayName || product.name, price: product.price, image: photoFor(product, item.scent) || packFor(product), qty: Math.max(1, Math.min(99, parseInt(item.qty, 10) || 1)) };
        }).filter(Boolean);
        if (unavailable.length) {
            return res.status(400).json({ error: `No longer available: ${unavailable.join(', ')}. Please remove it from your cart to check out` });
        }

        // Sum total amount for shipping calculations
        const totalAmount = items.reduce((sum, item) => {
            const price = parseFloat(item.price) || 0;
            const qty = parseInt(item.qty, 10) || 1;
            return sum + (price * qty);
        }, 0);

        // Resolve absolute URL helper
        const getAbsoluteUrl = (pathStr) => {
            const host = req.get('host');
            const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
            return `${protocol}://${host}${pathStr}`;
        };

        // Format cart items to Stripe Line Items
        const line_items = items.map(item => {
            const price = parseFloat(item.price) || 0;
            const qty = parseInt(item.qty, 10) || 1;
            const line = {
                price_data: {
                    currency: currency,
                    product_data: {
                        name: item.scent ? `${item.name} (${item.scent})` : item.name,
                    },
                    unit_amount: Math.round(price * 100), // Stripe expects unit price in cents
                },
                quantity: qty
            };

            // Safely append absolute image URL if present and is a public URL
            if (item.image) {
                try {
                    const imgUrl = /^https:/.test(item.image) ? item.image : getAbsoluteUrl('/' + item.image.replace(/^\/+/, ''));
                    // Stripe requires publicly accessible image URLs and throws an error for localhost/loopbacks
                    if (!imgUrl.includes('localhost') && !imgUrl.includes('127.0.0.1') && !imgUrl.includes('[::1]')) {
                        line.price_data.product_data.images = [imgUrl];
                    }
                } catch (e) {
                    // Ignore image URL formatting errors
                }
            }

            return line;
        });

        // Set up shipping options dynamically in Stripe Checkout
        const shipping_options = [];
        if (shippingFlatRate > 0) {
            const isFree = totalAmount >= freeShippingThreshold;
            shipping_options.push({
                shipping_rate_data: {
                    type: 'fixed_amount',
                    fixed_amount: {
                        amount: isFree ? 0 : Math.round(shippingFlatRate * 100),
                        currency: currency
                    },
                    display_name: isFree ? 'Free Shipping (Over $' + freeShippingThreshold + ')' : 'Standard Shipping',
                    delivery_estimate: {
                        minimum: { unit: 'business_day', value: 3 },
                        maximum: { unit: 'business_day', value: 5 }
                    }
                }
            });
        }

        const sessionPayload = {
            payment_method_types: ['card'],
            line_items,
            mode: 'payment',
            success_url: getAbsoluteUrl('/success.html?session_id={CHECKOUT_SESSION_ID}'),
            cancel_url: getAbsoluteUrl('/index.html?cart_open=true'),
            shipping_address_collection: {
                allowed_countries: ['US', 'CA', 'GB']
            }
        };
        if (customerEmail) sessionPayload.customer_email = customerEmail;
        if (shipping_options.length > 0) sessionPayload.shipping_options = shipping_options;

        const session = await createCheckoutSession(stripeSecretKey, sessionPayload);

        // Save the pending order. The shopper can still pay if this write fails.
        try {
        const pendingOrdersData = await readJSON(PENDING_ORDERS_PATH, { pendingOrders: {} });
        pendingOrdersData.pendingOrders[session.id] = {
            items: items.map(item => ({
                id: item.id || null,
                name: item.name,
                qty: item.qty,
                price: item.price,
                image: item.image || '',
                scent: item.scent || ''
            })),
            total: totalAmount + (totalAmount >= freeShippingThreshold ? 0 : shippingFlatRate),
            email: customerEmail,
            customerId: customerId,
            createdAt: new Date().toISOString()
        };
        await writeJSON(PENDING_ORDERS_PATH, pendingOrdersData);
        } catch (err) { console.error('Pending order was not recorded:', session.id, err); }

        res.json({
            success: true,
            url: session.url
        });

    } catch (err) {
        console.error('Stripe Checkout Error:', err.type || '', err.code || '', err.message, err.stack);
        let message = err.message || 'Error generating payment checkout session';
        if (isStripeAuthError(err)) {
            const stripeSecretKey = await getStripeSecretKey();
            const keyDiagnostics = getStripeKeyDiagnostics();
            const keyHint = stripeSecretKey
                ? `Detected key: ${stripeSecretKey.startsWith('sk_live_') ? 'live' : stripeSecretKey.startsWith('sk_test_') ? 'test' : 'unknown'} mode, ${stripeSecretKey.length} characters.`
                : '';
            const invalidHint = keyDiagnostics.hasInvalidChars
                ? ` The key contains ${keyDiagnostics.invalidChars} non-ASCII character(s) and is corrupted — re-copy it from Stripe with the copy button, without pasting through email, Word, or Notes.`
                : ' Stripe rejected the key — it may be revoked or from a different account. Roll a new secret key in Stripe Dashboard and paste it fresh into Vercel.';
            message = `The Stripe secret key is invalid. In Stripe Dashboard → Developers → API keys, click Reveal on the Secret key, copy the full sk_live_... value into STRIPE_SECRET_KEY in Vercel (Production), then redeploy.${invalidHint} ${keyHint}`;
        } else if (err.type === 'StripeConnectionError') {
            const detail = err.code || err.cause?.code || 'connection error';
            console.error('Stripe connection detail:', detail, err.cause?.message || '');
            message = `Could not reach Stripe (${detail}). Please try again in a moment.`;
        }
        res.status(500).json({ error: message });
    }
});

/**
 * Turns a paid checkout into an order on the shopper's account (or a guest record).
 * Called from the thank-you page and from Stripe's webhook, so it is safe to run twice.
 */
async function recordPaidOrder(session) {
    const customersData = await readJSON(CUSTOMERS_PATH, { customers: [] });
    const done = customersData.customers.flatMap(c => c.orders || []).find(o => o.stripeSessionId === session.id);
    if (done) return done;
    const pendingData = await readJSON(PENDING_ORDERS_PATH, { pendingOrders: {} });
    const pending = pendingData.pendingOrders[session.id];
    if (!pending) return null;

    // Newer Stripe accounts report the address under collected_information.
    const shipTo = session.shipping_details || (session.collected_information || {}).shipping_details || {};
    const buyer = session.customer_details || {};
    const email = (pending.email || buyer.email || '').trim().toLowerCase();
    const a = shipTo.address, address = a ? {
        street: [a.line1, a.line2].filter(Boolean).join(', '), city: a.city || '', state: a.state || '', zip: a.postal_code || ''
    } : null;
    const order = {
        orderId: orderNumber(session.id), stripeSessionId: session.id,
        date: new Date().toISOString(), total: pending.total, status: 'Processing',
        items: pending.items.map(i => ({ id: i.id || null, name: i.name, qty: i.qty, price: i.price, image: i.image || '', scent: i.scent || '' }))
    };
    let customer = customersData.customers.find(c => c.id === pending.customerId) || (email && customersData.customers.find(c => c.email === email));
    if (!customer) {
        customer = {
            id: 'guest_' + Math.random().toString(36).slice(2, 11), name: shipTo.name || buyer.name || 'Guest Customer', email, phone: buyer.phone || '',
            address: { street: '', city: '', state: '', zip: '' }, orders: [], createdAt: new Date().toISOString(), isGuest: true
        };
        customersData.customers.push(customer);
    }
    customer.orders = [order, ...(customer.orders || [])];
    if (address) customer.address = address;
    if (!(await writeJSON(CUSTOMERS_PATH, customersData))) throw new Error('The order could not be saved.');
    delete pendingData.pendingOrders[session.id];
    await writeJSON(PENDING_ORDERS_PATH, pendingData);
    return order;
}

// ORDERS (admin). Paid orders are read from Stripe each time; the marks are ours.
app.get('/api/admin/orders', checkAuth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const [saved, config, key] = await Promise.all([readJSON(ORDERS_PATH, { orders: {} }), getMergedConfig(), getStripeSecretKey()]);
    const marks = saved.orders || {}, products = config.products || [];
    if (PREVIEW) {
        // Made-up orders only. One real page is read and thrown away, just to say whether the live store's Orders page will work.
        const live = await listPaidCheckouts(key, '', 3).then(p => { p.mine.forEach(s => fromCheckout(s, { products })); return true; }, err => { console.error('Orders check:', err.type || '', err.code || '', err.message); return false; });
        return res.json({ sample: true, live, more: false, after: '', orders: sampleOrders().map(o => ({ ...o, ...marks[o.id] })) });
    }
    if (!key) return res.status(503).json({ error: 'Stripe is not connected, so there are no orders to show yet.' });
    let after = /^cs_\w+$/.test(req.query.after || '') ? req.query.after : '', more = true;
    const found = [];
    try {
        for (let i = 0; i < 4 && more && found.length < 10; i++) {
            const page = await listPaidCheckouts(key, after);
            found.push(...page.mine); more = page.more; after = page.last;
        }
    } catch (err) {
        console.error('Orders could not be read from Stripe:', err.type || '', err.code || '', err.message);
        return res.status(502).json({ error: 'Stripe did not answer, so your orders can’t be shown right now. Nothing is lost. Try again in a minute.' });
    }
    const recorded = Object.fromEntries((await readJSON(CUSTOMERS_PATH, { customers: [] })).customers.flatMap(c => c.orders || []).filter(o => o.stripeSessionId).map(o => [o.stripeSessionId, o]));
    res.json({ more, after, orders: found.map(s => fromCheckout(s, { products, recorded: recorded[s.id], mark: marks[s.id] })).sort((a, b) => b.paidAt.localeCompare(a.paidAt)) });
});

app.post('/api/admin/orders', checkAuth, async (req, res) => {
    const { shipped } = req.body || {}, ids = [].concat((req.body || {}).ids || []).slice(0, 200);
    const known = PREVIEW ? sampleOrders().map(o => o.id) : null;
    if (!ids.length || ids.some(id => typeof id !== 'string' || (known ? !known.includes(id) : !/^cs_\w{4,200}$/.test(id)))) return res.status(400).json({ error: 'That order could not be found.' });
    const text = (v, max) => (typeof v === 'string' ? v.replace(/[<>\s]+/g, ' ').trim().slice(0, max) : '');
    const data = await readJSON(ORDERS_PATH, { orders: {} }), marks = data.orders || {}, now = new Date().toISOString();
    for (const id of ids) {
        const before = marks[id] || {};
        marks[id] = shipped ? { shippedAt: before.shippedAt || now, carrier: text(req.body.carrier, 40), tracking: text(req.body.tracking, 80) } : { shippedAt: '', carrier: '', tracking: '' };
    }
    if (!(await writeJSON(ORDERS_PATH, { ...data, orders: marks }))) return res.status(500).json({ error: 'That did not save because storage did not respond. Please try again.' });
    if (!PREVIEW) await showOnAccounts(ids, marks).catch(err => console.error('Shipping status did not reach the account page:', err));
    res.json({ success: true, marks: Object.fromEntries(ids.map(id => [id, marks[id]])) });
});

/** The customer sees the same status and tracking number on their account page. */
async function showOnAccounts(ids, marks) {
    const find = (data, id) => data.customers.flatMap(c => c.orders || []).find(o => o.stripeSessionId === id);
    let data = await readJSON(CUSTOMERS_PATH, { customers: [] });
    if (ids.length === 1 && !find(data, ids[0])) { // the shopper left before the thank-you page, so it was never added to the account
        const session = await retrieveCheckoutSession(await getStripeSecretKey(), ids[0]);
        if (session && session.payment_status === 'paid' && await recordPaidOrder(session)) data = await readJSON(CUSTOMERS_PATH, { customers: [] });
    }
    const orders = ids.map(id => [find(data, id), marks[id]]).filter(([o]) => o);
    if (!orders.length) return;
    orders.forEach(([o, m]) => Object.assign(o, { status: m.shippedAt ? 'Shipped' : 'Processing', carrier: m.carrier, tracking: m.tracking }));
    await writeJSON(CUSTOMERS_PATH, data);
}

// STRIPE CHECKOUT VERIFICATION ENDPOINT (Public success callback)
app.post('/api/stripe-checkout-success', async (req, res) => {
    if (PREVIEW) return res.status(503).json({ error: PREVIEW_NO_PAYMENTS });
    const { session_id } = req.body;
    if (typeof session_id !== 'string' || !/^cs_\w+$/.test(session_id)) return res.status(400).json({ error: 'Session ID is required' });
    try {
        const stripeSecretKey = await getStripeSecretKey();
        if (!stripeSecretKey) return res.status(400).json({ error: 'Stripe is not configured' });
        const session = await retrieveCheckoutSession(stripeSecretKey, session_id);
        if (!session) return res.status(404).json({ error: 'Stripe checkout session not found' });
        if (session.payment_status !== 'paid') return res.status(400).json({ error: 'Payment is not completed' });
        const order = await recordPaidOrder(session);
        if (!order) return res.status(404).json({ error: 'Pending order details not found or already processed' });
        res.json({ success: true, order, shipping: session.shipping_details || (session.collected_information || {}).shipping_details || null });
    } catch (err) {
        console.error('Stripe Success Verification Error:', err);
        res.status(500).json({ error: 'Your payment went through, but we could not load the details here.' });
    }
});

// STRIPE WEBHOOK. The event only tells us which checkout to look at; whether it was
// paid is always read back from Stripe, so a made-up event cannot create an order.
app.post('/api/stripe-webhook', async (req, res) => {
    if (PREVIEW) return res.status(503).json({ error: PREVIEW_NO_PAYMENTS });
    const event = req.body || {}, id = event.data && event.data.object && event.data.object.id;
    if (event.type !== 'checkout.session.completed' || !/^cs_\w+$/.test(id || '')) return res.json({ received: true });
    const stripeSecretKey = await getStripeSecretKey();
    if (!stripeSecretKey) return res.status(400).send('Stripe is not configured');
    try {
        const session = await retrieveCheckoutSession(stripeSecretKey, id);
        if (session && session.payment_status === 'paid') await recordPaidOrder(session);
        res.json({ received: true });
    } catch (err) {
        console.error('Error recording order from webhook:', err);
        res.status(500).send('Webhook processing failed');
    }
});

// Unknown API routes and errors answer in JSON, so the admin can show a real message
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
    console.error('[API error]', req.method, req.url, err);
    if (res.headersSent) return next(err);
    const tooBig = err.type === 'entity.too.large';
    res.status(tooBig ? 413 : err.status || 500).json({ error: tooBig ? 'That file is too large.' : err.status === 503 ? err.message : 'Something went wrong. Please try again.' });
});

// Fallback for everything else (SPA redirect to index.html)
app.use((req, res) => {
    res.sendFile(path.join(process.cwd(), 'index.html'));
});

if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Herban Alchemy backend server listening on port ${PORT}`);
    });
}

module.exports = app;
