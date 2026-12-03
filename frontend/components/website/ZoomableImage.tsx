"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ImageLightbox from "./ImageLightbox";
import type { LightboxImage } from "./ImageLightbox";

type Props = {
  src: string;
  alt?: string;
  caption?: string;
  className?: string;
  imgClassName?: string;
  /** Additional images for multi-image lightbox (e.g. project gallery) */
  gallery?: LightboxImage[];
  /** Index within gallery to open at */
  galleryIndex?: number;
  /** Automatically crop plain white/transparent borders baked into the uploaded file */
  autoTrim?: boolean;
};

/** Loads `src`, finds plain white (or transparent) borders and returns a cropped
 *  blob URL. Resolves null when nothing needs trimming or the image cannot be
 *  read (e.g. no CORS) so the caller just keeps the original. */
function trimBorders(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onerror = () => resolve(null);
    img.onload = () => {
      try {
        const W = img.naturalWidth;
        const H = img.naturalHeight;
        if (!W || !H) return resolve(null);
        // Analyse a small copy
        const scale = Math.min(1, 300 / W);
        const w = Math.max(1, Math.round(W * scale));
        const h = Math.max(1, Math.round(H * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        const px = ctx.getImageData(0, 0, w, h).data;
        const blank = (x: number, y: number) => {
          const i = (y * w + x) * 4;
          return px[i + 3] < 20 || (px[i] >= 240 && px[i + 1] >= 240 && px[i + 2] >= 240);
        };
        const rowBlank = (y: number) => {
          let n = 0;
          for (let x = 0; x < w; x++) if (blank(x, y)) n++;
          return n / w >= 0.98;
        };
        const colBlank = (x: number) => {
          let n = 0;
          for (let y = 0; y < h; y++) if (blank(x, y)) n++;
          return n / h >= 0.98;
        };
        const maxY = Math.floor(h * 0.3);
        const maxX = Math.floor(w * 0.3);
        let top = 0, bottom = 0, left = 0, right = 0;
        while (top < maxY && rowBlank(top)) top++;
        while (bottom < maxY && rowBlank(h - 1 - bottom)) bottom++;
        while (left < maxX && colBlank(left)) left++;
        while (right < maxX && colBlank(w - 1 - right)) right++;
        if (top + bottom + left + right < 2) return resolve(null); // nothing to trim
        // +1px safety so no white fringe is left, mapped back to full resolution
        const sx = Math.min(W - 1, Math.round((left + (left ? 1 : 0)) / scale));
        const sy = Math.min(H - 1, Math.round((top + (top ? 1 : 0)) / scale));
        const sw = Math.max(1, W - sx - Math.round((right + (right ? 1 : 0)) / scale));
        const sh = Math.max(1, H - sy - Math.round((bottom + (bottom ? 1 : 0)) / scale));
        const outScale = Math.min(1, 2000 / sw);
        const out = document.createElement("canvas");
        out.width = Math.round(sw * outScale);
        out.height = Math.round(sh * outScale);
        const octx = out.getContext("2d");
        if (!octx) return resolve(null);
        octx.drawImage(img, sx, sy, sw, sh, 0, 0, out.width, out.height);
        out.toBlob((b) => resolve(b ? URL.createObjectURL(b) : null), "image/jpeg", 0.92);
      } catch {
        resolve(null); // tainted canvas etc. - keep the original image
      }
    };
    img.src = src;
  });
}

export default function ZoomableImage({
  src,
  alt = "",
  caption,
  className = "",
  imgClassName = "",
  gallery,
  galleryIndex = 0,
  autoTrim = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const [trimmed, setTrimmed] = useState<{ from: string; url: string } | null>(null);

  useEffect(() => {
    if (!autoTrim || !src) return;
    let alive = true;
    let made: string | null = null;
    trimBorders(src).then((url) => {
      if (!url) return;
      if (!alive) return URL.revokeObjectURL(url);
      made = url;
      setTrimmed({ from: src, url });
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [autoTrim, src]);

  const displaySrc = trimmed && trimmed.from === src ? trimmed.url : src;
  const images: LightboxImage[] = gallery ?? [{ src: displaySrc, alt, caption }];
  const startIndex = gallery ? galleryIndex : 0;

  return (
    <>
      <div
        className={`relative overflow-hidden group ${className}`}
        onDoubleClick={() => setOpen(true)}
        title="Double-click to view fullscreen"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={displaySrc}
          alt={alt}
          className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${imgClassName}`}
          draggable={false}
          loading="lazy"
          onError={(e) => { (e.target as HTMLImageElement).src = "/logo.png"; }}
        />
        {/* Zoom hint overlay — shows on hover */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-300 pointer-events-none" />
        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none">
          <span className="flex items-center gap-1 bg-black/50 backdrop-blur-sm text-white text-[9px] tracking-widest uppercase px-2 py-1 rounded-full font-medium">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35M11 8v6M8 11h6"/>
            </svg>
            Zoom
          </span>
        </div>
      </div>

      {open &&
        createPortal(
          <ImageLightbox
            images={images}
            initialIndex={startIndex}
            onClose={() => setOpen(false)}
          />,
          document.body
        )}
    </>
  );
}
