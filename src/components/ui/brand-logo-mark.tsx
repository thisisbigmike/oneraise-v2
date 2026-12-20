export function BrandLogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", flex: "0 0 auto" }}
    >
      <rect x="1" y="1" width="38" height="38" rx="12" fill="hsl(var(--primary))" />
      <path d="M9 29h7v-7h7v-7h8" stroke="hsl(var(--sage))" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M26 10h5v5" stroke="hsl(var(--surface))" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9" cy="29" r="2.2" fill="hsl(var(--surface))" />
      <circle cx="16" cy="22" r="1.6" fill="hsl(var(--surface))" />
      <circle cx="23" cy="15" r="1.6" fill="hsl(var(--surface))" />
    </svg>
  );
}
