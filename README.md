# Herban Alchemy

The online store for Herban Alchemy (say it like "urban"): whipped body butter and body oil from Atlanta.
Live at https://www.herbanalchemyskincare.com. Pushing to `main` publishes it through Vercel.

## Run it on your computer

```
npm install
ADMIN_USERNAME=you ADMIN_PASSWORD=something npm start
```

Then open http://localhost:3000. The admin is at `/admin.html`.

## Where things are

| What | Where |
| --- | --- |
| Pages | `index.html`, `shop.html`, `about.html` and so on. No build step. |
| Header and footer | Edit them in `index.html`, then run `npm run shared` to copy them to every page. |
| Look | `assets/site.css` (everything shared), `assets/home.css`, `assets/pages.css` |
| Bag, menu, product sheet, forms, chat | `assets/site.js` |
| Landing page | `assets/home.js`, plus `assets/glaze.js` for the butter that turns to gold |
| Store admin | `admin.html`, `assets/admin.js`. Older tools: `admin-advanced.html` |
| Products, prices, words, photos | Saved from the admin to Vercel Blob. `data/config.json` is only the starting point for a brand new store. |
| Server | `api/index.js`, with the save rules in `lib/site-config.js` |
| Drawings | `assets/art.svg`, written by `tools/art.py`. See below. |
| Product pictures | `assets/pack/` holds 3D pictures of the packaging. They stand in until a real photo is added in the admin. |

## Drawings, not sentences

Pages say things with pictures first. There are two ways a drawing is used:

- **Cut pictures.** A black drawing split through the middle with the word in the gap, the way the H and A are cut on her jar. In a script: `HERBAN.cut('drop', 'Dry skin')`. Give it two names and you get the top of one on the bottom of the other: `HERBAN.cut('sun', 'A morning that sticks', 'cup')`.
- **Behind a product.** Every scent stands in front of a drawing of what it smells like. `LOOKS` in `assets/herban-core.js` matches words in the scent's name to a color, a drawing and its inks. A scent with no match gets the spark. Once Kiara adds her own photo, the photo fills the frame instead.

On the ingredients page a drawing opens when you tap it, and the details are inside. New words should be short: one line, and only what a picture can't say. The returns page is the exception. Every condition on it matters, so don't trim it without her say.

## Previews are walled off

A Vercel preview (any branch except `main`) reads the live settings, but saves to its own folders,
starts with an empty inbox, and cannot take payments. See `PREVIEW` in `api/index.js`.

## Orders

The admin's Orders page reads paid checkouts straight from Stripe, so an order shows up even if the shopper
closed the tab early. What the owner marks (shipped, carrier, tracking) is kept in `orders.json` in storage and
copied to the customer's account page. Refunds are done in Stripe. The rules are in `lib/orders.js`.

## The test admin

On a preview copy, `/admin.html?test` opens the admin without a password. It holds made-up orders and messages
and its own settings, cannot change the login or use the AI tools, and "Start over" puts it back to how the live
store is now. The server only knows this door when it runs as a preview, so it does not exist on the live store.

## Going back to the previous site

The site from before the redesign is commit `1993c3a`. To put it back, publish that commit again
(or use the hosting dashboard's rollback). The redesign as it was before the drawings is `8dd870f`. Nothing needs repairing:

- The redesign saves its settings to its own folder (`herban-v2`). The previous site's settings are
  only read, so its prices, words and pictures come back exactly as they were on launch day.
- Logins, customers, orders, signups and messages are shared, so nothing from after launch is lost.
- Prices or photos changed in the new admin after launch do not appear on the previous site.

When the redesign is here to stay, set `STRONG_PASSWORDS` to `true` in `api/index.js`. The previous
site cannot read that format, which is why it is off for now.
