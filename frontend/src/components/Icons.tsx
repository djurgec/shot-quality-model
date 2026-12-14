/* Inline SVG marks, all at the same stroke weight. */

interface IconProps {
  className?: string;
  size?: number;
}

const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 16 16',
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  focusable: false as const,
});

export function Search({ className, size = 16 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="7.2" cy="7.2" r="4.6" />
      <path d="M10.6 10.6 L14.2 14.2" />
    </svg>
  );
}

export function Close({ className, size = 16 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <path d="M4 4 L12 12 M12 4 L4 12" />
    </svg>
  );
}

/** Shared by the directory's refusal notice and the plate's refused spot. */
export function Struck({ className, size = 16 }: IconProps) {
  return (
    <svg {...base(size)} className={className}>
      <circle cx="8" cy="8" r="5.4" />
      <path d="M4.2 11.8 L11.8 4.2" />
    </svg>
  );
}
