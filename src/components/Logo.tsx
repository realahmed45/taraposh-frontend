import { MONOGRAM, STAR_PATH, WORDMARK, WORDMARK_FULL } from "./brand-paths";

/** The star mark. Works alone down to 16px. */
export function Star({ size = 16, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={STAR_PATH} fill="currentColor" />
    </svg>
  );
}

/**
 * دس Sitare, with the star as the dot of the i. Letters take the current text
 * colour; the star stays gold. `height` is the height of the letters above the
 * line, so the drawn box is taller: it also holds the bowl of دس.
 */
export function Wordmark({ height = 24, className }: { height?: number; className?: string }) {
  const h = (height * WORDMARK.height) / 45;
  return (
    <svg
      viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
      height={h}
      width={(h * WORDMARK.width) / WORDMARK.height}
      className={className}
      role="img"
      aria-label="Das Sitare"
      dangerouslySetInnerHTML={{ __html: WORDMARK.body }}
    />
  );
}

/** The full mark with ten stars arcing over the word. For large, quiet places only. */
export function WordmarkFull({ height = 120, className }: { height?: number; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${WORDMARK_FULL.width} ${WORDMARK_FULL.height}`}
      height={height}
      width={(height * WORDMARK_FULL.width) / WORDMARK_FULL.height}
      className={className}
      role="img"
      aria-label="Das Sitare"
      dangerouslySetInnerHTML={{ __html: WORDMARK_FULL.body }}
    />
  );
}

/** دس alone with one star. */
export function Monogram({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${MONOGRAM.width} ${MONOGRAM.height}`}
      height={size}
      width={size}
      className={className}
      role="img"
      aria-label="Das Sitare"
      dangerouslySetInnerHTML={{ __html: MONOGRAM.body }}
    />
  );
}
