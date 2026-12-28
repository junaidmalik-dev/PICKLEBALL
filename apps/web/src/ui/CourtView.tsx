/** A night court, as a phone on a tripod behind the baseline would see it. Decoration only. */
export const CourtView = ({ className = "" }: { className?: string }) => (
  <svg viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true" className={className}>
    <defs>
      <linearGradient id="surround" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#07130e" />
        <stop offset="1" stopColor="#1c6a48" />
      </linearGradient>
      <linearGradient id="surface" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#16456f" />
        <stop offset="1" stopColor="#2b7cc4" />
      </linearGradient>
      <linearGradient id="fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#000" />
        <stop offset="1" stopColor="#000" stopOpacity="0" />
      </linearGradient>
    </defs>
    <path fill="#0a0d0c" d="M0 0h400v260H0z" />
    <path fill="url(#surround)" d="M0 92h400v168H0z" />
    <path fill="url(#surface)" d="M131 104h138l100 130H31z" />
    {/* Far kitchen, near kitchen. */}
    <path fill="#123a5e" d="M116.400 123h167.200l12.300 16H104.100zM104.100 139h191.800l17.700 23H86.400z" />
    <g fill="none" stroke="#f4f7f5" strokeLinejoin="round">
      <path strokeWidth="1.4" d="M131 104h138M116.400 123h167.200M200 104v19" />
      <path strokeWidth="2.600" d="M86.400 162h227.200M200 162v72" />
      <path strokeWidth="2" d="m131 104-45 58M269 104l45 58" />
      <path strokeWidth="3.400" d="m86.400 162-55.400 72h338l-55.400-72" />
    </g>
    {/* Net. */}
    <path fill="#0b1210" fillOpacity=".72" d="M88 121q112 5 224 0v19q-112 4-224 0z" />
    <path fill="none" stroke="#f4f7f5" strokeWidth="2.600" d="M88 121q112 5 224 0" />
    <path stroke="#8b9490" strokeWidth="3" d="M88 119v25M312 119v25" />
    <ellipse cx="247" cy="153" rx="7" ry="2" fill="#0b2d4c" />
    <g transform="translate(-14 -54)">
      <circle cx="258" cy="196" r="7.500" fill="var(--color-ball)" />
    <g fill="#7f8420">
      <circle cx="256" cy="193" r="1.100" /><circle cx="260.500" cy="194.500" r="1.100" />
      <circle cx="255" cy="198" r="1.100" /><circle cx="259.500" cy="199.500" r="1.100" />
    </g>
    </g>
    <path fill="url(#fade)" d="M0 0h400v130H0z" />
  </svg>
);
