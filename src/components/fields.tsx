import type { InputHTMLAttributes } from 'react'
import { t, type TextKey } from '../lib/language'

export const Field = ({ label, ...input }: { label: string } & InputHTMLAttributes<HTMLInputElement>) =>
  <label className="field">{label}<input type="text" maxLength={input.type === 'date' ? undefined : 160} {...input} /></label>
export const UrlField = (props: { label: string; name: string; defaultValue?: string }) => <Field {...props} maxLength={1000} placeholder="https://..." />
export const Area = ({ label, name, value, placeholder }: { label: string; name: string; value?: string; placeholder?: string }) =>
  <label className="field">{label}<textarea name={name} maxLength={5000} placeholder={placeholder} defaultValue={value} /></label>
export const Choice = ({ label, name, options, value }: { label: string; name: string; options: readonly TextKey[]; value: string }) => (
  <label className="field">{label}
    <select name={name} defaultValue={value}>{options.map((o) => <option key={o} value={o}>{t(o)}</option>)}</select>
  </label>
)
