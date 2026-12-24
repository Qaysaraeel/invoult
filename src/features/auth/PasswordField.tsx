import { useState } from 'react'
import { t } from '../../lib/language'

export function PasswordField({ isNew = false }: { isNew?: boolean }) {
  const [shown, setShown] = useState(false)
  return (
    <div className="auth-password">
      <label className="field">{t('Password')}
        <input name="password" type={shown ? 'text' : 'password'} autoComplete={isNew ? 'new-password' : 'current-password'} minLength={isNew ? 8 : undefined} aria-describedby={isNew ? 'password-rule' : undefined} required />
      </label>
      <button type="button" onClick={() => setShown(!shown)}>{shown ? t('Hide') : t('Show')}</button>
      {isNew && <small id="password-rule">{t('At least 8 characters.')}</small>}
    </div>
  )
}
