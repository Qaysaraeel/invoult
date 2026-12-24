import { useState } from 'react'
import { FormDialog } from '../../components/FormDialog'
import { ActionButton, PageHeading } from '../../components/ui'
import { useUi } from '../../components/ui-context'
import { supabase } from '../../lib/supabase'
import { authMessage } from '../auth/auth-errors'
import { dayOf } from '../plan/plan'
import { Group, Row, Toggle } from '../settings/parts'
import { useAdmins, useMe, useSaveName } from './api'
import type { TabProps } from './shared'

export function AdminSettings({ email, dark, setDark, narrow, setNarrow }: TabProps) {
  const { openDialog, toast } = useUi()
  const { data: name } = useMe()
  const { data: admins, isError } = useAdmins()
  const [leaving, setLeaving] = useState(false)
  const leaveOthers = async () => {
    setLeaving(true)
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    setLeaving(false)
    toast(error ? authMessage(error) : 'Perangkat lain sudah dikeluarkan.')
  }
  return (
    <>
      <PageHeading title="Pengaturan" sub="Profil, tampilan, dan keamanan akun superadmin." />
      <Group title="Profil">
        <Row title={name || 'Belum ada nama'} desc={email}><ActionButton label="Ubah nama" icon="edit" onClick={() => openDialog(<NameForm name={name ?? ''} />)} /></Row>
      </Group>
      <Group title="Tampilan">
        <Row title="Mode gelap" desc="Berlaku di browser ini."><Toggle label="Mode gelap" on={dark} onChange={setDark} /></Row>
        <Row title="Sidebar ringkas" desc="Hanya menampilkan ikon. Di layar kecil selalu ringkas."><Toggle label="Sidebar ringkas" on={narrow} onChange={setNarrow} /></Row>
      </Group>
      <Group title="Keamanan">
        <Row title="Kata sandi" desc="Akun ini bisa mengubah paket semua pengguna, jadi pakai kata sandi yang kuat."><button type="button" className="btn" onClick={() => openDialog(<PasswordForm email={email} />)}>Ganti kata sandi</button></Row>
        <Row title="Perangkat lain" desc="Keluarkan akun ini dari semua perangkat selain yang sedang dipakai."><button type="button" className="btn" disabled={leaving} onClick={() => void leaveOthers()}>Keluarkan</button></Row>
      </Group>
      <Group title="Superadmin">
        {admins?.map((a) => <Row key={a.id} title={a.name ?? a.email ?? ''} desc={`${a.email}, sejak ${dayOf(a.created_at)}`}>{a.email === email && <span className="usage-value">Akun ini</span>}</Row>)
          ?? <Row title={isError ? 'Data belum bisa dimuat.' : 'Memuat…'} desc="">{null}</Row>}
      </Group>
      <p className="settings-file-help">Superadmin hanya bisa ditambah atau dicabut lewat SQL Editor di Supabase.</p>
    </>
  )
}

function NameForm({ name }: { name: string }) {
  const save = useSaveName()
  return (
    <FormDialog title="Ubah nama" submitLabel="Simpan" save={async (text) => ({ ...await save(text('name')), done: 'Nama sudah disimpan.' })}>
      <label className="field">Nama<input name="name" defaultValue={name} maxLength={60} pattern=".*\S.*" required /></label>
    </FormDialog>
  )
}

function PasswordForm({ email }: { email: string }) {
  return (
    <FormDialog title="Ganti kata sandi" submitLabel="Simpan" save={async (_text, form) => {
      // Not trimmed: spaces are part of a password.
      const [old, next, again] = ['old', 'next', 'again'].map((key) => String(form.get(key)))
      if (next !== again) return { error: 'Kedua kata sandi baru belum sama.' }
      // Someone at an unlocked computer must not be able to take the account over.
      const check = await supabase.auth.signInWithPassword({ email, password: old! })
      if (check.error) return { error: check.error.code === 'invalid_credentials' ? 'Kata sandi lama salah.' : authMessage(check.error) }
      const { error } = await supabase.auth.updateUser({ password: next! })
      if (error) return { error: error.code === 'same_password' ? 'Kata sandi baru harus berbeda dari yang lama.' : authMessage(error) }
      return { error: '', done: 'Kata sandi sudah diganti.' }
    }}>
      <label className="field">Kata sandi lama<input name="old" type="password" autoComplete="current-password" required /></label>
      <label className="field">Kata sandi baru<input name="next" type="password" autoComplete="new-password" minLength={12} required /></label>
      <p className="settings-file-help">Minimal 12 karakter.</p>
      <label className="field">Ulangi kata sandi baru<input name="again" type="password" autoComplete="new-password" minLength={12} required /></label>
    </FormDialog>
  )
}
