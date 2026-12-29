"use client";

import Link from "next/link";
import { startTransition, useEffect, useId, useMemo, useRef, useState } from "react";
import { MetalPicker, CutPicker } from "@/components/pickers";
import { PieceViewer, type PieceHandle } from "@/components/piece-viewer";
import { RingSizer } from "@/components/ring-sizer";
import { Segments } from "@/components/segments";
import { Entry } from "@/components/name-fields";
import { FILES_ONLY } from "@/lib/base";
import { RING_SIZE } from "@/lib/catalog";
import { BLANK, isBlank, lighten, packArt, unpackArt, type Art } from "@/lib/custom/art";
import {
  CARAT_LABEL, CARATS, describeDesign, designFromQuery, essence, FIRST, inTheCase, partsOf, PIECE_LABEL, PIECES, sizesFor,
  suits, type Design,
} from "@/lib/custom/design";
import { setDraft, useDraft } from "@/lib/custom/draft";
import { readIdea, type Reading } from "@/lib/custom/read";
import type { Picture } from "@/lib/custom/trace";
import { isMetal } from "@/lib/jewel/metals";
import { SAMPLE_LETTER, SAMPLE_NAME } from "@/lib/jewel/names";
import { AskSam } from "./ask-sam";
import styles from "./custom-studio.module.css";
import { ShapePicker, StonePicker } from "./design-pickers";
import { DrawingPad } from "./drawing-pad";
import { PictureDrop } from "./picture-drop";

type Start = "words" | "drawing" | "picture";

const IDEAS = [
  "“Lily” in script, all diamonds",
  "A crescent moon in white gold",
  "Emerald-cut emerald ring with diamonds on the band",
  "Ruby heart earrings",
];

/** Asks the server to read a description. If it can't be reached, the built-in reader does it here instead. */
async function interpret(words: string, design: Design): Promise<Reading> {
  if (FILES_ONLY) return readIdea(words, design);
  try {
    const answer = await fetch("/api/idea", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ words, design }),
      signal: AbortSignal.timeout(20_000),
    });
    if (answer.ok) return (await answer.json()) as Reading;
  } catch {
    // Offline or timed out.
  }
  return readIdea(words, design);
}

/** Design something from scratch: say it, draw it or upload it, adjust it, then send it to Sam. */
export function CustomStudio({ heading: Heading = "h2", fromLink = false }: { heading?: "h1" | "h2"; fromLink?: boolean }) {
  const design = useDraft();
  const id = useId();
  const viewer = useRef<PieceHandle>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState<Start>("words");
  const [closeUp, setCloseUp] = useState(false);
  const [flat, setFlat] = useState(false);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState<Reading | null>(null);
  const [picture, setPicture] = useState<Picture | null>(null);

  // A link can open a design, or only a metal or one of the ways to start. Then it gets out of the way.
  useEffect(() => {
    if (!fromLink || !window.location.search) return;
    const query = new URLSearchParams(window.location.search);
    const metal = query.get("metal");
    if (query.has("piece")) setDraft(designFromQuery(query));
    else if (isMetal(metal)) setDraft({ metal });
    if (query.get("start") === "drawing") startTransition(() => setStart("drawing"));
    window.history.replaceState(null, "", window.location.pathname);
  }, [fromLink]);

  // An empty pad is not part of the design, but it still has its settings: mirrored, filled in.
  const [emptyPad, setEmptyPad] = useState(BLANK);
  const art = useMemo(() => unpackArt(design.art) ?? emptyPad, [design.art, emptyPad]);
  // The metal is left out of the design itself, so that changing it flows across the piece instead of making a new one.
  const look = useMemo(() => ({ metal: design.metal, text: design.text, design: { ...essence(design), size: "", metal: FIRST.metal } }), [design]);
  const parts = partsOf(design);
  const sizes = sizesFor(design.piece);
  const description = describeDesign(design);
  const shop = inTheCase(design);

  const change = (next: Partial<Design>) => {
    setDraft(next);
    setReading(null);
  };

  const showStage = () => {
    // On a phone the preview may have scrolled away; bring it back so the change can be seen.
    const box = stage.current?.getBoundingClientRect();
    if (box && (box.bottom < 140 || box.top > window.innerHeight - 140)) stage.current?.scrollIntoView({ block: "start" });
  };

  const make = async (idea: string) => {
    const said = idea.trim();
    if (!said || busy) return;
    setBusy(true);
    const result = await interpret(said, design);
    setBusy(false);
    setReading(result);
    if (result.heard.length || result.noted.length) {
      setDraft(result.design);
      setWords("");
      showStage();
    }
  };

  const setArt = (next: Art) => {
    if (isBlank(next)) {
      setEmptyPad(next);
      setDraft({ art: "", shape: design.shape === "drawing" ? "heart" : design.shape });
      return;
    }
    const wearable = design.piece === "earrings" ? "earrings" : "pendant";
    setDraft({ art: packArt(lighten(next)), shape: "drawing", piece: wearable });
    setReading(null);
  };

  const understood = reading && (reading.heard.length > 0 || reading.noted.length > 0);

  return (
    <section id="custom" className={styles.studio} data-page={fromLink || undefined} aria-labelledby={`${id}-title`}>
      <div className={styles.panel}>
        <Heading id={`${id}-title`}>Customize your own piece.</Heading>
        <p className={styles.lede}>
          Describe it, draw it or upload a picture, and watch it turn to gold. When you like it, send it to Sam and he’ll price it.
        </p>

        <div className={styles.start}>
          <Segments
            legend="Start with"
            value={start}
            onChange={setStart}
            options={[
              { value: "words", label: "Words" },
              { value: "drawing", label: "A drawing" },
              { value: "picture", label: "A picture" },
            ]}
          />

          {start === "words" && (
            <form
              className={styles.words}
              onSubmit={(e) => {
                e.preventDefault();
                make(words);
              }}
            >
              <label htmlFor={`${id}-idea`}>{understood ? "What would you change?" : "Say it the way you’d say it to Sam"}</label>
              <textarea
                id={`${id}-idea`}
                rows={2}
                maxLength={400}
                value={words}
                onChange={(e) => setWords(e.target.value)}
                placeholder={understood ? "Make it rose gold" : "An oval ring in rose gold with small diamonds on the band"}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  make(words);
                }}
              />
              <button type="submit" className="button" disabled={busy || !words.trim()}>
                {busy ? "Making it…" : "Make it"}
              </button>
              <div aria-live="polite" className={styles.reply}>
                {reading && (
                  <>
                    {understood && (
                      <p>
                        {reading.heard.length > 0 && <>Got it: {reading.heard.join(", ")}. </>}
                        {reading.noted.length > 0 && <>Sam will also see: {reading.noted.join("; ")}.</>}
                      </p>
                    )}
                    {reading.unknown && (
                      <p>
                        There’s no {reading.unknown} among the ready-made shapes.{" "}
                        <button type="button" onClick={() => setStart("drawing")}>
                          Draw one
                        </button>{" "}
                        or{" "}
                        <button type="button" onClick={() => setStart("picture")}>
                          upload a picture
                        </button>
                        , and it will be cast from that.
                      </p>
                    )}
                    {!understood && !reading.unknown && (
                      <p>That didn’t mention a piece, a stone or a metal the preview knows. Name one, like a ring or a pendant, or draw it instead.</p>
                    )}
                  </>
                )}
              </div>
              {!reading && (
                <ul className={styles.ideas} aria-label="Ideas to try">
                  {IDEAS.map((idea) => (
                    <li key={idea}>
                      <button type="button" onClick={() => make(idea)} disabled={busy}>
                        {idea}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </form>
          )}
          {start === "drawing" && <DrawingPad art={art} onChange={setArt} />}
          {start === "picture" && <PictureDrop picture={picture} art={art} onPicture={setPicture} onArt={setArt} />}
        </div>

        <div className={styles.choices}>
          <Segments
            legend="Piece"
            value={design.piece}
            onChange={(piece) => change({ piece, shape: suits(piece, design.shape) ? design.shape : piece === "earrings" ? "stone" : "heart" })}
            options={PIECES.map((value) => ({ value, label: PIECE_LABEL[value] }))}
          />
          {parts.includes("shape") && (
            <ShapePicker piece={design.piece} value={design.shape} onChange={(shape) => change({ shape })} drawn={Boolean(design.art)} />
          )}
          {parts.includes("text") && (
            <Entry
              label={design.shape === "letter" ? "Type a letter" : "Type a name"}
              value={design.shape === "letter" ? (Array.from(design.text)[0] ?? "") : design.text}
              onChange={(text) => change({ text })}
              placeholder={design.shape === "letter" ? SAMPLE_LETTER : SAMPLE_NAME}
              limit={design.shape === "letter" ? 1 : undefined}
            />
          )}
          {parts.includes("lettering") && (
            <Segments
              legend="Lettering"
              value={design.lettering}
              onChange={(lettering) => change({ lettering })}
              options={[
                { value: "script", label: "Script" },
                { value: "block", label: "Block" },
              ]}
            />
          )}
          {parts.includes("cut") && <CutPicker className={styles.group} value={design.cut} onChange={(cut) => change({ cut })} />}
          {parts.includes("finish") && (
            <Segments
              legend="Finish"
              value={design.finish}
              onChange={(finish) => change({ finish })}
              options={[
                { value: "diamonds", label: "Set with stones" },
                { value: "polished", label: "Polished" },
              ]}
            />
          )}
          {parts.includes("stone") && <StonePicker value={design.stone} onChange={(stone) => change({ stone })} />}
          {parts.includes("carat") && (
            <Segments
              legend="Carats, roughly"
              value={design.carat}
              onChange={(carat) => change({ carat })}
              options={CARATS.map((value) => ({ value, label: CARAT_LABEL[value] }))}
            />
          )}
          {parts.includes("halo") && (
            <Segments
              legend="Around the stone"
              value={design.halo ? "halo" : "none"}
              onChange={(value) => change({ halo: value === "halo" })}
              options={[
                { value: "none", label: "Nothing" },
                { value: "halo", label: "A halo of diamonds" },
              ]}
            />
          )}
          {parts.includes("band") && (
            <Segments
              legend="Band"
              value={design.band}
              onChange={(band) => change({ band })}
              options={[
                { value: "plain", label: "Plain" },
                { value: "diamond", label: "Set with diamonds" },
              ]}
            />
          )}
          <MetalPicker className={styles.group} value={design.metal} onChange={(metal) => change({ metal })} />
          {sizes && (
            <div className={styles.size}>
              <label htmlFor={`${id}-size`}>{sizes.label}</label>
              <select id={`${id}-size`} value={design.size || "Not sure yet"} onChange={(e) => setDraft({ size: e.target.value === "Not sure yet" ? "" : e.target.value })}>
                {!sizes.values.includes("Not sure yet") && <option>Not sure yet</option>}
                {sizes.values.map((value) => (
                  <option key={value}>{value}</option>
                ))}
              </select>
              {sizes.label === RING_SIZE.label && <RingSizer values={RING_SIZE.values} onPick={(size) => setDraft({ size })} />}
            </div>
          )}
        </div>

        <AskSam
          heading={Heading === "h1" ? "h2" : "h3"}
          design={design}
          description={description}
          noted={reading?.noted}
          budget={reading?.budget}
          picture={picture?.preview}
          snapshot={() => viewer.current?.snapshot() ?? null}
        />
        {shop && (
          <p className={styles.case}>
            This one is already in the case. <Link href={shop}>See sizes and price</Link>
          </p>
        )}
      </div>

      <div ref={stage} className={styles.stage}>
        <PieceViewer
          className={styles.viewer}
          handle={viewer}
          entrance
          closeUp={closeUp}
          look={look}
          label={`Preview: ${description}`}
          words={description}
          onFlat={setFlat}
        />
        <div className={styles.foot} hidden={flat}>
          <div className={styles.views}>
            <button type="button" className="rule" onClick={() => setCloseUp(false)} aria-pressed={!closeUp}>
              Whole piece
            </button>
            <button type="button" className="rule" onClick={() => setCloseUp(true)} aria-pressed={closeUp}>
              Close up
            </button>
            <span>Drag to turn</span>
          </div>
          <p className={styles.caption} aria-live="polite">
            {description}
          </p>
        </div>
      </div>
    </section>
  );
}
