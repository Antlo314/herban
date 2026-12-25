// Copies the header and footer from index.html into every other page.
// Edit them in index.html, then run: npm run shared
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const part = (html, name) => { const m = new RegExp(`<!-- ${name}[^]*?<!-- /${name} -->`).exec(html); if (!m) throw new Error(`No ${name} block`); return m[0]; };
const home = read('index.html');
for (const f of ['shop', 'about', 'ingredients', 'journal', 'contact', 'shipping-returns', 'account', 'success', '404', 'reviews'].map(x => x + '.html')) {
    let html = read(f);
    const top = part(home, 'top').replace(`<a href="${f}">`, `<a href="${f}" aria-current="page">`);
    html = html.replace(part(html, 'top'), () => top).replace(part(html, 'foot'), () => part(home, 'foot'));
    fs.writeFileSync(path.join(root, f), html);
    console.log('updated', f);
}
