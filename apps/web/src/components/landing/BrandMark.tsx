export function BrandMark({
  className = 'h-7 w-7',
  inverted = false,
}: {
  className?: string;
  inverted?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[5px] border shrink-0 ${
        inverted
          ? 'border-paper-50/20 bg-paper-50 text-ink-950'
          : 'border-ink-900 bg-ink-900 text-paper-50'
      } ${className}`}
      aria-hidden="true"
    >
      {/* Bespoke architectural floor-plan emblem: outer walls, room partition, open doorway */}
      <svg viewBox="0 0 20 20" fill="none" className="h-[62%] w-[62%]">
        <path
          d="M2.5 3.5H17.5V16.5H11.5M7 16.5H2.5V3.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="square"
        />
        <path
          d="M9.5 3.5V9.5M9.5 9.5H17.5M2.5 11H6.5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="square"
        />
        {/* Doorway swing arc */}
        <path
          d="M7 16.5C7 14.01 9.01 12 11.5 12V16.5"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeDasharray="1.8 1.5"
        />
      </svg>
    </span>
  );
}
