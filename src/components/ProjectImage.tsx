import { useEffect, useRef, useState, type MouseEvent } from "react";
import Image, { getImageProps, type ImageProps } from "next/image";
import { createPortal } from "react-dom";

function PreviewImage(image: ImageProps & { src: string; width: number; sizes: string }) {
  const { src, width, alt } = image;
  if (image.unoptimized || image.priority || !image.sizes || !src.startsWith("/projects/") || !src.endsWith(".webp")) {
    return <Image {...image} alt={alt} />;
  }

  // Project WebPs declare their intrinsic width. Keep Next's smaller candidates
  // and use the original once resizing no longer saves pixels.
  const { props } = getImageProps({ ...image, overrideSrc: src });
  const candidates = new Set(props.srcSet?.split(/,\s*/).filter(
    (candidate) => Number(candidate.match(/\s(\d+)w$/)?.[1]) < width,
  ));
  candidates.add(`${src} ${width}w`);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...props}
      alt={alt}
      srcSet={[...candidates].join(", ")}
      onError={(event) => event.currentTarget.style.removeProperty("color")}
    />
  );
}

export default function ProjectImage({
  id,
  src,
  alt,
  sizes,
  width,
  height,
  className,
  priority = false,
}: {
  id?: string;
  src: string;
  alt: string;
  sizes: string;
  width: number;
  height: number;
  className?: string;
  priority?: boolean;
}) {
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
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
        aria-label={`View larger image: ${alt}`}
        onClick={() => setLightboxOpen(true)}
      >
        <PreviewImage
          src={src}
          alt={alt}
          width={width}
          height={height}
          sizes={sizes}
          priority={priority}
          quality={100}
          unoptimized={src.toLowerCase().endsWith(".gif")}
        />
        <span className="zoom-hint" aria-hidden="true">
          view image ↗
        </span>
      </button>
      {lightboxOpen && createPortal(
        <dialog
          className="image-lightbox"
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
            <Image src={src} alt={alt} fill unoptimized />
          </div>
          <p>{alt}</p>
        </dialog>,
        document.body,
      )}
    </>
  );
}
