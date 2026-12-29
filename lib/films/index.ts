/**
 * The animations made for the top of the home page. Only one of them plays there. The rest can
 * be watched and compared at /animations, which nothing links to and search engines are told to skip.
 *
 * This file is only words and timing, so any page can use it. What each one looks like is in
 * lib/films/<id>.ts, which is fetched when it is about to be shown.
 */
export const FILM_IDS = ["bench", "swarm", "light", "line", "bloom", "skyline", "molten", "parts", "pour", "letters", "liquid", "orbit", "dream"] as const;
export type FilmId = (typeof FILM_IDS)[number];

/** THE ONE ON THE HOME PAGE. Change this word to any id above, and the home page changes with it. */
export const HOME_FILM: FilmId = "dream";

/** A caption, and the stretch of the scroll it belongs to, where 0 is the top of the page and 1 is the end. */
export type Step = {
  from: number;
  to: number;
  title: string;
  text?: string;
  /** Sits higher up, for when something crosses the middle of the page. */
  high?: boolean;
  /** A word for this part of it. If each has one, they make a row to jump along, which also shows how far along you are. */
  mark?: string;
  /** Where that jumps to. Left out, it is just before the caption goes. */
  rest?: number;
};

export type Film = {
  id: FilmId | "story";
  name: string;
  /** Names the section for screen readers. */
  label: string;
  /** What it opens with. Left out, that is the motto and the buttons under it. */
  hero?: { title: string; text: string };
  /** How far it is scrolled, in screen heights: on a computer, and on a phone. */
  length: [number, number];
  /** How much of the scroll each part of it gets, next to the others. Left out, it is even. See lib/films/pace.ts. */
  pace?: readonly (readonly [number, number])[];
  cue: string;
  skip: string;
  /** When the headline and what is under it fade out, if not right away. */
  leave?: [number, number];
  /** When the headline parts to let something fall through, between its last word and the rest. */
  parts?: [number, number];
  steps: Step[];
  /** When the last words come in. */
  finale: number;
  /** While pieces hang from above the top of the page, from when to when. They fade out behind the words of the header. */
  strings?: [number, number];
  /** On a phone the words sit over the lower part of the picture, which fades out behind them. When that starts and ends. */
  veil?: [number, number];
  /** Shown instead where there is no 3D. The finished ring, unless this says otherwise. */
  photo?: string;
  /** Uses GSAP on the page as well: captions come in a line at a time, and the finished piece can be turned by dragging it. */
  gsap?: boolean;
  end: {
    title: string;
    text?: string;
    /** Which choices are offered. */
    cut: boolean;
    metal: boolean;
    /** A box to type a name in, which the animation then makes. */
    name?: boolean;
    /** A row of shapes to pick from, which it then makes. */
    shape?: boolean;
    /** {cut}, {metal}, {name} and {shape} are filled in with what is chosen: "emerald" and "white" here. */
    link: { label: string; href: string };
    /** And in words here: "emerald" and "white gold". */
    message: string;
  };
};

const ring: Film["end"] = {
  title: "Now make it yours.",
  cut: true,
  metal: true,
  link: { label: "See this ring", href: "/shop/{cut}-solitaire?metal={metal}&band=diamond" },
  message: "Hi Sam, I’m interested in the {cut} solitaire in {metal}, with diamonds on the band.",
};

export const films: Record<FilmId, Film> = {
  bench: {
    id: "bench",
    name: "The bench",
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
    label: "A thousand small diamonds becoming jewelry",
    length: [10.4, 9],
    cue: "Scroll to put them to work",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.125, to: 0.25, title: "About a thousand diamonds.", text: "None of them is wider than a grain of rice is long. Every one has been cut with the same faces as the big one in the middle." },
      { from: 0.335, to: 0.445, title: "In a row, they’re a tennis necklace.", text: "Each stone gets its own four prongs, linked to the next so the whole line can move." },
      { from: 0.53, to: 0.64, title: "Side by side, they’re a name.", text: "Fancy, Lily, Sam. Sam cuts the letters from gold and covers the face of them in stones." },
      { from: 0.725, to: 0.82, title: "Stood on end, they’re a crown.", text: "Sam makes small ones too, to sit on top of an initial." },
      { from: 0.835, to: 0.93, title: "And it only takes a few for a ring.", text: "They run up both sides of the band to where the big one goes." },
    ],
    finale: 0.945,
    end: ring,
  },
  light: {
    id: "light",
    name: "Inside a diamond",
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
      { from: 0.845, to: 0.932, title: "All of it goes into the ring.", text: "He still makes every piece himself, from start to finish." },
    ],
    finale: 0.95,
    end: ring,
  },
  bloom: {
    id: "bloom",
    name: "In bloom",
    label: "A gold flower opening and becoming a ring",
    length: [9.6, 8.4],
    cue: "Scroll to see it open",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.105, to: 0.2, title: "It starts as a bud.", text: "Every petal is cut from flat gold, then curved until it wraps around the ones inside." },
      { from: 0.24, to: 0.345, title: "Thirty-four petals.", text: "Each is turned 137.5 degrees from the last. Real flowers grow them that way, so no petal hides another." },
      { from: 0.38, to: 0.485, title: "Then the diamonds go in.", text: "A line of them runs up every petal, getting smaller toward the tip." },
      { from: 0.52, to: 0.62, title: "The big one goes in the middle.", text: "It sits on its own prongs, just above the petals, so it catches the light first." },
      { from: 0.67, to: 0.785, title: "And the stem is the ring.", text: "It goes once around the finger and comes back up under the flower." },
      { from: 0.82, to: 0.925, title: "Bring Sam an idea like this.", text: "A sketch, a screenshot or a sentence is enough to start." },
    ],
    finale: 0.942,
    photo: "/films/bloom-{metal}.webp",
    end: {
      title: "Have one made.",
      text: "This one is only a drawing for now. Sam can build it, or something nobody has thought of yet.",
      cut: false,
      metal: true,
      link: { label: "Design your own", href: "/custom?metal={metal}" },
      message: "Hi Sam, I saw the flower ring on your site. Could you make something like it in {metal}?",
    },
  },
  skyline: {
    id: "skyline",
    name: "The city",
    label: "The Detroit skyline becoming a ring",
    length: [10.8, 9.6],
    cue: "Scroll to watch night fall",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.105, to: 0.215, high: true, title: "This is Detroit, in gold.", text: "Each tower is made the way Sam makes a ring: sawn, filed, soldered and polished." },
      { from: 0.24, to: 0.35, high: true, title: "The windows are diamonds.", text: "They run up the walls in rows. The red light on top of the Penobscot Building is a ruby." },
      { from: 0.395, to: 0.495, high: true, title: "The bridge is a chain.", text: "A necklace and a bridge cable hang in almost the same curve, so real chain links do the job." },
      { from: 0.54, to: 0.645, high: true, title: "The moon is the big one.", text: "It has 57 faces, cut to catch whatever light there is and send it back." },
      { from: 0.7, to: 0.8, title: "Step back, and it’s a ring.", text: "The riverfront is a band of gold. It bends round until its two ends meet." },
      { from: 0.83, to: 0.928, title: "The Guardian Building holds the stone.", text: "Its prongs fold over the edge, the same as on any ring Sam makes." },
    ],
    finale: 0.945,
    photo: "/films/skyline-{metal}.webp",
    end: {
      title: "Have your city made.",
      text: "Detroit, Toronto, Beirut, or the street you grew up on. Send Sam a photo of it.",
      cut: false,
      metal: true,
      link: { label: "Design your own", href: "/custom?metal={metal}" },
      message: "Hi Sam, I saw the Detroit ring on your site. Could you make something like it in {metal}?",
    },
  },
  molten: {
    id: "molten",
    name: "Melted down",
    label: "Old gold being melted and made into a new ring",
    length: [10.6, 9.4],
    cue: "Scroll to melt it down",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.1, to: 0.195, title: "Everyone has some old gold.", text: "A broken chain. One earring. A ring that doesn’t fit anymore." },
      { from: 0.225, to: 0.345, title: "Heat makes it new.", text: "Pure gold melts at 1,948 degrees. After that it pours almost like water." },
      { from: 0.42, to: 0.565, title: "Then it’s poured.", text: "The mold already has the shape of the ring inside it. The gold has only seconds to fill every corner." },
      { from: 0.625, to: 0.735, title: "It cools from the outside in.", text: "Yellow, then orange, then red. Then it looks like gold again." },
      { from: 0.8, to: 0.928, title: "Same gold, new ring.", text: "Bring Sam whatever’s been sitting in the drawer, and ask what it could be." },
    ],
    finale: 0.945,
    end: ring,
  },
  parts: {
    id: "parts",
    name: "Every piece",
    label: "Every piece of a ring going together",
    length: [10.4, 9.2],
    cue: "Scroll to put it together",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.115, to: 0.205, title: "One ring, about 400 pieces.", text: "Here is every one of them, laid out before it goes together." },
      { from: 0.27, to: 0.385, title: "Nothing is glued.", text: "Gold is soldered to gold. The stones are held by metal bent over their edges." },
      { from: 0.42, to: 0.565, title: "The gold goes first.", text: "Two arches, the prongs and two thin rails are soldered on, one joint at a time." },
      { from: 0.6, to: 0.735, title: "Then the small diamonds.", text: "Each one drops into its own seat, and tiny beads of gold are pushed over to hold it." },
      { from: 0.775, to: 0.928, title: "The big one goes in last.", text: "Sam lowers it between the prongs and folds each one over the edge." },
    ],
    finale: 0.945,
    end: ring,
  },
  pour: {
    id: "pour",
    name: "One pour",
    label: "A gold chain being melted, poured and drawn into a pendant of the shop",
    length: [11.4, 10],
    cue: "Scroll to melt it down",
    skip: "Skip to the finished piece",
    leave: [0.086, 0.11],
    steps: [
      { from: 0.13, to: 0.208, title: "It starts as an old chain.", text: "Broken is fine. Tangled is fine. It’s only the gold that matters." },
      { from: 0.23, to: 0.34, title: "At 1,948 degrees, it lets go.", text: "That’s where pure gold melts. After that it runs almost like water." },
      { from: 0.43, to: 0.565, title: "Now it can be anything.", text: "Poured out, the same gold goes wherever it’s led. Here it’s drawing Sam’s shop on North Wayne Road." },
      { from: 0.59, to: 0.705, title: "All in one line.", text: "From the front step, up the wall and through the name on the roof, without stopping once." },
      { from: 0.765, to: 0.865, title: "Then the diamonds come back.", text: "One for every corner, a row for the name, and the big one goes in the window." },
      { from: 0.88, to: 0.932, title: "If you can draw it, Sam can make it.", text: "A sketch, a photo or a sentence is enough to start." },
    ],
    finale: 0.945,
    photo: "/films/pour-{metal}.webp",
    gsap: true,
    end: {
      title: "Have yours made.",
      text: "This one is Sam’s own shop. Yours could be your house, your dog or something your kid drew.",
      cut: false,
      metal: true,
      link: { label: "Draw your own", href: "/custom?start=drawing&metal={metal}" },
      message: "Hi Sam, I saw the pendant of your shop on your site. Could you make one from my own drawing in {metal}?",
    },
  },
  letters: {
    id: "letters",
    name: "Your name here",
    label: "A gold chain being melted and poured into a name",
    length: [11.4, 10],
    cue: "Scroll to melt it down",
    skip: "Skip to the finished name",
    steps: [
      { from: 0.105, to: 0.195, title: "The chain you never wear.", text: "It’s been sitting in a drawer for years. Here’s what it could be instead." },
      { from: 0.225, to: 0.335, title: "Melted, it has no shape at all.", text: "It isn’t a chain anymore. It’s just gold." },
      { from: 0.43, to: 0.575, title: "So give it a name.", text: "Poured in at one end, the gold finds its own way through every letter to the other." },
      { from: 0.61, to: 0.705, title: "It cools in seconds.", text: "Yellow, then orange, then red. Then it’s gold again, and it stays that way." },
      { from: 0.735, to: 0.83, title: "Then the stars come down.", text: "Each one is a diamond, and each one has its own place in the letters." },
      { from: 0.86, to: 0.932, title: "Now picture yours.", text: "Your name, your mom’s, your daughter’s. One heart and a rope chain, and it’s ready to wear." },
    ],
    finale: 0.945,
    photo: "/films/letters-{metal}.webp",
    gsap: true,
    end: {
      title: "What should it say?",
      cut: false,
      metal: true,
      name: true,
      link: { label: "See this pendant", href: "/shop/name-pendant?name={name}&metal={metal}" },
      message: "Hi Sam, I’d like a name pendant that says “{name}” in {metal}, set with diamonds.",
    },
  },
  liquid: {
    id: "liquid",
    name: "Liquid gold",
    label: "A gold bar melting and pouring from one shape into the next",
    length: [11.4, 10],
    cue: "Scroll to pour it out",
    skip: "Skip to the finished piece",
    steps: [
      { from: 0.085, to: 0.16, title: "Gold can start over.", text: "You can melt it down as many times as you like. It comes back as good as new every time." },
      { from: 0.195, to: 0.285, title: "It can be a word.", text: "Hand lettering works best, because every letter holds on to the next one." },
      { from: 0.435, to: 0.51, title: "Or a butterfly.", text: "For someone who can’t sit still." },
      { from: 0.65, to: 0.725, title: "Or a crown.", text: "For whoever really runs the house." },
      { from: 0.865, to: 0.93, title: "Or a heart.", text: "You already know who that’s for." },
    ],
    finale: 0.945,
    photo: "/films/liquid-{metal}.webp",
    gsap: true,
    end: {
      title: "Now you pick.",
      text: "Choose a shape, and the same gold turns into it.",
      cut: false,
      metal: true,
      shape: true,
      link: { label: "Make it your own", href: "/custom?piece=pendant&shape={shape}&stone=diamond&metal={metal}" },
      message: "Hi Sam, I’d like a pendant in {metal} with this shape: {shape}. Could you tell me more?",
    },
  },
  orbit: {
    id: "orbit",
    name: "In orbit",
    label: "A gold bar melting into a ball and being spun into a ring",
    length: [11.4, 10],
    cue: "Scroll to see it take off",
    skip: "Skip to the finished ring",
    steps: [
      { from: 0.13, to: 0.205, title: "Heat the end of a gold bar.", text: "It rolls itself up into a ball. Nobody has to shape it." },
      { from: 0.23, to: 0.345, title: "Liquid gold holds itself together.", text: "It pulls in from every side at once. That’s why a drop is round." },
      { from: 0.41, to: 0.525, title: "Then it stretches.", text: "A single ounce of gold can be drawn out into fifty miles of wire." },
      { from: 0.565, to: 0.715, title: "So let it write.", text: "Once around the finger, through every letter, and back to where it started." },
      { from: 0.765, to: 0.86, title: "The diamonds come in to land.", text: "A row of them follows the line. The big one sits inside the a." },
      { from: 0.885, to: 0.932, title: "Bring Sam a word like this one.", text: "A name, a nickname, or the thing you always say to each other." },
    ],
    finale: 0.945,
    photo: "/films/orbit-{metal}.webp",
    gsap: true,
    end: {
      title: "Have one made.",
      text: "This ring is only a drawing for now. Sam can build it, with any word you like on it.",
      cut: false,
      metal: true,
      link: { label: "Design your own", href: "/custom?metal={metal}" },
      message: "Hi Sam, I saw the ring on your site with “Fancy” written around it. Could you make one with another word, in {metal}?",
    },
  },
  dream: {
    id: "dream",
    name: "From one design to the next",
    label: "Old gold being melted and made into one design after another",
    length: [12.2, 10.6],
    // More of it while one thing turns into the next, and less while a piece hangs there to be looked at.
    pace: [
      [0, 1], [0.045, 1.05], [0.078, 1.5], [0.12, 1.4], [0.145, 0.95], [0.26, 0.95], [0.285, 0.75], [0.31, 1.2], [0.35, 1.45], [0.385, 1], [0.41, 0.8], [0.45, 0.85],
      [0.495, 1.25], [0.55, 1.15], [0.59, 0.95], [0.622, 1.6], [0.65, 1.15], [0.7, 0.95], [0.73, 0.75], [0.757, 0.9], [0.79, 1.1], [0.83, 0.95], [0.86, 0.9], [0.895, 1.3], [0.93, 1.1], [1, 0.95],
    ],
    cue: "Press the gold, or scroll",
    skip: "Skip to the end",
    leave: [0.068, 0.1],
    parts: [0.012, 0.044],
    strings: [0.3, 0.9],
    steps: [
      { from: 0.126, to: 0.198, mark: "Gold", title: "It starts as gold.", text: "A broken chain, one earring, a ring nobody wears. Gold doesn’t mind what it used to be." },
      { from: 0.212, to: 0.31, mark: "Melt", title: "At 1,948 degrees, it lets go.", text: "That’s where pure gold melts. After that, it can be anything." },
      { from: 0.38, to: 0.46, mark: "Necklace", title: "It can be a tennis necklace.", text: "A row of diamonds, each in its own setting, linked so the whole line can move." },
      { from: 0.532, to: 0.624, mark: "Flower", title: "Or a flower.", text: "Thirty-four petals with diamonds up the middle of each one, on a ring." },
      { from: 0.694, to: 0.762, mark: "Name", title: "Or your name.", text: "Yours, your mom’s or your daughter’s, written in gold and covered in diamonds." },
      { from: 0.814, to: 0.874, mark: "Your idea", title: "Or whatever you draw.", text: "A sketch, a photo or a sentence is enough to start." },
    ],
    finale: 0.95,
    gsap: true,
    end: {
      title: "Now it’s your turn to make your dream piece a reality.",
      cut: false,
      metal: true,
      link: { label: "Design your own", href: "/custom?metal={metal}" },
      message: "Hi Sam, I have an idea for a piece in {metal}. Could you help me make it?",
    },
  },
};

/** The one on the page about Sam. It isn't one of the choices for the home page. */
export const story: Film = {
  id: "story",
  name: "Our story",
  label: "Sam’s life, drawn in one gold line",
  hero: { title: "Our story.", text: "Sam Alajajian’s life in one line of gold, from Lebanon to Westland, Michigan." },
  length: [12, 10.6],
  // More of it on the way from one place to the next, and while night falls and the river bends.
  pace: [
    [0, 1], [0.03, 0.9], [0.065, 1.25], [0.095, 1], [0.13, 0.95], [0.17, 0.85], [0.2, 1.4], [0.225, 1], [0.28, 0.9], [0.305, 0.9], [0.328, 1.4], [0.355, 1], [0.42, 0.85], [0.445, 0.85],
    [0.47, 1.4], [0.5, 1], [0.545, 0.85], [0.565, 1.05], [0.585, 1.5], [0.61, 1.15], [0.66, 0.95], [0.69, 0.9], [0.722, 1.4], [0.75, 1], [0.77, 1.1], [0.8, 1.7], [0.83, 1.3], [0.86, 1],
    [0.895, 1.75], [0.93, 1.3], [0.955, 1], [1, 0.85],
  ],
  cue: "Scroll to follow the line",
  skip: "Skip to the end",
  steps: [
    { from: 0.088, to: 0.19, mark: "Lebanon", title: "Sam started working at twelve.", text: "In Lebanon, he walked two miles every day as a jewelry apprentice, to help support his family." },
    { from: 0.218, to: 0.316, mark: "Toronto", title: "Then ten years in Toronto.", text: "He came as a refugee of war, and got crafty enough to make thousands of pieces of his own." },
    { from: 0.35, to: 0.455, mark: "Detroit", title: "Love brought him to Detroit.", text: "His father-in-law was a jeweler too, and the two of them ran the family store together until Sam eventually took it over." },
    { from: 0.484, to: 0.58, mark: "Southfield", title: "Then 33 years in Southfield.", text: "Fancy Jewelers was in the Advance Building until a fire in March of 2026 forced a relocation." },
    { from: 0.616, to: 0.713, mark: "Westland", title: "So we built another one.", text: "We fixed up a place in Westland, Sam set up his workbench again, and opened the doors to the amazing community here." },
    { from: 0.816, to: 0.934, mark: "The ring", rest: 1, high: true, title: "Every story begins somewhere." },
  ],
  finale: 0.958,
  photo: "/films/skyline-yellow.webp",
  gsap: true,
  end: {
    title: "Now make your story known with jewelry.",
    cut: false,
    metal: false,
    link: { label: "Start designing", href: "/custom?metal=yellow" },
    message: "Hi Sam, I read your story. I’d like a piece of jewelry that tells mine.",
  },
};
