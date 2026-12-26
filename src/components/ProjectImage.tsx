import { useEffect, useRef, useState, type MouseEvent } from "react";
import Image from "next/image";
import { createPortal } from "react-dom";
export default function ProjectImage({
  id,
  src,
  alt,
  sizes,
  width,
  height,
  className,
  lightboxClassName,
  lightboxSrc,
  priority = false,
  animated = false,
}: {
  id?: string;
  src: string;
  alt: string;
  sizes: string;
  width: number;
  height: number;
  className?: string;
  lightboxClassName?: string;
  lightboxSrc?: string;
  priority?: boolean;
  animated?: boolean;
}) {
  const previewLabel = lightboxSrc ? "Play preview" : "View larger image";
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const direct = animated || src.toLowerCase().endsWith(".gif");
  const close = (event?: MouseEvent<HTMLDialogElement>) => {
    if (event && event.target !== event.currentTarget) return;
    dialog.current?.close();
  };
  useEffect(() => {
    if (lightboxOpen) dialog.current?.showModal();
  }, [lightboxOpen]);
  return (
    <>
      <button
        id={id}
        className={`project-image-zoom ${className || ""}`}
        ref={opener}
        type="button"
        aria-label={`${previewLabel}: ${alt}`}
        onClick={() => setLightboxOpen(true)}
      >
        <Image
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          quality={100}
          unoptimized={direct}
        />
        <span className="zoom-hint" aria-hidden="true">
          {lightboxSrc ? "play preview" : "view image"} ↗
        </span>
      </button>
      {lightboxOpen && createPortal(
        <dialog
          className={`image-lightbox ${lightboxClassName || ""}`}
          ref={dialog}
          aria-label={`Image preview: ${alt}`}
          onClose={() => {
            setLightboxOpen(false);
            opener.current?.focus();
          }}
          onClick={close}
        >
          <button
            className="lightbox-close"
            type="button"
            aria-label="Close image preview"
            onClick={() => close()}
          >
            close <kbd>esc</kbd>
          </button>
          <div className="lightbox-image-wrap">
            <Image src={lightboxSrc || src} alt={alt} fill sizes="96vw" quality={100} unoptimized />
          </div>
          <p>{alt}</p>
        </dialog>,
        document.body,
      )}
    </>
  );
}
