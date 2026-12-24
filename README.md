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
| Product pictures | `assets/pack/` holds 3D pictures of the packaging. They stand in until a real photo is added in the admin. |

## Previews are walled off

A Vercel preview (any branch except `main`) reads the live settings, but saves to its own folders,
starts with an empty inbox, and cannot take payments. See `PREVIEW` in `api/index.js`.
