import { asset } from "@/lib/base";
import type { Cut } from "@/lib/jewel/cuts";
import { CUT_RATIO } from "@/lib/jewel/shapes";

/** A cut drawn from above. `size` is the height it would have if it were round. */
export function Facets({ cut, size, className }: { cut: Cut; size: number; className?: string }) {
  // Keep every cut's area about equal, so long stones do not look small beside round ones.
  const width = Math.round(size / Math.sqrt(CUT_RATIO[cut]) * 1.06);
  const height = Math.round(width * ((CUT_RATIO[cut] + 0.05) / 1.05));
  // Line weight is set in the drawing's own units, so `--weight` can be given in pixels.
  const unit = (2.1 / width).toFixed(5);
  return (
    <svg
      width={width}
      height={height}
      stroke="currentColor"
      fill="none"
      className={className}
      style={{ strokeWidth: `calc(var(--weight, 1) * ${unit})` }}
      aria-hidden="true"
    >
      <use href={asset(`/cuts.svg#${cut}`)} />
    </svg>
  );
}
