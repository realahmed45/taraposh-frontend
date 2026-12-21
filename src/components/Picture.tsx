import { cx } from "@/lib/format";

const WIDTHS = [240, 360, 480, 720, 960, 1280, 1600];

/** Cloudinary can resize on the fly; local (mock) images are served as stored. */
export function sized(url: string, w: number) {
  if (!url.includes("res.cloudinary.com") || !url.includes("/upload/")) return url;
  return url.replace("/upload/", `/upload/f_auto,q_auto,c_limit,w_${w}/`);
}

/**
 * Product and editorial photographs. Always given a fixed aspect box by the parent,
 * so nothing shifts while it loads.
 */
export function Picture({
  src,
  alt,
  sizes = "(min-width: 1024px) 25vw, 50vw",
  priority,
  className,
  width,
  height,
}: {
  src: string;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  width?: number;
  height?: number;
}) {
  const cloud = src.includes("res.cloudinary.com");
  return (
    // eslint-disable-next-line @next/next/no-img-element -- images are sized by Cloudinary, not by Next
    <img
      src={cloud ? sized(src, 720) : src}
      srcSet={cloud ? WIDTHS.map((w) => `${sized(src, w)} ${w}w`).join(", ") : undefined}
      sizes={cloud ? sizes : undefined}
      alt={alt}
      width={width}
      height={height}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      decoding={priority ? "sync" : "async"}
      className={cx("size-full object-cover", className)}
    />
  );
}
