# RecipeKeeper

A place to keep recipes from the web and from the family, sorted into breakfast, lunch, dinner, dessert and snacks. Made to be easy to read and use at any age.

**Live site:** https://bigbossg13.github.io/RecipeKeeper/

Recipes are stored in the browser they were added in. Use **Keep your recipes safe** on the home page to save a backup file, or to bring recipes to another device.

## Turn on the link reader

"From a website" works best with a small helper on Supabase. Without it, the site uses free services that allow only a few lookups a day.

1. In the [Supabase dashboard](https://supabase.com/dashboard), create a project called `RecipeKeeper` on the free plan. It needs no tables: recipes stay in the browser.
2. Go to **Edge Functions > Deploy a new function > Via Editor**.
3. Name it exactly `fetch-recipe`, replace the sample code with all of [`supabase/functions/fetch-recipe/index.ts`](supabase/functions/fetch-recipe/index.ts), and click **Deploy function**.
4. In the function's settings, turn **off** "Verify JWT with legacy secret" (it may be called "Enforce JWT verification") and save.
5. Check it: opening `https://YOUR-PROJECT.supabase.co/functions/v1/fetch-recipe` in a browser should show `{"error":"Use POST."}`.
6. Put that address in [`src/config.js`](src/config.js) as `FETCH_RECIPE_URL`.

Some websites, including AllRecipes, refuse to be read automatically. For those, copy the ingredients and steps and paste them in. Free Supabase projects pause after about a week without use; open the dashboard and click **Restore** to wake one. The site keeps working in the meantime, using the free services.

## Working on it

```bash
npm install
npm run dev     # run it locally
npm test        # run the tests (needs Node 22.18 or newer)
npm run lint
```

Every push to `main` publishes the site to GitHub Pages.
