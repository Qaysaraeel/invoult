import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { t } from '../../lib/language'
import { supabase } from '../../lib/supabase'
import { authMessage } from './auth-errors'
import { PasswordField } from './PasswordField'

export function LoginPage() {
  const { search, state } = useLocation()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setPending(true)
    setError('')
    // AuthLayout reacts to the new session.
    const { error } = await supabase.auth.signInWithPassword({ email: String(form.get('email')).trim(), password: String(form.get('password')) })
    setPending(false)
    if (error) setError(authMessage(error))
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      <h1>{t('Sign in to invoult.')}</h1>
      <p>{t('Continue your competition projects.')}</p>
      <label className="field">{t('Email')}<input name="email" type="email" autoComplete="username" required autoFocus /></label>
      <PasswordField />
      <p className="gate-error" role="alert">{error}</p>
      <button type="submit" className="auth-submit" disabled={pending}>{pending ? t('Signing in…') : t('Sign in')}</button>
      <p className="auth-other">{t('No account yet?')} <Link to={`/register${search}`} state={state}>{t('Create an account')}</Link></p>
    </form>
  )
}
