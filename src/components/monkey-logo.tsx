/**
 * Kothi-Wise mascot: a cartoon monkey face.
 *
 * Drawn from overlapping circles so it stays readable all the way down to
 * favicon size. Colours are fixed rather than themed — it is an illustration,
 * and it needs to look the same in light and dark mode.
 */
export function MonkeyLogo({
  size = 32,
  className,
  title = "Kothi-Wise",
}: {
  size?: number;
  className?: string;
  title?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Ears */}
      <circle cx="11" cy="31" r="9" fill="#8B5A3C" />
      <circle cx="11" cy="31" r="4.8" fill="#E2AC85" />
      <circle cx="53" cy="31" r="9" fill="#8B5A3C" />
      <circle cx="53" cy="31" r="4.8" fill="#E2AC85" />

      {/* Head */}
      <ellipse cx="32" cy="32" rx="21" ry="20" fill="#8B5A3C" />

      {/* Tuft */}
      <path
        d="M27 13.5c1.6-3.4 8.4-3.4 10 0"
        fill="none"
        stroke="#6B4328"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Lighter face: a muzzle plus two brow bumps */}
      <g fill="#F7D3AC">
        <circle cx="23.5" cy="27" r="8" />
        <circle cx="40.5" cy="27" r="8" />
        <ellipse cx="32" cy="36.5" rx="14.5" ry="12.5" />
      </g>

      {/* Eyes */}
      <circle cx="23.5" cy="27" r="3.4" fill="#2B1B12" />
      <circle cx="40.5" cy="27" r="3.4" fill="#2B1B12" />
      <circle cx="24.7" cy="25.8" r="1.1" fill="#FFFFFF" />
      <circle cx="41.7" cy="25.8" r="1.1" fill="#FFFFFF" />

      {/* Nostrils */}
      <ellipse cx="28.4" cy="36.6" rx="1.5" ry="2" fill="#8B5A3C" />
      <ellipse cx="35.6" cy="36.6" rx="1.5" ry="2" fill="#8B5A3C" />

      {/* Smile */}
      <path
        d="M25.5 42.5c3.6 4.2 9.4 4.2 13 0"
        fill="none"
        stroke="#8B5A3C"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
