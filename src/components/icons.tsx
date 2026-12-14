import type { SVGProps } from "react";

export function CubeMark({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role="img"
      aria-label="Qbik cube mark"
      className="cube-mark"
    >
      <rect x="1" y="1" width="22" height="22" rx="6" fill="currentColor" opacity="0.08" />
      <rect x="4" y="4" width="4.6" height="4.6" rx="1" fill="#f5f5f2" />
      <rect x="9.7" y="4" width="4.6" height="4.6" rx="1" fill="#00a651" />
      <rect x="15.4" y="4" width="4.6" height="4.6" rx="1" fill="#ffd500" />
      <rect x="4" y="9.7" width="4.6" height="4.6" rx="1" fill="#ff6a00" />
      <rect x="9.7" y="9.7" width="4.6" height="4.6" rx="1" fill="#f5f5f2" />
      <rect x="15.4" y="9.7" width="4.6" height="4.6" rx="1" fill="#d7263d" />
      <rect x="4" y="15.4" width="4.6" height="4.6" rx="1" fill="#0051ba" />
      <rect x="9.7" y="15.4" width="4.6" height="4.6" rx="1" fill="#00a651" />
      <rect x="15.4" y="15.4" width="4.6" height="4.6" rx="1" fill="#ffd500" />
    </svg>
  );
}

export function ArrowRightIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M4 10h11m-4.5-4.5L15 10l-4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ResetIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path d="M4.3 6.8A6.5 6.5 0 1 1 3.5 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M3.2 3.4v4.2h4.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function TrashIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M3.5 4.5h9M6.5 2.8h3M5 4.5l.6 9h4.8l.6-9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 7v4M9 7v4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function PlusIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" {...props}>
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

export function SettingsIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8.4 3.2h3.2l.5 1.7 1.6.9 1.7-.6 1.6 2.7-1.2 1.3v1.8l1.2 1.3-1.6 2.7-1.7-.6-1.6.9-.5 1.7H8.4l-.5-1.7-1.6-.9-1.7.6-1.6-2.7L4.2 11V9.2L3 7.9l1.6-2.7 1.7.6 1.6-.9.5-1.7Z"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <circle cx="10" cy="10" r="2.2" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

export function Spinner({ small = false }: { small?: boolean }) {
  return <span className={`spinner${small ? " spinner--small" : ""}`} aria-hidden="true" />;
}
