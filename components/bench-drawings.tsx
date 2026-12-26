import styles from "./bench-drawings.module.css";

/**
 * Three small drawings of the work, standing on the line of the bench. Each finishes
 * itself as it scrolls into view. Where a browser can't do that, they are shown finished.
 */

/** One link of the chain, seen from the front. `x` is its middle. */
const Link = ({ x }: { x: number }) => (
  <>
    <rect x={x - 31} y={111} width={62} height={36} rx={18} />
    <rect x={x - 21} y={121} width={42} height={16} rx={8} />
  </>
);

/** The links in between, seen edge on, with the ends tucked behind their neighbours. */
const Edge = ({ x }: { x: number }) => <path d={`M${x - 24} 125.5h48M${x - 24} 132.5h48`} />;

/** A broken link closes, and the seam sparks. */
export function RepairDrawing() {
  return (
    <svg viewBox="0 0 360 150" className={styles.drawing} aria-hidden="true">
      <Edge x={10} />
      <Link x={52} />
      <Edge x={94} />
      {/* The one being mended. It is drawn from the right of the gap all the way round to the left of it. */}
      <path pathLength={1} className={styles.outer} d="M182 111h21a18 18 0 0 1 0 36h-26a18 18 0 0 1 0-36h5" transform="translate(-54 0)" />
      <path pathLength={1} className={styles.inner} d="M182 121h11a8 8 0 0 1 0 16h-26a8 8 0 0 1 0-16h15" transform="translate(-49 0)" />
      <Edge x={178} />
      <Link x={220} />
      <Edge x={262} />
      <Link x={304} />
      <path d="M322 125.5h38M322 132.5h38" />
      <g className={styles.spark}>
        <path d="M128 99V72M114 102 98 80M142 102l16-22M106 108 86 98M150 108l20-10" />
      </g>
    </svg>
  );
}

const CROWN = "M96 128 78 58l42 30 22-52 38 44 38-44 22 52 42-30-18 70z";

/** A pencil sketch of a crown, and the laser going round it. */
export function IdeaDrawing() {
  return (
    <svg viewBox="0 0 360 150" className={styles.drawing} aria-hidden="true">
      <path d={CROWN} className={styles.sketch} />
      <path d={CROWN} pathLength={1} className={styles.outline} />
      <path d="M96 140h168" className={styles.foot} pathLength={1} />
      <g className={styles.laser}>
        <path d="M0-9V9M-9 0H9M-5.5-5.5l11 11M5.5-5.5l-11 11" />
      </g>
    </svg>
  );
}

/** A ring dropping onto the stick that tells its size. */
export function SizeDrawing() {
  return (
    <svg viewBox="0 0 360 150" className={styles.drawing} aria-hidden="true">
      <path d="M151 142 170 12a10 4 0 0 1 20 0l19 130" />
      <path d="M140 149v-5a3 3 0 0 1 3-3h74a3 3 0 0 1 3 3v5" />
      <path d="M170 34q10 4 20 0M167 52q13 4 26 0M164.500 70q15.500 5 31 0M162 88q18 5 36 0M159 106q21 6 42 0M156.500 124q23.500 6 47 0" className={styles.marks} />
      <g className={styles.ring}>
        <path className={styles.cover} d="M154 96a26 8 0 0 0 52 0v-7a26 8 0 0 1-52 0z" />
        <path d="M154 89a26 8 0 0 0 52 0M154 96a26 8 0 0 0 52 0M154 89v7M206 89v7M154 89a26 8 0 0 1 7-5M206 89a26 8 0 0 0-7-5" />
        <path className={styles.cover} d="m180 105-13-14 6-7h14l6 7z" />
        <path d="m180 105-13-14 6-7h14l6 7zM167 91h26M173 84l3 7 4 14 4-14 3-7" />
      </g>
    </svg>
  );
}
