import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { isDemo } from './lib/demo'
import { setLanguage } from './lib/language'
import './styles/app.css'
import './styles/invoult.css'

document.body.classList.toggle('dark', localStorage.getItem('invoult-dark') === 'true')
if (localStorage.getItem('invoult-language') === 'id') setLanguage('id')

// The landing page is for everyone, also when signed in, and comes without the code of the app.
const Root = isDemo
  ? (await import('./features/demo/DemoApp')).DemoApp
  : ['/', '/landing'].includes(location.pathname)
    ? (await import('./features/landing/Landing')).Landing
    : (await import('./app/App')).App

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)
