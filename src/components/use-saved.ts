import { useState } from 'react'
import { useUi } from './ui-context'

/** Shows a change at once. Changes made before the save finishes are ignored, so writes cannot overtake each other. */
export function useSaved<T>(value: T, save: (next: T) => Promise<{ error: string }>): [T, (next: T) => void] {
  const { toast } = useUi()
  const [saving, setSaving] = useState<{ next: T } | null>(null)
  return [saving ? saving.next : value, (next) => {
    if (saving) return
    setSaving({ next })
    void save(next).then(({ error }) => {
      setSaving(null)
      if (error) toast(error)
    })
  }]
}
