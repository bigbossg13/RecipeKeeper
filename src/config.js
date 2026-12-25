const SUPABASE_FUNCTIONS = 'https://lwubsoddlmslmcxuobii.supabase.co/functions/v1'

// These addresses are public by design and hold no keys.

// The link reader (see README). If it can't be reached, or this is empty, the site uses
// free services instead, which only allow a few lookups a day.
export const FETCH_RECIPE_URL = `${SUPABASE_FUNCTIONS}/fetch-recipe`

// Online saving (see README). While this is empty, the site doesn't mention it.
// Once it's set up: `${SUPABASE_FUNCTIONS}/family-recipes`
export const FAMILY_RECIPES_URL = ''
