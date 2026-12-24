/** `/demo` runs the app on example data in memory: no Supabase, and nothing is written to this browser. */
export const isDemo = typeof location !== 'undefined' && /^\/demo(\/|$)/.test(location.pathname)
