"use client";

import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { METAL_LABEL, type Metal } from "@/lib/catalog";
import { describeName, SAMPLE_NAME } from "@/lib/jewel/names";
import { DesignChoices, Entry, type NameDesign } from "./name-fields";
import styles from "./name-maker.module.css";
import { MetalPicker } from "./pickers";
import { PieceViewer } from "./piece-viewer";
import { TextSam } from "./text-sam";

/** Home page section: type a name, see it hanging from a chain. A short version of the customization page, with the way there. */
export function NameMaker() {
  const [design, setDesign] = useState<NameDesign>({ name: "", lettering: "script", finish: "diamonds" });
  const [metal, setMetal] = useState<Metal>("yellow");
  const name = design.name.trim();
  const shown = useDeferredValue(name || SAMPLE_NAME);
  const gold = METAL_LABEL[metal].toLowerCase();
  const query = new URLSearchParams({ name, lettering: design.lettering, finish: design.finish, metal });
  // Whatever has been typed goes along. With nothing typed, the page opens on what the visitor last had there.
  const same = new URLSearchParams({ piece: "pendant", shape: "name", text: name, lettering: design.lettering, finish: design.finish, stone: "diamond", metal });

  return (
    <section className={styles.maker} aria-labelledby="maker-title">
      <PieceViewer
        className={styles.stage}
        entrance
        look={{ slug: "name-pendant", metal, text: shown, style: design.lettering, iced: design.finish === "diamonds" }}
        label={`Preview of a ${gold} name pendant: ${describeName(shown, design.lettering, design.finish)}`}
        words={`${METAL_LABEL[metal]} name pendant, ${describeName(shown, design.lettering, design.finish)}`}
      />
      <div className={styles.panel}>
        <h2 id="maker-title">Put a name on it.</h2>
        <div className={styles.options}>
          <Entry label="Type a name" value={design.name} onChange={(value) => setDesign({ ...design, name: value })} placeholder={SAMPLE_NAME} />
          <DesignChoices design={design} onChange={setDesign} />
          <MetalPicker className={styles.metal} value={metal} onChange={setMetal} />
        </div>
        <div className={styles.actions}>
          <TextSam
            message={`Hi Sam, how much would a ${gold} name pendant be?${name ? ` ${describeName(name, design.lettering, design.finish)}.` : ""}`}
            className="button"
          >
            Text this to Sam
          </TextSam>
          <Link href={`/shop/name-pendant?${query}`} className="button quiet">
            Sizes and price
          </Link>
        </div>
        <Link href={name ? `/custom?${same}` : "/custom"} className={styles.more}>
          Customize more here
        </Link>
      </div>
    </section>
  );
}
