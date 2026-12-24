import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// jsdom has no layout or media queries; tests that need them live in tests/e2e. Database tests run without a window.
if (typeof window !== 'undefined') {
  window.matchMedia ??= ((query: string) => ({
    matches: false, media: query, addEventListener() {}, removeEventListener() {},
  })) as unknown as typeof window.matchMedia
  Element.prototype.getClientRects = () => [{}] as unknown as DOMRectList
}
