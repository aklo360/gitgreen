// What each mode draws: a function from a cell (x = week, y = weekday, Sunday = 0) to a green, 1 (lightest) to 4
// (brightest). Pure, so the CLI and any preview can share it.

export const MODES = ["text", "max", "gradient", "wave", "stripes", "checker", "random", "pulse",
  "flowers", "smileys", "hearts", "stars", "diamonds", "mix", "arcade", "aliens", "pong", "gliders", "life"] as const;
export type Mode = (typeof MODES)[number];
export const MODE_NOTES: Record<Mode, string> = {
  text: "your word in the brightest green on a light-green year (A-Z, 0-9, space; up to 8 characters)",
  max: "every day in the brightest green",
  gradient: "light to bright, left to right",
  wave: "diagonal waves through the four greens",
  stripes: "diagonal stripes stepping through the four greens",
  checker: "a checkerboard of bright and light days",
  random: "every day a random green (--seed N for another draw)",
  pulse: "a heartbeat line across the year",
  flowers: "a row of little flowers",
  smileys: "a row of smiley faces",
  hearts: "a row of hearts",
  stars: "a row of stars",
  diamonds: "a row of diamonds, bright at the edges",
  mix: "flowers, smileys, hearts, stars and diamonds, side by side",
  arcade: "8-bit sprites: a robot, a rocket, a cat, a coin, a key and a crown",
  aliens: "a fleet of 8-bit aliens: a cyclops, a saucer and a bug",
  pong: "a frame of Pong: two paddles, the net and a ball with its trail",
  gliders: "Game of Life gliders and spaceships (the glider is the hacker emblem)",
  life: "real Game of Life: a random start (--seed N) run for --gen generations (default 10)",
};

// ---- a 5x7 pixel font, one string per row
const FONT: Record<string, string[]> = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"], B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."], D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"], F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"], H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."], J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"], L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"], N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"], R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."], T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."], V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."], X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."], Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."], "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"], "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."], "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."], "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."], "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": ["...", "...", "...", "...", "...", "...", "..."],
};
// a letter open on its right (L, F, T, J: one square or none in its last column) sits a square closer to the next
const openRight = (g: string[]) => g.filter((line) => line.at(-1) === "#").length <= 1;
function bitmap(s: string, gap: number): boolean[][] {
  const rows: boolean[][] = Array.from({ length: 7 }, () => []);
  const chars = [...s];
  chars.forEach((ch, i) => {
    const g = FONT[ch];
    if (!g) throw new Error(`no glyph for "${ch}": use A-Z, 0-9 and spaces`);
    const prev = FONT[chars[i - 1]];
    const kern = prev && ch !== " " && chars[i - 1] !== " " && openRight(prev) ? 1 : 0;
    if (i) rows.forEach((r) => r.push(...Array(Math.max(1, gap - kern)).fill(false)));
    g.forEach((line, y) => rows[y].push(...[...line].map((c) => c === "#")));
  });
  return rows;
}

// ---- little pictures, 7 rows tall; "." is the light background, 2-4 are greens
const SPRITES: Record<string, string[]> = {
  flower: [".4.4.", "44244", ".4.4.", "..3..", "3.3.3", ".333.", "..3.."],
  smiley: ["..444..", ".44444.", "4414144", "4444444", "4144414", ".41114.", "..444.."],
  heart: [".......", ".44.44.", "4444444", "4444444", ".44444.", "..444..", "...4..."],
  star: ["...4...", "..444..", "4444444", ".44444.", "..444..", ".44.44.", ".4...4."],
  diamond: ["...4...", "..434..", ".43234.", "4321234", ".43234.", "..434..", "...4..."],
  robot: ["...4...", ".44444.", ".41414.", ".44444.", "..333..", ".33333.", ".3...3."],
  rocket: ["..4..", ".444.", ".424.", ".444.", "44444", "4.3.4", "..3.."],
  cat: ["4.....4", "44...44", "4444444", "4414144", "4444444", "4441444", ".44444."],
  coin: [".444.", "42324", "42324", "42324", "42324", "42324", ".444."],
  key: [".444.", "4...4", ".444.", "..4..", "..44.", "..4..", "..44."],
  crown: [".......", "4..4..4", "44.4.44", "4444444", "4344434", "4444444", "......."],
  cyclops: ["..444..", ".44444.", "4411144", "4413144", "4411144", ".44444.", "4.4.4.4"],
  saucer: [".......", "..444..", ".43334.", "4444444", "4242424", ".44444.", "..3.3.."],
  bug: ["4.....4", ".4...4.", "..444..", ".41414.", ".44444.", "..4.4..", ".4...4."],
  glider: ["...", "...", ".4.", "..4", "444", "...", "..."],
  lwss: [".....", ".4..4", "4....", "4...4", "4444.", ".....", "....."],
};
const ROWS: Partial<Record<Mode, string[]>> = {
  flowers: ["flower"], smileys: ["smiley"], hearts: ["heart"], stars: ["star"], diamonds: ["diamond"],
  mix: ["flower", "smiley", "heart", "star", "diamond"],
  arcade: ["robot", "rocket", "cat", "coin", "key", "crown"],
  aliens: ["cyclops", "saucer", "bug"],
  gliders: ["glider", "lwss"],
};
type Draw = (x: number, y: number) => number;
// sprites left to right, two weeks apart, centred on the full weeks
function sprites(names: string[], full: number, shift: number): Draw {
  const placed: { g: string[]; x: number }[] = [];
  let w = 0;
  for (let k = 0; ; k++) {
    const g = SPRITES[names[k % names.length]], at = placed.length ? w + 2 : 0;
    if (at + g[0].length > full) break;
    placed.push({ g, x: at }); w = at + g[0].length;
  }
  const x0 = Math.floor((full - w) / 2) + shift;
  return (x, y) => {
    for (const s of placed) {
      const dx = x - x0 - s.x;
      if (dx >= 0 && dx < s.g[0].length) { const c = s.g[y][dx]; return c === "." ? 1 : Number(c); }
    }
    return 1;
  };
}
function mulberry32(seed: number) {               // a small seeded random generator, so a draw repeats exactly
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// W: weeks on the graph; full: weeks with all 7 days; firstShort: the first week starts mid-week
export function levels(mode: Mode, o: { text?: string; seed?: number; gen?: number }, W: number, full: number, firstShort: boolean): Draw {
  const shift = firstShort ? 1 : 0;
  switch (mode) {
    case "max": return () => 4;
    case "gradient": return (x) => 1 + Math.min(3, Math.floor((4 * x) / W));
    case "wave": return (x, y) => 1 + Math.min(3, Math.floor(4 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (x / 13 + y / 9)))));
    case "stripes": return (x, y) => 1 + ((x + y) % 4);
    case "checker": return (x, y) => ((x + y) % 2 ? 1 : 4);
    case "random": {
      const r = mulberry32(o.seed ?? 1), grid = Array.from({ length: W * 7 }, () => 1 + Math.floor(r() * 4));
      return (x, y) => grid[x * 7 + y];
    }
    case "pulse": {                               // the row the line sits on, week by week: flat, a bump, a spike
      const beat = [4, 4, 4, 4, 3, 4, 4, 4, 0, 6, 4, 4, 4];
      const row = (x: number) => beat[((x % beat.length) + beat.length) % beat.length];
      return (x, y) => {
        const a = row(x - 1), b = row(x);
        return y >= Math.min(a, b) && y <= Math.max(a, b) && (y === b || x > 0) ? 4 : 1;
      };
    }
    case "pong": {                                // paddles, a dashed net, a ball with a fading trail
      const net = Math.floor(W / 2), ball = [Math.floor(W * 0.68), 2];
      const trail = [[-1, 1, 3], [-2, 2, 3], [-3, 3, 2], [-4, 4, 2]];
      return (x, y) => {
        if ((x === 2 && y >= 1 && y <= 3) || (x === W - 3 && y >= 3 && y <= 5)) return 4;
        if (x === ball[0] && y === ball[1]) return 4;
        for (const [dx, dy, l] of trail) if (x === ball[0] + dx && y === ball[1] + dy) return l;
        return x === net && y % 2 === 0 ? 3 : 1;
      };
    }
    case "life": {                                // Conway's rules on a W x 7 board that wraps at the edges
      const r = mulberry32(o.seed ?? 1);
      let g = Array.from({ length: W * 7 }, () => r() < 0.35);
      for (let n = 0; n < (o.gen ?? 10); n++) {
        g = g.map((alive, i) => {
          const x = Math.floor(i / 7), y = i % 7;
          let k = 0;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++)
            if ((dx || dy) && g[((x + dx + W) % W) * 7 + ((y + dy + 7) % 7)]) k++;
          return k === 3 || (alive && k === 2);
        });
      }
      return (x, y) => (g[x * 7 + y] ? 4 : 1);
    }
    case "text": {
      const t = (o.text ?? "").toUpperCase();
      if (!t.trim()) throw new Error("text mode needs --text WORD");
      let bmp = bitmap(t, 2);
      if (bmp[0].length > full) bmp = bitmap(t, 1);                       // tighten the spacing before giving up
      if (bmp[0].length > full) throw new Error(`"${t}" is too long: up to 8 characters fit in a year`);
      const tw = bmp[0].length, x0 = Math.floor((full - tw) / 2) + shift;
      return (x, y) => (x - x0 >= 0 && x - x0 < tw && bmp[y][x - x0] ? 4 : 1);
    }
    default: return sprites(ROWS[mode] ?? ["flower"], full, shift);
  }
}
