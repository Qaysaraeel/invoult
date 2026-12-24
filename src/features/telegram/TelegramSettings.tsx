import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import type { TelegramReply, TelegramRequest } from '../../../supabase/functions/_shared/telegram'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useUi } from '../../components/ui-context'
import { errorMessage } from '../../data/repository'
import { t } from '../../lib/language'
import { supabase } from '../../lib/supabase'
import { usePlan } from '../plan/plan'
import { Group, Row, Toggle } from '../settings/parts'

const LINK = ['telegram']
type Link = { owner_id: string; chat_id: number | null; reminders: boolean }

async function call(action: TelegramRequest['action']): Promise<TelegramReply> {
  const { data, error } = await supabase.functions.invoke<TelegramReply>('telegram', { body: { action } })
  return error || !data ? { problem: 'failed' } : data
}
const explain = (reply: TelegramReply) => !('problem' in reply) ? '' : reply.problem === 'off' ? t('Telegram is not set up yet.')
  : reply.problem === 'plan' ? t('Your plan does not include Telegram.') : reply.problem === 'blocked' ? t('The bot is blocked in Telegram. Open it and press Start.')
    : reply.problem === 'unlinked' ? t('Telegram is not connected.') : t('Could not reach Telegram. Try again.')

export function TelegramSettings() {
  const client = useQueryClient()
  const { toast, openDialog } = useUi()
  const [url, setUrl] = useState('')
  const [pending, setPending] = useState(false)
  const navigate = useNavigate()
  const excluded = usePlan()?.telegram === false
  const { data: link, isError } = useQuery({
    // While the bot is open in another window, look whether Start was pressed.
    queryKey: LINK, staleTime: 0, refetchInterval: url ? 3000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.from('telegram_links').select('owner_id, chat_id, reminders')
      if (error) throw error
      return (data as Link[])[0] ?? null
    },
  })
  const linked = !!link?.chat_id
  if (linked && url) setUrl('')
  useEffect(() => {
    if (!url) return
    const timer = setTimeout(() => setUrl(''), 600_000)
    return () => clearTimeout(timer)
  }, [url])

  const run = async (action: TelegramRequest['action']) => {
    setPending(true)
    const reply = await call(action)
    setPending(false)
    if ('url' in reply) setUrl(reply.url)
    else toast(explain(reply) || t('Sample sent. Check Telegram.'))
  }
  const change = async (reminders: boolean) => {
    client.setQueryData<Link>(LINK, (now) => now && { ...now, reminders })
    const { error } = await supabase.from('telegram_links').update({ reminders }).eq('owner_id', link!.owner_id)
    if (error) toast(errorMessage(error))
    await client.invalidateQueries({ queryKey: LINK })
  }
  const disconnect = async () => {
    const { error } = await supabase.from('telegram_links').delete().eq('owner_id', link!.owner_id)
    await client.invalidateQueries({ queryKey: LINK })
    return { error: error ? errorMessage(error) : '' }
  }

  return (
    <Group title="Telegram">
      {excluded && (
        <Row title={t('Deadline reminders')} desc={t('Available from the Student plan: daily deadlines, and recording a competition by sending its poster to the bot.')}>
          <button type="button" className="btn" onClick={() => navigate('/plan')}>{t('See plans')}</button>
        </Row>
      )}
      {linked ? <>
        {!excluded && <><Row title={t('Daily reminder')} desc={t('Every day at 08:00 WIB: what is due in 7 days, tomorrow and today. No message when nothing is due. The weekly summary is sent here too.')}>
          <Toggle label={t('Daily reminder')} on={link.reminders} onChange={(on) => void change(on)} />
        </Row>
        <Row title={t('Sample reminder')} desc={t('Sends the deadlines of the next 7 days now.')}>
          <button type="button" className="btn" disabled={pending} onClick={() => void run('sample')}>{t('Send sample')}</button>
        </Row></>}
        <Row title={t('Connected')} desc={t('Send a poster or announcement to the bot to record it. Names and dates of your competitions and tasks are sent through Telegram.')}>
          <button type="button" className="btn" onClick={() => openDialog(
            <ConfirmDialog title={t('Disconnect Telegram?')} desc={t('Reminders stop. Messages already sent stay in Telegram.')}
              confirmLabel={t('Disconnect')} run={disconnect} done={t('Telegram disconnected.')} />)}>{t('Disconnect')}</button>
        </Row>
      </> : !excluded && (
        <Row title={t('Deadline reminders')} desc={isError ? t('Telegram is not available right now.')
          : url ? t('Open the bot and press Start. The link works once, for 10 minutes.')
            : t('Get your deadlines in Telegram every day, and record a competition by sending its poster to the bot. Names and dates of your competitions and tasks are sent through Telegram.')}>
          {url ? <a className="btn primary ws-anchor-btn" href={url} target="_blank" rel="noreferrer">{t('Open Telegram')}</a>
            : <button type="button" className="btn" disabled={pending || isError || link === undefined} onClick={() => void run('link')}>{t('Connect Telegram')}</button>}
        </Row>
      )}
    </Group>
  )
}
