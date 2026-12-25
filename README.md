# RecipeKeeper

A place to keep recipes from the web and from the family, sorted into breakfast, lunch, dinner, dessert and snacks. Made to be easy to read and use at any age.

**Live site:** https://bigbossg13.github.io/RecipeKeeper/

- Add recipes from a link, by typing, or by taking a photo of the card
- A cooking view with one large step at a time, which keeps the screen on
- Half, double or triple the amounts
- Favorites, a shopping list, large-print pages, and sending a recipe to someone

Recipes and photos are stored in the browser they were added in. Use **Keep your recipes safe** on the home page to save a backup file or bring recipes to another device. With online saving turned on, they are also saved online and shared across the family's devices. The shopping list stays on each device.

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

## Online saving

Keeps a family's recipes and photos in a Supabase database. There are no accounts: a private family link connects each device. It works offline, and catches up later. If two people change the same recipe, the newest version is kept.

It can share a Supabase project with another app. Everything is in its own `recipekeeper` schema, which only the function can reach, and photos stop at 200 MB so they can't fill the database.

1. In the project's **SQL Editor**, run all of [`supabase/family-recipes.sql`](supabase/family-recipes.sql). The result is your family link. **Treat it like a password** and keep it somewhere safe: it can't be shown again.
2. In **Edge Functions**, choose **Deploy a new function > Via Editor**, name it exactly `family-recipes`, paste in all of [`supabase/functions/family-recipes/index.ts`](supabase/functions/family-recipes/index.ts), and deploy it.
3. In the function's settings, turn **off** "Verify JWT with legacy secret" (it may be called "Enforce JWT verification").
4. Set `FAMILY_RECIPES_URL` in [`src/config.js`](src/config.js) and publish the site.
5. Open the family link on each device and choose **Yes, connect this device**.

A deleted recipe is kept in the `recipekeeper.recipes` table with `deleted` set to true, in case it was a mistake.

## Working on it

```bash
npm install
npm run dev     # run it locally
npm test        # run the tests (needs Node 22.18 or newer)
npm run lint
```

Every push to `main` publishes the site to GitHub Pages.

The `family-recipes` tests need a real database, so `npm test` skips them unless `FAMILY_URL` and `FAMILY_CODES` are set. See [`tests/family-recipes.test.mjs`](tests/family-recipes.test.mjs).
