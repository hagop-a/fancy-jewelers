import { checkDesign, type Design } from "@/lib/custom/design";
import { lettering, loadLettering } from "@/lib/fonts";
import { buildDesign } from "./custom";
import type { Metal } from "./metals";
import type { NameStyle } from "./names";
import { buildPiece, namePendant, type Piece, type Pose } from "./pieces";
import { PieceSet } from "./set";
import { Stage } from "./stage";

export type Shot = { piece: string; metal: Metal; view: "front" | "side"; text?: string; style?: NameStyle; iced?: boolean; band?: "plain" | "diamond"; pose?: Partial<Pose>; design?: Partial<Design>; arrive?: number };

/** Development only: photographs a piece at high quality on a transparent background. */
export function createBooth(host: HTMLElement) {
  const stage = new Stage(host, { maxPixelRatio: 2, preserve: true });
  const photograph = async (shot: Shot) => {
    await loadLettering(shot.text);
    const options = { metal: shot.metal, samples: 4 as const, fonts: lettering, text: shot.text, band: shot.band };
    const piece: Piece | null = shot.design
      ? buildDesign(checkDesign({ metal: shot.metal, ...shot.design }), options)
      : shot.piece === "name-pendant"
        ? namePendant({ ...options, style: shot.style, iced: shot.iced })
        : buildPiece(shot.piece, options);
    if (!piece) throw new Error(`No piece called ${shot.piece}`);
    if (shot.arrive !== undefined) piece.arrive(shot.arrive);
    const set = new PieceSet(stage, piece);
    set.place();
    set.frame({ ...piece[shot.view], ...shot.pose });
    set.render();
    const url = stage.canvas.toDataURL("image/png");
    set.dispose();
    return url;
  };
  const dispose = () => {
    stage.release();
    stage.dispose();
  };
  return { photograph, dispose };
}
