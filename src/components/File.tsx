import Image from 'next/image';

interface FileProps {
  setWindowOpen: () => void;
  className: string;
  filename: string;
  imageSrc: string;
  id?: string;
  eager?: boolean;
  onPrefetch?: () => void;
}

export default function File({
  setWindowOpen,
  className,
  filename,
  imageSrc,
  id,
  eager = false,
  onPrefetch,
}: FileProps) {
  return (
    <div
      data-file-icon
      data-file-id={id}
      className="cursor-pointer pt-2 border border-dotted border-transparent transition-colors duration-200 hover:bg-[rgba(var(--accent-color-rgb),0.21)] hover:border-[var(--accent-color)] text-foreground"
      onPointerEnter={onPrefetch}
      onFocus={onPrefetch}
    >
      <button
        className={`custom-focus w-full ${className}`}
        onClick={event => { if (event.detail < 2) setWindowOpen(); }}
      >
        <Image
          src={imageSrc}
          width={48}
          height={48}
          alt={filename}
          className="mx-auto"
          priority={eager}
        />
        <span className="block mt-1 text-[10px] text-center text-gray-300 font-semibold">
          {filename}
        </span>
      </button>
    </div>
  );
}
