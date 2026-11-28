// Seeker mark: an eye inside a hexagon, drawn in bronze (Seekers in Mistborn burn bronze).
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="sk-g" x1="4" y1="2" x2="28" y2="30" gradientUnits="userSpaceOnUse">
          <stop stopColor="#f0b47a" /><stop offset="1" stopColor="#8a5527" />
        </linearGradient>
      </defs>
      <path d="M16 2.5 28 9.25v13.5L16 29.5 4 22.75V9.25L16 2.5Z" stroke="url(#sk-g)" strokeWidth="1.6" />
      <path d="M7.5 16c2.4-4 5.2-6 8.5-6s6.1 2 8.5 6c-2.4 4-5.2 6-8.5 6s-6.1-2-8.5-6Z" stroke="url(#sk-g)" strokeWidth="1.6" />
      <circle cx="16" cy="16" r="2.9" fill="url(#sk-g)" />
    </svg>
  );
}

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      <div className="leading-none">
        <div className="font-mono text-[15px] font-semibold tracking-[0.25em] text-fg">SEEKER</div>
        <div className="mt-1 font-mono text-[9.5px] tracking-[0.18em] text-mute">MONITOR · CONTROL</div>
      </div>
    </div>
  );
}
