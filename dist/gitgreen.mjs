#!/usr/bin/env node

// src/gitgreen.ts
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
var MODES = ["text", "max", "gradient", "wave"];
var args = process.argv.slice(2);
var cmd = args[0];
var opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
var text = (opt("text") ?? "").toUpperCase();
var mode = opt("mode") ?? (text ? "text" : "");
var repo = opt("repo");
var USAGE = `gitgreen plan|paint --mode text|max|gradient|wave [--text WORD] [--repo DIR]

  plan    reads your graph and writes a before/after preview (DIR/gitgreen-preview.png, or ./)
  paint   rebuilds the canvas repo in DIR; push it yourself: git -C DIR push -f origin main

  text      WORD in the brightest green on a light-green year (A-Z, 0-9, space; up to 8 characters)
  max       every day in the brightest green
  gradient  light to bright, left to right
  wave      diagonal waves through the four greens`;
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
  [...s].forEach((ch, i) => {
    const g = FONT[ch];
    if (!g)
      throw new Error(`no glyph for "${ch}": use A-Z, 0-9 and spaces`);
    const prev = FONT[[...s][i - 1]];
    const kern = prev && ch !== " " && [...s][i - 1] !== " " && openRight(prev) ? 1 : 0;
    if (i)
      rows.forEach((r) => r.push(...Array(Math.max(1, gap - kern)).fill(false)));
    g.forEach((line, y) => rows[y].push(...[...line].map((c) => c === "#")));
  });
  return rows;
}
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
function levels(W, full, firstShort) {
  if (mode === "max")
    return () => 4;
  if (mode === "gradient")
    return (x) => 1 + Math.min(3, Math.floor(4 * x / W));
  if (mode === "wave")
    return (x, y) => 1 + Math.min(3, Math.floor(4 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (x / 13 + y / 9)))));
  if (!text.trim())
    throw new Error("text mode needs --text WORD");
  let bmp = bitmap(text, 2);
  if (bmp[0].length > full)
    bmp = bitmap(text, 1);
  if (bmp[0].length > full)
    throw new Error(`"${text}" is too long: up to 8 characters fit in a year`);
  const tw = bmp[0].length, x0 = Math.floor((full - tw) / 2) + (firstShort ? 1 : 0);
  return (x, y) => x - x0 >= 0 && x - x0 < tw && bmp[y][x - x0] ? 4 : 1;
}
function plan() {
  const cal = calendar(), mine = canvasCounts(repo);
  const W = cal.weeks.length, full = cal.weeks.filter((w) => w.length === 7).length;
  const lv = levels(W, full, cal.weeks[0].length < 7);
  const cells = cal.weeks.flatMap((w, x) => w.map((d, i) => {
    const y = 7 - w.length + i;
    return { ...d, x, y, other: Math.max(0, d.count - (mine.get(d.date) ?? 0)), level: lv(x, y), add: 0 };
  }));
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
  const label = mode === "text" ? text : mode;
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
