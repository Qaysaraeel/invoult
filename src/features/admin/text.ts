import type { Plan, PlanId } from '../plan/plan'

// Internal, so Indonesian only, like the landing page. The route sets the language for the shared dialogs.
export const NAMES: Record<Plan['id'], string> = { free: 'Gratis', student: 'Pelajar', ambis: 'Ambis', topup: 'Isi ulang' }
export const PLANS: PlanId[] = ['free', 'student', 'ambis']
export const number = (n: number) => n.toLocaleString('id-ID')
export const history = (days: number | null) => (days ? `${number(days)} hari` : 'Semua')
export const timeOf = (time: string) => new Date(time).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
