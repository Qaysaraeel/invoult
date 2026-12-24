import { Dialog } from '../../components/Overlay'
import { useUi } from '../../components/ui-context'
import { t } from '../../lib/language'
import { Payment } from './Payment'
import { PLAN_NAMES, type Plan } from './plan'

/** Opens the simulated payment for a plan or a top-up. */
export function useBuy() {
  const { openDialog, closeOverlay } = useUi()
  return (item: Plan) => openDialog(
    <Dialog title={item.id === 'topup' ? t('Top up') : t('Choose {name}', { name: t(PLAN_NAMES[item.id]) })}>
      <Payment item={item} back={closeOverlay} backLabel={t('Cancel')} done={closeOverlay} doneLabel={t('Done')} />
    </Dialog>)
}
