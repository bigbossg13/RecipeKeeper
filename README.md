# RecipeKeeper

A place to keep recipes from the web and from the family, sorted into breakfast, lunch, dinner, dessert and snacks. Made to be easy to read and use at any age.

**Live site:** https://bigbossg13.github.io/RecipeKeeper/

Recipes are stored in the browser they were added in. Use **Keep your recipes safe** on the home page to save a backup file, or to bring recipes to another device.

## The link reader

"From a website" uses a small helper, [`supabase/functions/fetch-recipe/index.ts`](supabase/functions/fetch-recipe/index.ts), running as a Supabase Edge Function. Its address is in [`src/config.js`](src/config.js).

It shares a Supabase project with another app. If that project is paused or deleted, the helper stops, and the site falls back to free services that allow only a few lookups a day. Free projects can pause when they aren't used; open the [Supabase dashboard](https://supabase.com/dashboard) and restore the project to wake it.

Some websites, including AllRecipes, refuse to be read automatically. For those, copy the ingredients and steps and paste them in.

To update the helper, or move it to another project:

1. In the project, go to **Edge Functions**. Open `fetch-recipe`, or choose **Deploy a new function > Via Editor** and name it exactly `fetch-recipe`.
2. Replace the code with all of `supabase/functions/fetch-recipe/index.ts` and deploy it.
3. In the function's settings, make sure "Verify JWT with legacy secret" (it may be called "Enforce JWT verification") is **off**.
4. Check it: opening the function's address in a browser should show `{"error":"Use POST."}`.
5. If the address changed, update `FETCH_RECIPE_URL` in `src/config.js`.

## Working on it

```bash
npm install
npm run dev     # run it locally
npm test        # run the tests (needs Node 22.18 or newer)
npm run lint
```

Every push to `main` publishes the site to GitHub Pages.
