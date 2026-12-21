import { STAR_PATH, WORDMARK, WORDMARK_URDU } from "./brand-paths";

/** The star mark. Works alone down to 16px. */
export function Star({ size = 16, className, title }: { size?: number; className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d={STAR_PATH} fill="currentColor" />
    </svg>
  );
}

/** "TARAPOSH" with the star. Letters take the current text colour; the star stays gold. */
export function Wordmark({ height = 24, className }: { height?: number; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${WORDMARK.width} ${WORDMARK.height}`}
      height={height}
      width={(height * WORDMARK.width) / WORDMARK.height}
      className={className}
      role="img"
      aria-label="Taraposh"
      dangerouslySetInnerHTML={{ __html: WORDMARK.body }}
    />
  );
}

/** تاراپوش */
export function WordmarkUrdu({ height = 40, className }: { height?: number; className?: string }) {
  return (
    <svg
      viewBox={`0 0 ${WORDMARK_URDU.width} ${WORDMARK_URDU.height}`}
      height={height}
      width={(height * WORDMARK_URDU.width) / WORDMARK_URDU.height}
      className={className}
      role="img"
      aria-label="Taraposh, written in Urdu"
      dangerouslySetInnerHTML={{ __html: WORDMARK_URDU.body }}
    />
  );
}
