import { useUi } from '../../components/ui-context'
import { supabase } from '../../lib/supabase'
import { useSession } from './use-session'
import { t } from '../../lib/language'

export function SettingsAccount() {
  const { toast } = useUi()
  const session = useSession()
  const signOut = async () => {
    // "local" keeps the user's other devices signed in. ProtectedApp reacts to the ended session.
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) toast(t('Could not sign out. Check your connection and try again.'))
  }
  return (
    <section className="settings-group">
      <h2>{t('Account')}</h2>
      <div className="surface">
        <div className="setting-row">
          <div><h3>{t('Signed in')}</h3><p>{session?.user.email}</p></div>
          <button type="button" className="btn" onClick={() => void signOut()}>{t('Sign out')}</button>
        </div>
      </div>
    </section>
  )
}
