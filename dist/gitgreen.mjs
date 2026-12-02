#!/usr/bin/env node

// src/gitgreen.ts
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

// src/patterns.ts
var MODES = [
  "text",
  "max",
  "gradient",
  "wave",
  "stripes",
  "checker",
  "random",
  "pulse",
  "flowers",
  "smileys",
  "hearts",
  "stars",
  "diamonds",
  "mix",
  "arcade",
  "aliens",
  "pong",
  "gliders",
  "life"
];
var MODE_NOTES = {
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
  life: "real Game of Life: a random start (--seed N) run for --gen generations (default 10)"
};
var FONT = {
  A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
  C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
  D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
  E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
  F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
  G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
  H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
  I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
  K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
  L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
  M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
  N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
  O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
  Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
  R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
  S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
  T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
  U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
  V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
  W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
  X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
  Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
  Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
  "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
  "1": ["..#..", ".##..", "..#..", "..#..", "..#..", "..#..", ".###."],
  "2": [".###.", "#...#", "....#", "...#.", "..#..", ".#...", "#####"],
  "3": ["####.", "....#", "....#", ".###.", "....#", "....#", "####."],
  "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
  "5": ["#####", "#....", "####.", "....#", "....#", "#...#", ".###."],
  "6": [".###.", "#....", "#....", "####.", "#...#", "#...#", ".###."],
  "7": ["#####", "....#", "...#.", "..#..", ".#...", ".#...", ".#..."],
  "8": [".###.", "#...#", "#...#", ".###.", "#...#", "#...#", ".###."],
  "9": [".###.", "#...#", "#...#", ".####", "....#", "....#", ".###."],
  " ": ["...", "...", "...", "...", "...", "...", "..."]
};
var openRight = (g) => g.filter((line) => line.at(-1) === "#").length <= 1;
function bitmap(s, gap) {
  const rows = Array.from({ length: 7 }, () => []);
  const chars = [...s];
  chars.forEach((ch, i) => {
    const g = FONT[ch];
    if (!g)
      throw new Error(`no glyph for "${ch}": use A-Z, 0-9 and spaces`);
    const prev = FONT[chars[i - 1]];
    const kern = prev && ch !== " " && chars[i - 1] !== " " && openRight(prev) ? 1 : 0;
    if (i)
      rows.forEach((r) => r.push(...Array(Math.max(1, gap - kern)).fill(false)));
    g.forEach((line, y) => rows[y].push(...[...line].map((c) => c === "#")));
  });
  return rows;
}
var SPRITES = {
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
  lwss: [".....", ".4..4", "4....", "4...4", "4444.", ".....", "....."]
};
var ROWS = {
  flowers: ["flower"],
  smileys: ["smiley"],
  hearts: ["heart"],
  stars: ["star"],
  diamonds: ["diamond"],
  mix: ["flower", "smiley", "heart", "star", "diamond"],
  arcade: ["robot", "rocket", "cat", "coin", "key", "crown"],
  aliens: ["cyclops", "saucer", "bug"],
  gliders: ["glider", "lwss"]
};
function sprites(names, full, shift) {
  const placed = [];
  let w = 0;
  for (let k = 0;; k++) {
    const g = SPRITES[names[k % names.length]], at = placed.length ? w + 2 : 0;
    if (at + g[0].length > full)
      break;
    placed.push({ g, x: at });
    w = at + g[0].length;
  }
  const x0 = Math.floor((full - w) / 2) + shift;
  return (x, y) => {
    for (const s of placed) {
      const dx = x - x0 - s.x;
      if (dx >= 0 && dx < s.g[0].length) {
        const c = s.g[y][dx];
        return c === "." ? 1 : Number(c);
      }
    }
    return 1;
  };
}
function mulberry32(seed) {
  return () => {
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function levels(mode, o, W, full, firstShort) {
  const shift = firstShort ? 1 : 0;
  switch (mode) {
    case "max":
      return () => 4;
    case "gradient":
      return (x) => 1 + Math.min(3, Math.floor(4 * x / W));
    case "wave":
      return (x, y) => 1 + Math.min(3, Math.floor(4 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (x / 13 + y / 9)))));
    case "stripes":
      return (x, y) => 1 + (x + y) % 4;
    case "checker":
      return (x, y) => (x + y) % 2 ? 1 : 4;
    case "random": {
      const r = mulberry32(o.seed ?? 1), grid = Array.from({ length: W * 7 }, () => 1 + Math.floor(r() * 4));
      return (x, y) => grid[x * 7 + y];
    }
    case "pulse": {
      const beat = [4, 4, 4, 4, 3, 4, 4, 4, 0, 6, 4, 4, 4];
      const row = (x) => beat[(x % beat.length + beat.length) % beat.length];
      return (x, y) => {
        const a = row(x - 1), b = row(x);
        return y >= Math.min(a, b) && y <= Math.max(a, b) && (y === b || x > 0) ? 4 : 1;
      };
    }
    case "pong": {
      const net = Math.floor(W / 2), ball = [Math.floor(W * 0.68), 2];
      const trail = [[-1, 1, 3], [-2, 2, 3], [-3, 3, 2], [-4, 4, 2]];
      return (x, y) => {
        if (x === 2 && y >= 1 && y <= 3 || x === W - 3 && y >= 3 && y <= 5)
          return 4;
        if (x === ball[0] && y === ball[1])
          return 4;
        for (const [dx, dy, l] of trail)
          if (x === ball[0] + dx && y === ball[1] + dy)
            return l;
        return x === net && y % 2 === 0 ? 3 : 1;
      };
    }
    case "life": {
      const r = mulberry32(o.seed ?? 1);
      let g = Array.from({ length: W * 7 }, () => r() < 0.35);
      for (let n = 0;n < (o.gen ?? 10); n++) {
        g = g.map((alive, i) => {
          const x = Math.floor(i / 7), y = i % 7;
          let k = 0;
          for (let dx = -1;dx <= 1; dx++)
            for (let dy = -1;dy <= 1; dy++)
              if ((dx || dy) && g[(x + dx + W) % W * 7 + (y + dy + 7) % 7])
                k++;
          return k === 3 || alive && k === 2;
        });
      }
      return (x, y) => g[x * 7 + y] ? 4 : 1;
    }
    case "text": {
      const t = (o.text ?? "").toUpperCase();
      if (!t.trim())
        throw new Error("text mode needs --text WORD");
      let bmp = bitmap(t, 2);
      if (bmp[0].length > full)
        bmp = bitmap(t, 1);
      if (bmp[0].length > full)
        throw new Error(`"${t}" is too long: up to 8 characters fit in a year`);
      const tw = bmp[0].length, x0 = Math.floor((full - tw) / 2) + shift;
      return (x, y) => x - x0 >= 0 && x - x0 < tw && bmp[y][x - x0] ? 4 : 1;
    }
    default:
      return sprites(ROWS[mode] ?? ["flower"], full, shift);
  }
}

// src/gitgreen.ts
var args = process.argv.slice(2);
var cmd = args[0];
var opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
var text = (opt("text") ?? "").toUpperCase();
var mode = opt("mode") ?? (text ? "text" : "");
var repo = opt("repo");
var seed = Number(opt("seed") ?? 1);
var gen = Number(opt("gen") ?? 10);
var USAGE = `gitgreen plan|paint --mode MODE [--text WORD] [--seed N] [--gen N] [--repo DIR]

  plan    reads your graph and writes a before/after preview (DIR/gitgreen-preview.png, or ./)
  paint   rebuilds the canvas repo in DIR; push it yourself: git -C DIR push -f origin main

modes:
${MODES.map((m) => `  ${m.padEnd(9)} ${MODE_NOTES[m]}`).join(`
`)}`;
function sh(file, a, input) {
  return execFileSync(file, a, { encoding: "utf8", input, maxBuffer: 1 << 28 });
}
function calendar() {
  const q = "query{viewer{login databaseId contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}";
  let out;
  try {
    out = sh("gh", ["api", "graphql", "-f", `query=${q}`]);
  } catch {
    throw new Error("couldn't read your graph: install the GitHub CLI and run `gh auth login`");
  }
  const v = JSON.parse(out).data.viewer;
  const weeks = v.contributionsCollection.contributionCalendar.weeks.map((w) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
  return { login: v.login, id: v.databaseId, weeks };
}
function canvasCounts(dir) {
  const m = new Map;
  if (!dir || !existsSync(`${dir}/.git`))
    return m;
  if (spawnSync("git", ["-C", dir, "remote", "get-url", "origin"]).status !== 0)
    return m;
  if (spawnSync("git", ["-C", dir, "fetch", "-q", "origin", "main"]).status !== 0)
    return m;
  const r = spawnSync("git", ["-C", dir, "log", "--format=%ad", "--date=format-local:%Y-%m-%d", "FETCH_HEAD"], { encoding: "utf8", env: { ...process.env, TZ: "UTC" }, maxBuffer: 1 << 28 });
  if (r.status !== 0)
    return m;
  for (const d of r.stdout.split(`
`).filter(Boolean))
    m.set(d, (m.get(d) ?? 0) + 1);
  return m;
}
function plan() {
  const cal = calendar(), mine = canvasCounts(repo);
  const W = cal.weeks.length, full = cal.weeks.filter((w) => w.length === 7).length;
  const lv = levels(mode, { text, seed, gen }, W, full, cal.weeks[0].length < 7);
  const cells = cal.weeks.flatMap((w, x) => w.map((d, i) => {
    const y = 7 - w.length + i;
    return { ...d, x, y, other: Math.max(0, d.count - (mine.get(d.date) ?? 0)), level: lv(x, y), add: 0 };
  }));
  if (cells.some((c) => (mine.get(c.date) ?? 0) > c.count))
    throw new Error("GitHub hasn't counted your last canvas push yet (it can take minutes to a day); run this again once your graph shows it");
  const busiest = Math.max(1, ...cells.map((c) => c.other));
  const top = mode === "max" ? busiest : 4 * busiest + 4;
  const target = [0, 1, Math.ceil(0.375 * top), Math.ceil(0.625 * top), top];
  for (const c of cells)
    c.add = Math.max(0, target[c.level] - c.other);
  return { cal, W, cells, top, busiest, total: cells.reduce((n, c) => n + c.add, 0) };
}
var PAL = [[21, 27, 35], [3, 58, 22], [25, 108, 46], [46, 160, 67], [86, 211, 100]];
var shade = (n, scale) => n <= 0 ? 0 : Math.min(4, Math.ceil(4 * n / scale));
function png(path, W, bands) {
  const C = 10, G = 3, P = 16, band = 7 * (C + G) - G;
  const w = P * 2 + W * (C + G) - G, h = P * (bands.length + 1) + band * bands.length;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0;i < w * h; i++)
    px.set([13, 17, 23], i * 3);
  bands.forEach((cells, k) => cells.forEach((c) => {
    const ox = P + c.x * (C + G), oy = P + k * (band + P) + c.y * (C + G);
    for (let yy = 0;yy < C; yy++)
      for (let xx = 0;xx < C; xx++) {
        const corner = (xx === 0 || xx === C - 1) && (yy === 0 || yy === C - 1);
        if (!corner)
          px.set(PAL[c.lv], ((oy + yy) * w + ox + xx) * 3);
      }
  }));
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0;y < h; y++)
    px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (t, d) => {
    const b = Buffer.alloc(12 + d.length);
    b.writeUInt32BE(d.length, 0);
    b.write(t, 4);
    d.copy(b, 8);
    b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), d])), 8 + d.length);
    return b;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}
function paint(p) {
  if (!repo)
    throw new Error("paint needs --repo DIR");
  mkdirSync(repo, { recursive: true });
  if (!existsSync(`${repo}/.git`))
    sh("git", ["-C", repo, "init", "-q", "-b", "main"]);
  const who = `${p.cal.login} <${p.cal.id}+${p.cal.login}@users.noreply.github.com>`;
  const label = mode === "text" ? text : mode === "random" ? `random ${seed}` : mode === "life" ? `life ${seed}/${gen}` : mode;
  const parts = [];
  for (const c of [...p.cells].sort((a, b) => a.date.localeCompare(b.date)))
    for (let k = 0;k < c.add; k++) {
      const t = Math.floor(Date.parse(`${c.date}T12:00:00Z`) / 1000) + k;
      const body = `${c.date} ${k + 1}/${c.add}
`, msg = `git green: ${label}, ${c.date}
`;
      parts.push(`commit refs/heads/main
author ${who} ${t} +0000
committer ${who} ${t} +0000
data ${Buffer.byteLength(msg)}
${msg}`, `M 644 inline canvas.txt
data ${Buffer.byteLength(body)}
${body}
`);
    }
  if (!parts.length) {
    console.log("nothing to paint");
    return;
  }
  spawnSync("git", ["-C", repo, "update-ref", "-d", "refs/heads/main"]);
  sh("git", ["-C", repo, "fast-import", "--quiet", "--force"], parts.join(""));
  sh("git", ["-C", repo, "reset", "-q", "--hard", "main"]);
  console.log(`painted ${parts.length / 2} commits into ${repo}, head ${sh("git", ["-C", repo, "rev-parse", "--short", "HEAD"]).trim()}`);
  console.log(`next: git -C ${repo} push -f origin main   (add a remote first, to a repo of your own)`);
}
try {
  if (cmd !== "plan" && cmd !== "paint" || !MODES.includes(mode)) {
    console.log(USAGE);
    process.exit(cmd ? 1 : 0);
  }
  const p = plan();
  const preview = `${repo ?? "."}/gitgreen-preview.png`;
  if (repo)
    mkdirSync(repo, { recursive: true });
  png(preview, p.W, [
    p.cells.map((c) => ({ x: c.x, y: c.y, lv: shade(c.count, p.busiest) })),
    p.cells.map((c) => ({ x: c.x, y: c.y, lv: shade(c.other + c.add, p.top) }))
  ]);
  console.log(`${p.cal.login}, ${mode}${mode === "text" ? ` "${text}"` : ""}: ${p.cells.length} days, your busiest day ${p.busiest}, the brightest cells ${p.top}.`);
  console.log(`${p.total} commits to add. Preview (now, then after): ${preview}`);
  if (cmd === "paint")
    paint(p);
} catch (e) {
  console.error(`gitgreen: ${e.message}`);
  process.exit(1);
}
