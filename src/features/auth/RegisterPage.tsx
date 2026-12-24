import { useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { t } from '../../lib/language'
import { supabase } from '../../lib/supabase'
import { authMessage } from './auth-errors'
import { PasswordField } from './PasswordField'

export function RegisterPage() {
  const { search, state } = useLocation()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [sentTo, setSentTo] = useState('')

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email')).trim()
    setPending(true)
    setError('')
    const { data, error } = await supabase.auth.signUp({
      email, password: String(form.get('password')),
      options: { data: { display_name: String(form.get('name')).trim() }, emailRedirectTo: `${location.origin}/login${search || '?plan='}` },
    })
    setPending(false)
    if (error) setError(authMessage(error))
    // Without a session the email has to be confirmed first. An address that already has an account gets the same answer, so nobody can look accounts up.
    else if (!data.session) setSentTo(email)
  }

  if (sentTo) return (
    <div className="auth-form" role="status">
      <h1>{t('Check your email')}</h1>
      <p>{t('We sent a link to {email}. Open it to activate your account.', { email: sentTo })}</p>
      <p className="auth-other">{t('Wrong address?')} <button type="button" onClick={() => setSentTo('')}>{t('Fill in again')}</button></p>
    </div>
  )
  return (
    <form className="auth-form" onSubmit={submit}>
      <h1>{t('Create an account')}</h1>
      <p>{t('Free. Start with one competition project.')}</p>
      <label className="field">{t('Name')}<input name="name" autoComplete="name" maxLength={60} pattern=".*\S.*" required autoFocus /></label>
      <label className="field">{t('Email')}<input name="email" type="email" autoComplete="email" required /></label>
      <PasswordField isNew />
      <p className="gate-error" role="alert">{error}</p>
      <button type="submit" className="auth-submit" disabled={pending}>{pending ? t('Creating account…') : t('Sign up')}</button>
      <p className="auth-other">{t('Already have an account?')} <Link to={`/login${search}`} state={state}>{t('Sign in')}</Link></p>
    </form>
  )
}
