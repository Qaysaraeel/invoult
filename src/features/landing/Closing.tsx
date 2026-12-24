import { useEffect, useId, useRef } from 'react'
import { Drawing, type Art } from './files'
import { tidy } from './tidy'

const FOLDERS: { art: Art; front: string; back: string; ink: string }[] = [
  { art: 'leaf', front: '#f7e6a9', back: '#dcbd55', ink: '#8a6a12' },
  { art: 'book', front: '#b5a5f8', back: '#8a72e4', ink: '#452cab' },
  { art: 'bowl', front: '#ffffff', back: '#cfc6f3', ink: '#5a3fd0' },
  { art: 'shield', front: '#f7e6a9', back: '#dcbd55', ink: '#8a6a12' },
  { art: 'field', front: '#b5a5f8', back: '#8a72e4', ink: '#452cab' },
]

/** The closing line. Below it the mascot tidies the folders on the floor, which is what the app does for projects. */
export function Closing() {
  const clip = useId()
  const scene = useRef<SVGSVGElement>(null)
  useEffect(() => tidy(scene.current!), [])
  return (
    <section className="lp-end">
      <div className="lp-end-layer">
        <svg className="lp-end-wave" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 121V58C120 48 240 60 420 74C520 82 590 72 670 42C730 19 800 8 920 12L1440 30V121Z" /></svg>
        <h2>Lomba berikutnya, mulai lebih rapi.</h2>
        <svg className="lp-tidy" ref={scene} aria-hidden="true">
          <g data-part="row">{FOLDERS.map(({ art, front, back, ink }) => (
            <g key={art}><g className="lp-tidy-folder" transform="translate(-50 -37)">
              <path fill={back} d="M9 0H33C38 0 40 2 43 6C45 9 48 10 52 10H91A9 9 0 0 1 100 19V65A9 9 0 0 1 91 74H9A9 9 0 0 1 0 65V9A9 9 0 0 1 9 0Z" />
              <path fill="#fff" d="M12 16H88V50H12Z" />
              <path fill={front} d="M9 23H91A9 9 0 0 1 100 32V65A9 9 0 0 1 91 74H9A9 9 0 0 1 0 65V32A9 9 0 0 1 9 23Z" />
              <g transform="translate(20 55) scale(.38)"><Drawing art={art} a={ink} b={art === 'field' ? back : front} /></g>
            </g></g>
          ))}</g>
          <ellipse data-part="shadow" rx="40" ry="4" fill="#2a1a7a" opacity=".45" />
          <g data-part="figure" className="lp-tidy-mascot">
            <path className="limb" data-part="leg-0" /><path className="limb" data-part="leg-1" />
            <g data-part="body">
              <clipPath id={clip}><rect width="96" height="96" rx="27" /></clipPath>
              <g transform="translate(-39 -98) scale(.8125)" clipPath={`url(#${clip})`}>
                <path fill="#f7e6a9" d="M0 0h96v70H0z" />
                <path fill="#9883ee" transform="translate(0 -6)" d="M0 37C0 29 5 25 12 26L39 29.500C45 30.200 47 28 49.500 23.500C52.500 18 56 15.500 62 16.200L84 19C92 20 96 25 96 33V66H0z" />
                <path fill="currentColor" transform="translate(0 -14)" d="M0 66C0 58 4 54.200 11 53.500L33 51.300C39 50.700 42 52.500 45 56.500C48 60.500 51 62 57 61.400L84 58.800C92 58 96 62 96 69V112H0z" />
              </g>
              <g fill="#fff"><ellipse data-part="eye-0" rx="5.8" ry="8.200" /><ellipse data-part="eye-1" rx="5.8" ry="8.200" /></g>
              <path className="limb" data-part="arm-0" /><path className="limb" data-part="arm-1" />
            </g>
          </g>
        </svg>
      </div>
    </section>
  )
}
