/** The Q of the name is a ball with a tail. The app icon is the same drawing. */
export function BallQ({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={className}>
      <path d="M60 60 95 95" stroke="var(--color-ball)" strokeWidth="18" />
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
  <g fill="var(--color-card)">
    {HOLES.map(([cx, cy]) => (
      <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r="6" />
    ))}
  </g>
);

export const Ball = ({ className = "" }: { className?: string }) => (
  <svg viewBox="4 4 86 86" aria-hidden="true" className={className}>
    <circle cx="47" cy="47" r="42" fill="var(--color-ball)" stroke="#000" strokeWidth="4" />
    <BallHoles />
  </svg>
);

/** Read out as "DinkIQ". */
export function Wordmark() {
  return (
    <>
      <span className="sr-only">DinkIQ</span>
      <span
        aria-hidden="true"
        className="flex items-center font-figures leading-none font-extrabold tracking-tight [font-stretch:108%]"
      >
        DinkI
        <BallQ className="ml-[0.05em] size-[0.8em]" />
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
  home: "M4 11 12 4l8 7v9h-5v-6H9v6H4z",
  list: "M4 5h16v5H4zM4 14h16v5H4z",
  settings: "M4 7h9M19 7h1M4 17h1M11 17h9M13 4.5v5h3.5v-5zM5.5 14.5v5H9v-5z",
  check: "m5 13 4 4L19 7",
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
    strokeWidth="2"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path d={ICONS[name]} />
  </svg>
);
