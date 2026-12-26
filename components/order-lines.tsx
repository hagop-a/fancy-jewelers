import { cents, type Placed, type Totals as Amounts } from "@/lib/order";
import styles from "./order-lines.module.css";

/** Subtotal, shipping, tax and total. Anything that doesn't apply is left out. */
export function Totals({ totals, shipping, tax }: { totals: Amounts; shipping: boolean; tax: string | null }) {
  return (
    <dl className={styles.totals}>
      <div>
        <dt>Subtotal</dt>
        <dd>{cents(totals.subtotal)}</dd>
      </div>
      <div>
        <dt>{shipping ? "Insured shipping" : "Pickup"}</dt>
        <dd>{shipping ? cents(totals.shipping) : "Free"}</dd>
      </div>
      {tax && (
        <div>
          <dt>{tax}</dt>
          <dd>{cents(totals.tax)}</dd>
        </div>
      )}
      <div className={styles.total}>
        <dt>Total</dt>
        <dd>{cents(totals.total)}</dd>
      </div>
    </dl>
  );
}

/** An order that has been placed, written out in full. */
export function OrderLines({ placed }: { placed: Placed }) {
  return (
    <div className={styles.lines}>
      <ul>
        {placed.lines.map((line, i) => (
          <li key={i}>
            <span>
              <strong>
                {line.quantity > 1 && `${line.quantity} × `}
                {line.name}
              </strong>
              <span>{line.detail}</span>
            </span>
            <span>{cents(line.amount)}</span>
          </li>
        ))}
      </ul>
      <Totals totals={placed.totals} shipping={placed.delivery === "ship"} tax={placed.totals.tax ? "Sales tax" : null} />
    </div>
  );
}
