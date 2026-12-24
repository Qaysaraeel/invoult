/** Stacked folders. `public/favicon.svg` holds the same drawing; the rounded corners come from `.mark`. */
export function Mark() {
  return (
    <div className="mark" aria-hidden="true">
      <svg viewBox="0 0 96 96">
        <path fill="#f7e6a9" d="M0 0h96v70H0z" />
        <path fill="#9883ee" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V96H0z" />
        <path fill="currentColor" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V96H0z" />
      </svg>
    </div>
  )
}
