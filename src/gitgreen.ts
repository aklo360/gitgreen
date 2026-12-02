#!/usr/bin/env node
// Git Green: paint your GitHub contribution graph with backdated commits.
//
//   gitgreen plan  --mode text --text AKLO [--repo DIR]   what it would do, plus a before/after preview PNG
//   gitgreen paint --mode text --text AKLO --repo DIR     writes the canvas history into DIR (never pushes)
//
// Modes: text (your word in the brightest green on a light-green year), max (the whole year in the brightest green),
// gradient (light to bright, left to right), wave (diagonal waves through the four greens).
//
// It reads your graph with `gh`, signed in as you, so private contributions count. The canvas is a separate repo whose
// whole history this tool owns: each run rebuilds it with fixed dates, text and author, so the same graph gives the
// same commits, byte for byte, and a second run pushes nothing new.
//
// How GitHub colours a day, as read off a real graph: four equal steps up to a "typical busiest day" that ignores a
// few outliers. So the brightest cells get 4x your busiest day, and the others sit at fixed fractions of that.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";

const MODES = ["text", "max", "gradient", "wave"] as const;
type Mode = (typeof MODES)[number];
type Cell = { date: string; count: number; x: number; y: number; other: number; level: number; add: number };

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const text = (opt("text") ?? "").toUpperCase();
const mode = (opt("mode") ?? (text ? "text" : "")) as Mode;
const repo = opt("repo");

const USAGE = `gitgreen plan|paint --mode text|max|gradient|wave [--text WORD] [--repo DIR]

  plan    reads your graph and writes a before/after preview (DIR/gitgreen-preview.png, or ./)
  paint   rebuilds the canvas repo in DIR; push it yourself: git -C DIR push -f origin main

  text      WORD in the brightest green on a light-green year (A-Z, 0-9, space; up to 8 characters)
  max       every day in the brightest green
  gradient  light to bright, left to right
  wave      diagonal waves through the four greens`;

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
function bitmap(s: string, gap: number): boolean[][] {     // 7 rows (Sunday..Saturday) x width
  const rows: boolean[][] = Array.from({ length: 7 }, () => []);
  [...s].forEach((ch, i) => {
    const g = FONT[ch];
    if (!g) throw new Error(`no glyph for "${ch}": use A-Z, 0-9 and spaces`);
    const prev = FONT[[...s][i - 1]];
    const kern = prev && ch !== " " && [...s][i - 1] !== " " && openRight(prev) ? 1 : 0;
    if (i) rows.forEach((r) => r.push(...Array(Math.max(1, gap - kern)).fill(false)));
    g.forEach((line, y) => rows[y].push(...[...line].map((c) => c === "#")));
  });
  return rows;
}

// ---- the graph as GitHub has it now
function sh(file: string, a: string[], input?: string) { return execFileSync(file, a, { encoding: "utf8", input, maxBuffer: 1 << 28 }); }
function calendar() {
  const q = "query{viewer{login databaseId contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}";
  let out: string;
  try { out = sh("gh", ["api", "graphql", "-f", `query=${q}`]); }
  catch { throw new Error("couldn't read your graph: install the GitHub CLI and run `gh auth login`"); }
  const v = JSON.parse(out).data.viewer;
  const weeks: { date: string; count: number }[][] = v.contributionsCollection.contributionCalendar.weeks.map(
    (w: { contributionDays: { date: string; contributionCount: number }[] }) => w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount })));
  return { login: v.login as string, id: v.databaseId as number, weeks };
}
function canvasCounts(dir: string | undefined): Map<string, number> {   // the canvas's own commits already on GitHub
  const m = new Map<string, number>();
  if (!dir || !existsSync(`${dir}/.git`)) return m;
  if (spawnSync("git", ["-C", dir, "remote", "get-url", "origin"]).status !== 0) return m;
  if (spawnSync("git", ["-C", dir, "fetch", "-q", "origin", "main"]).status !== 0) return m;
  const r = spawnSync("git", ["-C", dir, "log", "--format=%ad", "--date=format-local:%Y-%m-%d", "FETCH_HEAD"],
    { encoding: "utf8", env: { ...process.env, TZ: "UTC" }, maxBuffer: 1 << 28 });
  if (r.status !== 0) return m;
  for (const d of r.stdout.split("\n").filter(Boolean)) m.set(d, (m.get(d) ?? 0) + 1);
  return m;
}

// ---- which green each day should be, 1 (lightest) to 4 (brightest)
function levels(W: number, full: number, firstShort: boolean): (x: number, y: number) => number {
  if (mode === "max") return () => 4;
  if (mode === "gradient") return (x) => 1 + Math.min(3, Math.floor((4 * x) / W));
  if (mode === "wave") return (x, y) => 1 + Math.min(3, Math.floor(4 * (0.5 + 0.5 * Math.sin(2 * Math.PI * (x / 13 + y / 9)))));
  if (!text.trim()) throw new Error("text mode needs --text WORD");
  let bmp = bitmap(text, 2);
  if (bmp[0].length > full) bmp = bitmap(text, 1);                        // tighten the spacing before giving up
  if (bmp[0].length > full) throw new Error(`"${text}" is too long: up to 8 characters fit in a year`);
  const tw = bmp[0].length, x0 = Math.floor((full - tw) / 2) + (firstShort ? 1 : 0);   // centred on the full weeks
  return (x, y) => (x - x0 >= 0 && x - x0 < tw && bmp[y][x - x0] ? 4 : 1);
}

// ---- how many canvas commits each day needs
function plan() {
  const cal = calendar(), mine = canvasCounts(repo);
  const W = cal.weeks.length, full = cal.weeks.filter((w) => w.length === 7).length;
  const lv = levels(W, full, cal.weeks[0].length < 7);
  const cells: Cell[] = cal.weeks.flatMap((w, x) => w.map((d, i) => {
    const y = 7 - w.length + i;                                              // a short first week lacks its early days
    return { ...d, x, y, other: Math.max(0, d.count - (mine.get(d.date) ?? 0)), level: lv(x, y), add: 0 };
  }));
  const busiest = Math.max(1, ...cells.map((c) => c.other));
  // max: everything at your busiest day reads as the top. Otherwise the top is 4x it, so any real day stays lightest.
  const top = mode === "max" ? busiest : 4 * busiest + 4;
  const target = [0, 1, Math.ceil(0.375 * top), Math.ceil(0.625 * top), top];
  for (const c of cells) c.add = Math.max(0, target[c.level] - c.other);
  return { cal, W, cells, top, busiest, total: cells.reduce((n, c) => n + c.add, 0) };
}

// ---- a before/after picture in GitHub's dark palette
const PAL = [[0x15, 0x1b, 0x23], [0x03, 0x3a, 0x16], [0x19, 0x6c, 0x2e], [0x2e, 0xa0, 0x43], [0x56, 0xd3, 0x64]];
const shade = (n: number, scale: number) => (n <= 0 ? 0 : Math.min(4, Math.ceil((4 * n) / scale)));
function png(path: string, W: number, bands: { x: number; y: number; lv: number }[][]) {
  const C = 10, G = 3, P = 16, band = 7 * (C + G) - G;
  const w = P * 2 + W * (C + G) - G, h = P * (bands.length + 1) + band * bands.length;
  const px = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) px.set([0x0d, 0x11, 0x17], i * 3);
  bands.forEach((cells, k) => cells.forEach((c) => {
    const ox = P + c.x * (C + G), oy = P + k * (band + P) + c.y * (C + G);
    for (let yy = 0; yy < C; yy++) for (let xx = 0; xx < C; xx++) {
      const corner = (xx === 0 || xx === C - 1) && (yy === 0 || yy === C - 1);   // GitHub's rounded squares, roughly
      if (!corner) px.set(PAL[c.lv], ((oy + yy) * w + ox + xx) * 3);
    }
  }));
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  const chunk = (t: string, d: Buffer) => {
    const b = Buffer.alloc(12 + d.length);
    b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc32(Buffer.concat([Buffer.from(t), d])), 8 + d.length);
    return b;
  };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr.set([8, 2, 0, 0, 0], 8);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]));
}

// ---- the canvas history, through git fast-import: one commit per needed contribution, at noon UTC on its day
function paint(p: ReturnType<typeof plan>) {
  if (!repo) throw new Error("paint needs --repo DIR");
  mkdirSync(repo, { recursive: true });
  if (!existsSync(`${repo}/.git`)) sh("git", ["-C", repo, "init", "-q", "-b", "main"]);
  const who = `${p.cal.login} <${p.cal.id}+${p.cal.login}@users.noreply.github.com>`;
  const label = mode === "text" ? text : mode;
  const parts: string[] = [];
  for (const c of [...p.cells].sort((a, b) => a.date.localeCompare(b.date))) for (let k = 0; k < c.add; k++) {
    const t = Math.floor(Date.parse(`${c.date}T12:00:00Z`) / 1000) + k;     // one second apart, same day in every zone
    const body = `${c.date} ${k + 1}/${c.add}\n`, msg = `git green: ${label}, ${c.date}\n`;
    parts.push(`commit refs/heads/main\nauthor ${who} ${t} +0000\ncommitter ${who} ${t} +0000\ndata ${Buffer.byteLength(msg)}\n${msg}`,
      `M 644 inline canvas.txt\ndata ${Buffer.byteLength(body)}\n${body}\n`);
  }
  if (!parts.length) { console.log("nothing to paint"); return; }
  spawnSync("git", ["-C", repo, "update-ref", "-d", "refs/heads/main"]);   // the canvas history is rebuilt whole
  sh("git", ["-C", repo, "fast-import", "--quiet", "--force"], parts.join(""));
  sh("git", ["-C", repo, "reset", "-q", "--hard", "main"]);
  console.log(`painted ${parts.length / 2} commits into ${repo}, head ${sh("git", ["-C", repo, "rev-parse", "--short", "HEAD"]).trim()}`);
  console.log(`next: git -C ${repo} push -f origin main   (add a remote first, to a repo of your own)`);
}

try {
  if ((cmd !== "plan" && cmd !== "paint") || !MODES.includes(mode)) { console.log(USAGE); process.exit(cmd ? 1 : 0); }
  const p = plan();
  const preview = `${repo ?? "."}/gitgreen-preview.png`;
  if (repo) mkdirSync(repo, { recursive: true });
  png(preview, p.W, [p.cells.map((c) => ({ x: c.x, y: c.y, lv: shade(c.count, p.busiest) })),
                     p.cells.map((c) => ({ x: c.x, y: c.y, lv: shade(c.other + c.add, p.top) }))]);
  console.log(`${p.cal.login}, ${mode}${mode === "text" ? ` "${text}"` : ""}: ${p.cells.length} days, your busiest day ${p.busiest}, the brightest cells ${p.top}.`);
  console.log(`${p.total} commits to add. Preview (now, then after): ${preview}`);
  if (cmd === "paint") paint(p);
} catch (e) {
  console.error(`gitgreen: ${(e as Error).message}`);
  process.exit(1);
}
