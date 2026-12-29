import { MOTIF_OUTLINE, type Motif } from "@/lib/custom/motifs";

export function MotifIcon({ motif, size = 30 }: { motif: Motif; size?: number }) {
  const { d, line, back } = MOTIF_OUTLINE[motif];
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {line ? (
        <path d={d} fill="none" stroke="currentColor" strokeWidth={line} strokeLinejoin="round" />
      ) : (
        <path d={d} fill="currentColor" fillRule={back ? "evenodd" : "nonzero"} />
      )}
    </svg>
  );
}
