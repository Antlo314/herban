# Herban Alchemy

The online store for Herban Alchemy (say it like "urban"): Body Glaze (whipped body butter) and Body Gloss (body oil) from Atlanta.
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
| Landing page | `assets/home.js`, plus `assets/glaze.js` for the butter that turns to gold (`assets/3d/sea-*` are its pictures) |
| Shop categories | The names are `KIND` in `assets/herban-core.js`. The owner renames them in the admin (Categories and sections), saved as `config.names`, and the tabs, headings, menu, footer and homepage follow. Their order and the empty ones are `KINDS` and `SOON` in `assets/shop.js`. The oils (`carrier`) are a shelf inside `raw` with a name of its own, "Customize your own". A category with nothing in it says it is on the way and collects emails. |
| Ingredients | Kiara edits them in the admin. `assets/ingredients.js` is the list it starts with. |
| Reviews and ratings | In every product (`H.openProduct` in `assets/site.js`) and on `reviews.html`. Rules in `lib/reviews.js` |
| Store admin | `admin.html`, `assets/admin.js`. Older tools: `admin-advanced.html` |
| Products, prices, words, photos | Saved from the admin to Vercel Blob. `data/config.json` is only the starting point for a brand new store. |
| Server | `api/index.js`, with the save rules in `lib/site-config.js` |
| Drawings | `assets/art.svg`, written by `tools/art.py`. See below. |
| Product pictures | `assets/3d/` holds 3D pictures of the packaging. They stand in until a real photo is added in the admin. In `jar-tint` and `oil-tint` the label is see-through, so it takes any color. |
| Kiara's photos | `assets/photos/`, from her emails on Dec 25, 2026. `-s` and `-m` are smaller copies. The code treats these as her own photos, not placeholders. |

## Drawings, not sentences

Pages say things with pictures first. There are two ways a drawing is used:

- **Cut pictures.** A black drawing split through the middle with the word in the gap, the way the H and A are cut on her jar. In a script: `HERBAN.cut('drop', 'Dry skin')`. Give it two names and you get the top of one on the bottom of the other: `HERBAN.cut('sun', 'A morning that sticks', 'cup')`.
- **With a scent.** `LOOKS` in `assets/herban-core.js` matches words in the scent's name to a color, a drawing and its inks. A scent with no match gets the spark. On the homepage and in the bag the drawing is behind the product. In the shop it is a small black mark, because the shop is white on purpose.

On the ingredients page a drawing opens when you tap it, and the details are inside. New words should be short: one line, and only what a picture can't say. The returns page is the exception. Every condition on it matters, so don't trim it without her say.

## The shop is white, and every scent is its own item

Kiara asked for this on Dec 25, 2026: white pages, and the items bring the color. Items stand on black shelves
(`assets/shop.js`, `.wall` in `assets/pages.css`).

- **One photo, one scent.** `photoFor` in `assets/herban-core.js` is the only place that decides which photo an item gets,
  and the server uses it too. A scent only ever shows its own photo. Photos of a whole line (`images`) show next to the line's
  name and inside the pop-up, never on a scent.
- **Label colors.** Until a scent has a photo, its color (`scentColors`, set in the admin) sits behind the see-through label.
  The outlines of the labels are `LABEL` in `assets/herban-core.js` and, for the turning bottle, `TURN` in `assets/home.js`.

## Coming soon

A product marked "Coming soon" shows on the site with an email box instead of a price. It is saved as `soon: true` and
`hidden: true` with a price of 0, so nothing that sells products, in this version or an older one, can ever sell it.
Emails land in the admin inbox with what the person is waiting for. In storage these products sit in their own list (`later`),
apart from the ones with prices.

## Atlanta Collection and everything else

Each product lists which of its scents are Atlanta ones (`atlanta`). Those become records on the homepage. Every other
scent goes under "More scents" by itself, so a new fragrance needs no code.

## Reviews

Every product can be rated, with stars alone or with words, and nothing shows until the owner taps "Show it". Emails never
leave the admin. Don't add made-up reviews, and don't put a model's photo next to one. Honest low ratings should be shown too:
the FTC's review rule covers hiding them.

Star averages are worked out by the server from approved reviews (`ratings` in `/api/config`) and are never saved in the
settings. A review belongs to one item: the product's id plus the scent. If a scent is renamed in the admin, the old name is kept
in `scentWas`, so its stars move with it. On a preview copy there are four samples, each marked as one. The live store never has them.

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
(or use the hosting dashboard's rollback). The redesign as it was before the drawings is `657beda`. Nothing needs repairing:

- The redesign saves its settings to its own folder (`herban-v2`). The previous site's settings are
  only read, so its prices, words and pictures come back exactly as they were on launch day.
- Logins, customers, orders, signups and messages are shared, so nothing from after launch is lost.
- Prices or photos changed in the new admin after launch do not appear on the previous site.

Going back to `657beda` (the redesign before Kiara's photos) also works. It reads and saves the same settings, simply doesn't
show coming-soon products or ratings, and nothing is lost if you come forward again.

When the redesign is here to stay, set `STRONG_PASSWORDS` to `true` in `api/index.js`. The previous
site cannot read that format, which is why it is off for now.
