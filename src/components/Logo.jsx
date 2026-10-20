import { useId } from 'react'

// The Atlas mark: an "A" whose crossbar is an orbit ring, on a dark tile.
// Same artwork as assets/logo.svg (cropped to the tile), but the mark follows
// the user's accent color. Ids are per-instance so several logos can coexist.
export default function Logo({ size = 24, className = '' }) {
  const id = useId().replace(/:/g, '')
  const mark = `url(#${id}m)`
  return (
    <svg
      width={size}
      height={size}
      viewBox="100 100 824 824"
      className={`shrink-0 ${className}`}
      aria-label="Atlas"
      role="img"
    >
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#26262B" />
          <stop offset="1" stopColor="#0F0F11" />
        </linearGradient>
        <linearGradient id={`${id}m`} x1="200" y1="200" x2="824" y2="824" gradientUnits="userSpaceOnUse">
          <stop offset="0" style={{ stopColor: 'rgb(var(--accent-hover))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--accent))' }} />
        </linearGradient>
        <mask id={`${id}g`} maskUnits="userSpaceOnUse">
          <rect width="1024" height="1024" fill="#fff" />
          <path
            d="M 202 585 A 310 92 0 0 0 822 585"
            transform="rotate(-16 512 585)"
            fill="none"
            stroke="#000"
            strokeWidth="86"
          />
        </mask>
      </defs>
      <rect x="100" y="100" width="824" height="824" rx="190" fill={`url(#${id}b)`} />
      <g transform="rotate(-16 512 585)" fill="none" stroke={mark} strokeWidth="34" strokeLinecap="round">
        <path d="M 202 585 A 310 92 0 0 1 822 585" opacity=".55" />
      </g>
      <path
        d="M 322 772 L 512 268 L 702 772"
        fill="none"
        stroke={mark}
        strokeWidth="92"
        strokeLinecap="round"
        strokeLinejoin="round"
        mask={`url(#${id}g)`}
      />
      <g transform="rotate(-16 512 585)" fill="none" stroke={mark} strokeWidth="34" strokeLinecap="round">
        <path d="M 202 585 A 310 92 0 0 0 822 585" />
        <circle cx="790" cy="620" r="30" style={{ fill: 'rgb(var(--accent))' }} stroke="none" />
      </g>
      <rect
        x="101.5"
        y="101.5"
        width="821"
        height="821"
        rx="188.5"
        fill="none"
        stroke="#fff"
        strokeOpacity=".1"
        strokeWidth="6"
      />
    </svg>
  )
}
