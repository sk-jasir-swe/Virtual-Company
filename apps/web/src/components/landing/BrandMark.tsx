import Image from 'next/image';

export function BrandMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <Image
      src="/brand/remoteatrium.svg"
      width={64}
      height={64}
      alt=""
      loading="eager"
      unoptimized
      className={`shrink-0 ${className}`}
    />
  );
}

export function BrandLockup() {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <BrandMark />
      <span className="text-[16px] leading-none tracking-[-0.045em] text-ink-900">
        <span className="font-semibold">Remote</span><span className="font-medium">Atrium</span>
      </span>
    </span>
  );
}
