// The link reader: a small helper on Supabase (see README, "The link reader").
// This address is public by design and holds no key. If the helper can't be reached, or this
// is empty, the site uses free services instead, which only allow a few lookups a day.
export const FETCH_RECIPE_URL = 'https://lwubsoddlmslmcxuobii.supabase.co/functions/v1/fetch-recipe'
