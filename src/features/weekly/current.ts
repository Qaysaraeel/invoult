import { todayWib } from '../../../supabase/functions/_shared/reminder-text'
import type { WeeklySummary } from '../../data/types'
import { addDays, localDate } from '../../lib/format'

/** The summary of this week. Weeks start on Monday, in Indonesian time as on the server. */
export function summaryOfWeek(summaries: WeeklySummary[]) {
  const day = todayWib()
  const monday = addDays(day, -((localDate(day).getDay() + 6) % 7))
  return summaries.find((s) => s.week === monday)
}
