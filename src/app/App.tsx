import { useState } from 'react'
import { createBrowserRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { StatusScreen } from '../components/StatusScreen'
import { isConfigured } from '../lib/supabase'
import { createRoutes } from './router'

export function App() {
  const [router] = useState(() => (isConfigured ? createBrowserRouter(createRoutes()) : null))
  return router
    ? <RouterProvider router={router} />
    : <StatusScreen title="Supabase is not configured" desc="Copy .env.example to .env.local, fill in the project URL and publishable key, then restart the dev server." />
}
