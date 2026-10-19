// App mark: the accent tile with a stylised "A".
export default function Logo({ size = 24, className = '' }) {
  return (
    <div
      className={`grid shrink-0 place-items-center rounded-[28%] bg-accent text-white ${className}`}
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.58} height={size * 0.58} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12 3 4 21h3.2l1.6-3.8h6.4l1.6 3.8H20L12 3Zm-2.1 11.4L12 9.3l2.1 5.1H9.9Z"
          fill="currentColor"
        />
      </svg>
    </div>
  )
}
