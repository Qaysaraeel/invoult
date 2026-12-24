import type { AuthError } from '@supabase/supabase-js'
import { t } from '../../lib/language'

/** What the visitor reads when signing in or registering fails. */
export function authMessage(error: AuthError) {
  if (error.name === 'AuthRetryableFetchError') return t('Could not reach the server. Check your connection and try again.')
  switch (error.code) {
    case 'invalid_credentials': return t('Email or password is incorrect.')
    case 'email_not_confirmed': return t('This email is not confirmed yet. Open the link we sent.')
    case 'signup_disabled': return t('Registration is not open yet.')
    case 'user_already_exists': case 'email_exists': return t('This email already has an account. Sign in instead.')
    case 'weak_password': return t('This password is too easy to guess. Choose another one.')
    case 'email_address_invalid': case 'email_address_not_authorized': return t('This email address cannot be used.')
    case 'over_email_send_rate_limit': case 'over_request_rate_limit': return t('Too many attempts. Try again later.')
    default: return error.message
  }
}
