import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Dialog, Drawer } from './Overlay'
import { useUi } from './ui-context'
import { UiProvider } from './UiProvider'

function Harness({ onPick = () => {} }: { onPick?: () => void }) {
  const ui = useUi()
  const dialog = <Dialog title="First" footer={<button onClick={() => ui.openDialog(<Dialog title="Second">Body</Dialog>)}>Next</button>}><input aria-label="Name" /></Dialog>
  return (
    <div id="app">
      <button onClick={() => ui.openDialog(dialog)}>Open dialog</button>
      <button onClick={() => ui.openDrawer(<Drawer title="Panel"><textarea aria-label="Text" /></Drawer>)}>Open drawer</button>
      <button onClick={(e) => ui.openMenu({
        label: 'Item', anchor: e.currentTarget,
        items: [{ label: 'Pick', icon: 'edit', onSelect: onPick }, 'divider', { label: 'Dialog', icon: 'edit', onSelect: () => ui.openDialog(dialog) }],
      })}>Open menu</button>
      <button onClick={() => ui.toast('Saved.')}>Toast</button>
    </div>
  )
}
const setup = (props = {}) => {
  render(<UiProvider><Harness {...props} /></UiProvider>)
  return userEvent.setup()
}

it('focuses the first field, blocks the app, and restores focus on Escape', async () => {
  const user = setup()
  await user.click(screen.getByText('Open dialog'))
  expect(document.activeElement).toBe(screen.getByLabelText('Name'))
  expect(document.getElementById('app')!.inert).toBe(true)
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.getElementById('app')!.inert).toBe(false)
  expect(document.activeElement).toBe(screen.getByText('Open dialog'))
})

it('traps Tab inside the dialog', async () => {
  const user = setup()
  await user.click(screen.getByText('Open dialog'))
  await user.tab()
  expect(document.activeElement).toBe(screen.getByText('Next'))
  await user.tab()
  expect(document.activeElement).toBe(screen.getByLabelText('Close'))
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(screen.getByText('Next'))
})

it('returns focus to the first opener after one dialog replaces another', async () => {
  const user = setup()
  await user.click(screen.getByText('Open dialog'))
  await user.click(screen.getByText('Next'))
  expect(screen.getByRole('dialog', { name: 'Second' })).toBeTruthy()
  await user.click(screen.getByLabelText('Close'))
  expect(document.activeElement).toBe(screen.getByText('Open dialog'))
})

it('closes a drawer from its backdrop but not from its content', async () => {
  const user = setup()
  await user.click(screen.getByText('Open drawer'))
  const drawer = screen.getByRole('dialog', { name: 'Panel' })
  await user.click(drawer)
  expect(screen.queryByRole('dialog')).toBeTruthy()
  await user.click(drawer.parentElement!)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('drives the menu by keyboard and returns focus to its anchor', async () => {
  const onPick = vi.fn()
  const user = setup({ onPick })
  await user.click(screen.getByText('Open menu'))
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Pick' }))
  await user.keyboard('{ArrowUp}')
  expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Dialog' }))
  await user.keyboard('{Enter}')
  expect(screen.getByRole('dialog', { name: 'First' })).toBeTruthy()
  await user.keyboard('{Escape}')
  expect(document.activeElement).toBe(screen.getByText('Open menu'))
  await user.keyboard('{Enter}{Enter}')
  expect(onPick).toHaveBeenCalledOnce()
  expect(screen.queryByRole('menu')).toBeNull()
})

it('shows a toast', async () => {
  const user = setup()
  await user.click(screen.getByText('Toast'))
  expect(screen.getByRole('status').textContent).toBe('Saved.')
  expect(screen.getByRole('status').className).toContain('show')
})
