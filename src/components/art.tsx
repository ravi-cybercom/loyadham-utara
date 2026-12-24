// Drawn for this site: a small temple with its flag, and a toran of leaves.

export const Mark = ({ size = 32 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden className="flex-none">
    <rect width="32" height="32" rx="7" fill="var(--accent-fill)" />
    <g fill="none" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
      <path d="M16 5v4M16 5.2l4 1.3-4 1.4" />
      <path d="M16 9c-1 3.600-5 5-5 9h10c0-4-4-5.400-5-9z" />
      <path d="M8 25v-4.500h16V25M6.500 26h19M13.500 26v-2.300a2.500 2.500 0 0 1 5 0V26" />
    </g>
  </svg>
);

/** The string of leaves hung over a doorway to welcome guests. */
export function Toran({ className = '' }: { className?: string }) {
  return (
    <svg className={className} width="100%" height="34" aria-hidden>
      <defs>
        <pattern id="toran" width="44" height="34" patternUnits="userSpaceOnUse">
          <path d="M0 2q22 9 44 0" fill="none" stroke="#e8a33d" strokeWidth="2" />
          <path d="M11 5c-6 8-5 17 0 24 5-7 6-16 0-24z" fill="#4d8b4f" />
          <path d="M11 8v17" stroke="#2f6433" strokeWidth="1" />
          <path d="M33 5c-6 8-5 17 0 24 5-7 6-16 0-24z" fill="#4d8b4f" />
          <path d="M33 8v17" stroke="#2f6433" strokeWidth="1" />
          <circle cx="22" cy="9" r="4.500" fill="#e8802e" />
          <circle cx="0" cy="4" r="3.500" fill="#e8a33d" /><circle cx="44" cy="4" r="3.500" fill="#e8a33d" />
        </pattern>
      </defs>
      <rect width="100%" height="34" fill="url(#toran)" />
    </svg>
  );
}

/** A temple skyline in thin lines, for the sign-in page. */
export function Temple({ className = '' }: { className?: string }) {
  const spire = (x: number, base: number, w: number, h: number) =>
    `M${x - w} ${base}C${x - w} ${base - h * 0.45} ${x - w * 0.25} ${base - h * 0.7} ${x} ${base - h}C${x + w * 0.25} ${base - h * 0.7} ${x + w} ${base - h * 0.45} ${x + w} ${base}z`;
  return (
    <svg className={className} viewBox="0 0 480 300" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={spire(240, 170, 44, 122)} /><path d={spire(240, 170, 26, 122)} />
      <path d={spire(150, 190, 32, 82)} /><path d={spire(330, 190, 32, 82)} />
      <path d={spire(80, 206, 24, 56)} /><path d={spire(400, 206, 24, 56)} />
      <path d="M240 48V22M240 23l28 8-28 9M150 108V90M150 91l18 5-18 6M330 108V90M330 91l18 5-18 6" />
      <path d="M190 170h100v20H190zM110 190h260v16H110zM48 206h384v14H48zM36 270h408M24 284h432M12 298h456" />
      {[64, 112, 160, 208, 272, 320, 368, 416].map(x => <path key={x} d={`M${x - 5} 220v50M${x + 5} 220v50M${x - 10} 220h20M${x - 10} 270h20`} />)}
      <path d="M218 270v-24a22 22 0 0 1 44 0v24" />
    </svg>
  );
}
