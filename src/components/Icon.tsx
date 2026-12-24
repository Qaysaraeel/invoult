import { icons, type IconName } from './icons'

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      aria-hidden="true"
      // Static markup from icons.ts, never user input.
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  )
}
