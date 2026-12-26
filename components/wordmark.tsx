import styles from "./wordmark.module.css";

/** The shop's lockup from its own logo: diamond, FANCY, JEWELERS. */
export function Wordmark({ large = false }: { large?: boolean }) {
  return (
    <span className={`${styles.mark} ${large ? styles.large : ""}`}>
      <svg viewBox="0 0 44 34" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12 11 2h22l9 10-20 20L2 12Zm0 0h40M11 2l5 10 6-10 6 10 5-10M16 12l6 20 6-20" />
      </svg>
      <span className={styles.words}>
        <span className={styles.fancy}>Fancy</span>{" "}
        <span className={styles.jewelers}>Jewelers</span>
      </span>
    </span>
  );
}
