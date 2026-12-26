/**
 * The animations made for the top of the home page. Only one of them plays there. The rest can
 * be watched and compared at /animations, which nothing links to and search engines are told to skip.
 *
 * This file is only words and timing, so any page can use it. What each one looks like is in
 * lib/films/<id>.ts, which is fetched when it is about to be shown.
 */
export const FILM_IDS = ["bench", "swarm", "light", "line"] as const;
export type FilmId = (typeof FILM_IDS)[number];

/** THE ONE ON THE HOME PAGE. Change this word to any id above, and the home page changes with it. */
export const HOME_FILM: FilmId = "bench";

/** A caption, and the stretch of the scroll it belongs to, where 0 is the top of the page and 1 is the end. */
export type Step = {
  from: number;
  to: number;
  title: string;
  text: string;
  /** Sits higher up, for when something crosses the middle of the page. */
  high?: boolean;
};

export type Film = {
  id: FilmId;
  name: string;
  /** What happens in it, for the page where they are compared. */
  idea: string;
  /** Names the section for screen readers. */
  label: string;
  /** How far it is scrolled, in screen heights: on a computer, and on a phone. */
  length: [number, number];
  cue: string;
  skip: string;
  steps: Step[];
  /** When the last words come in. */
  finale: number;
  /** On a phone the words sit over the lower part of the picture, which fades out behind them. When that starts and ends. */
  veil?: [number, number];
  /** Shown instead where there is no 3D. The finished ring, unless this says otherwise. */
  photo?: string;
  end: {
    title: string;
    text?: string;
    /** Which choices are offered. */
    cut: boolean;
    metal: boolean;
    /** {cut} and {metal} are filled in with what is chosen. */
    link: { label: string; href: string };
    message: string;
  };
};

const ring: Film["end"] = {
  title: "Now make it yours.",
  cut: true,
  metal: true,
  link: { label: "See this ring", href: "/shop/{cut}-solitaire?metal={metal}&band=diamond" },
  message: "Hi Sam, I’m interested in a {cut} solitaire in {metal} gold with diamonds on the band.",
};

export const films: Record<FilmId, Film> = {
  bench: {
    id: "bench",
    name: "The bench",
    idea: "A straight bar of gold is bent, soldered and polished into a ring while its diamond is cut from the rough.",
    label: "How a ring is made",
    length: [10.8, 9],
    cue: "Scroll to see a ring made",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.055, to: 0.19, high: true, title: "Sam starts with a straight bar of gold.", text: "He bends it around until the two ends meet." },
      { from: 0.2, to: 0.335, title: "Heat joins the ends.", text: "When the seam is solid, he files the band to shape and polishes it until it’s bright." },
      { from: 0.35, to: 0.44, title: "A diamond starts out rough.", text: "First the crystal is sawn. The piece that comes off isn’t wasted. It becomes the small stones." },
      { from: 0.445, to: 0.56, title: "Then it gets smaller, and brighter.", text: "It’s ground one flat face at a time. By the end more than half the crystal is gone, and what’s left throws the light back out." },
      { from: 0.575, to: 0.66, title: "Next comes the setting.", text: "Two arches lift it off the band. The prongs start out open, so the big stone has room to drop in." },
      { from: 0.67, to: 0.785, title: "The small diamonds go in one by one.", text: "Each has its own seat, and tiny beads of gold to hold it down." },
      { from: 0.795, to: 0.92, title: "The big one goes in last.", text: "Sam lowers it into place and folds each prong over the edge." },
    ],
    finale: 0.945,
    veil: [0.19, 0.23],
    end: ring,
  },
  swarm: {
    id: "swarm",
    name: "A thousand diamonds",
    idea: "A swirl of small diamonds gathers into one piece after another: a necklace, a name, a crown, then a ring.",
    label: "A thousand small diamonds becoming jewelry",
    length: [10.4, 9],
    cue: "Scroll to put them to work",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.125, to: 0.25, title: "About a thousand diamonds.", text: "None of them is wider than a grain of rice is long. Every one has been cut with the same faces as the big one in the middle." },
      { from: 0.335, to: 0.445, title: "In a row, they’re a tennis necklace.", text: "Each stone gets its own four prongs, linked to the next so the whole line can move." },
      { from: 0.53, to: 0.64, title: "Side by side, they’re a name.", text: "Fancy, Lily, Sam. Sam cuts the letters from gold and covers the face of them in stones." },
      { from: 0.725, to: 0.82, title: "Stood on end, they’re a crown.", text: "Sam has put one on top of plenty of initials." },
      { from: 0.835, to: 0.93, title: "And it only takes a few for a ring.", text: "They run up both sides of the band to where the big one goes." },
    ],
    finale: 0.945,
    end: ring,
  },
  light: {
    id: "light",
    name: "Inside a diamond",
    idea: "The lights go down and one ray of light goes into a diamond. You follow it in, watch it bounce, and come out with the colors.",
    label: "A ray of light going through a diamond",
    length: [10, 8.6],
    cue: "Scroll to turn down the lights",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.1, to: 0.215, title: "A diamond makes no light of its own.", text: "All of its sparkle comes from the room around it. So turn the lights down, and let in a single ray." },
      { from: 0.23, to: 0.325, title: "Now follow it in.", text: "The whole trip takes less than a billionth of a second. This is it slowed down." },
      { from: 0.36, to: 0.465, title: "Going in, light slows to less than half its speed.", text: "That’s what bends it. And every color in it bends by a slightly different amount." },
      { from: 0.485, to: 0.615, title: "Underneath, every face is a mirror.", text: "If the angles are right, the light can’t get out down there. It bounces from face to face until it’s heading back up." },
      { from: 0.678, to: 0.768, title: "It comes back out as color.", text: "Jewelers call that fire. Cut too deep or too flat, a diamond leaks light out of the bottom and loses it." },
      { from: 0.835, to: 0.932, title: "That’s why Sam sets it up high.", text: "The arches lift the stone off the band, so light can get in from every side." },
    ],
    finale: 0.945,
    veil: [0.1, 0.13],
    end: ring,
  },
  line: {
    id: "line",
    name: "One line",
    idea: "A diamond draws Sam’s life in a single gold wire, from Lebanon to Westland. Then the wire winds itself up into a ring.",
    label: "Sam’s story, drawn in one gold wire",
    length: [10.6, 9.4],
    cue: "Scroll to follow the line",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.115, to: 0.21, title: "Sam started at twelve.", text: "In Lebanon he walked two miles to work every day as a jewelry apprentice, to help support his family." },
      { from: 0.265, to: 0.355, title: "Then ten years in Toronto.", text: "He came as a refugee of the war, and got good enough to make thousands of pieces of his own." },
      { from: 0.41, to: 0.505, title: "Love brought him to Detroit.", text: "His father-in-law was a jeweler too, and the two of them ran the family store together." },
      { from: 0.55, to: 0.635, title: "Then a fire took the shop.", text: "It had been in the same building for 33 years." },
      { from: 0.69, to: 0.77, title: "So he built another one.", text: "He fixed up a place on North Wayne Road in Westland, set up his bench again and opened the doors." },
      { from: 0.845, to: 0.932, title: "All of it goes into the ring.", text: "It’s all still done by hand, by the same person." },
    ],
    finale: 0.95,
    end: ring,
  },
} as Record<FilmId, Film>;
