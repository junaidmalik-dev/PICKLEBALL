/** The Q of the name is a ball with a tail. The app icon is the same drawing. */
export function BallQ({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path d="M62 60 92 92" stroke="var(--color-ball)" strokeWidth="15" />
      <circle cx="47" cy="47" r="42" fill="var(--color-ball)" />
      <BallHoles />
    </svg>
  );
}

const HOLES = [
  [47, 47],
  [47, 22],
  [47, 72],
  [25, 34.5],
  [69, 34.5],
  [25, 59.5],
] as const;
const BallHoles = () => (
  <g fill="var(--color-court)">
    {HOLES.map(([cx, cy]) => (
      <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="6" />
    ))}
  </g>
);

export const Ball = ({ className = "" }: { className?: string }) => (
  <svg viewBox="4 4 86 86" aria-hidden="true" className={className}>
    <circle cx="47" cy="47" r="42" fill="var(--color-ball)" stroke="var(--color-ink)" strokeWidth="4" />
    <BallHoles />
  </svg>
);

/** Read out as "The Dink IQ". */
export function Wordmark() {
  return (
    <>
      <span className="sr-only">The Dink IQ</span>
      <span aria-hidden="true" className="display block leading-[0.88]">
        <span className="block">The Dink</span>
        <span className="flex items-end">
          I<BallQ className="ml-[0.04em] size-[0.86em]" />
        </span>
      </span>
    </>
  );
}

const ICONS = {
  undo: "M9 7 4 12l5 5M4 12h10a6 6 0 0 1 0 12h-2",
  replay: "M20 12a8 8 0 1 1-3-6.2M20 3v5h-5",
  video: "M3 7h12v10H3zM15 11l6-3v8l-6-3z",
  listen: "M9 4h6v9H9zM5 11a7 7 0 0 0 14 0M12 18v4",
  more: "M4 7h16M4 12h16M4 17h16",
  next: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
} as const;
export type IconName = keyof typeof ICONS;

export const Icon = ({ name, className = "size-6" }: { name: IconName; className?: string }) => (
  <svg
    viewBox={name === "undo" ? "0 3 24 24" : "0 0 24 24"}
    aria-hidden="true"
    className={`shrink-0 ${className}`}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.25"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path d={ICONS[name]} />
  </svg>
);
