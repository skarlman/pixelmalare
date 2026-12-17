// PIXEL PAL. Pixla, a pixel-art kitten who lives in a strip above the drawing board of a pixel
// painting app, and is the painter's most devoted audience.
//
// The idea in one sentence: the kitten watches what you paint and cheers when you save it.
//   - her eyes follow the pointer anywhere on the page, and the button you hover or Tab to;
//   - while you paint on the board (press on "board") she stares at the brush, tail swishing fast;
//   - picking a tool makes her ears perk with a little hop; undo/redo tilts her head ("hmm?");
//   - "clear" makes her puff up, eyes wide; "save" is a jump with sparkles; poke her and she purrs
//     with a floating heart;
//   - the little easel beside her shows a heart in the colour you have picked (UI state "#RRGGBB"),
//     which pops when the colour changes;
//   - untouched: tail sways, she blinks, an ear twitches, clouds drift. Never a dead second.
//
// MEDIUM: pixel art as the pixelArt plate lays it: cells, each exactly one palette colour, whole
// cells only (fillRect on rounded device edges), no anti-aliasing, no alpha. The outline is derived
// from the fill (every empty cell touching the kitten becomes outline), as a pixel artist cleans
// a silhouette after blocking.
// Loop: 480 ticks (8 s). Every idle period divides it.
import type { Ctx, Env, P } from "./core";
import { attentionOf, centre, clip, reactionSeed, type Discrete, type InputState, type Piece } from "./input";

const CELL = 4, GW = 80, GH = 22, LOOP = 480, GROUND = 19;
const C = {
  sky0: "#ffe6f0", sky1: "#ffd3e5", sky2: "#f7c4de", cloud: "#ffffff", cloudS: "#fbe9f4",
  grass: "#a8e08f", grassD: "#7cc46a", dirt: "#e8b98a",
  O: "#4a2d3a", B: "#ffb86b", S: "#ec8d3e", W: "#fff4e4", P: "#ff9dbb", N: "#ff6f91", E: "#2b1b2a", H: "#ffffff",
  wood: "#a86b45", woodD: "#7b4a2e", paper: "#fffdf7", star: "#ffd84d", heart: "#ff5c8a",
};
type K = keyof typeof C;

// ---------------------------------------------------------------- the kitten, fill only (16 x 15)
const BODY = [
  ".B............B.",
  ".BB..........BB.",
  ".BPB........BPB.",
  ".BPPBBBBBBBBPPB.",
  ".BBBBBSBBSBBBBB.",
  "BBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBB",
  "BBBBBBBBBBBBBBBB",
  "BPPBBBWNNWBBBPPB",
  ".BBBBWWWWWWBBBB.",
  "..BBBBBBBBBBBB..",
  "..BBSWWWWWWSBB..",
  "..BBWWWWWWWWBB..",
  "..BSWWWWWWWWSB..",
  "..WWWBBBBBBWWW..",
];
// the tail, three poses, as cells relative to the body's bottom-right (x 14, y 14)
const TAILS: [number, number, K][][] = [
  [[0, 0, "B"], [1, 0, "B"], [2, -1, "B"], [3, -2, "S"], [3, -3, "B"], [3, -4, "S"], [2, -5, "W"]],
  [[0, 0, "B"], [1, 0, "B"], [2, -1, "B"], [3, -1, "S"], [4, -2, "B"], [4, -3, "S"], [4, -4, "W"]],
  [[0, 0, "B"], [1, 0, "B"], [2, 0, "B"], [3, -1, "S"], [4, -1, "B"], [5, -2, "S"], [5, -3, "W"]],
];

type Mood = { eyes: "open" | "blink" | "happy" | "wide" | "focus"; mouth: "none" | "w" | "o"; gx: number; gy: number; tilt: number; dy: number; tail: number; ear: boolean; puff: boolean; heart: number; stars: number; seed: number };

// ---------------------------------------------------------------- piece geometry (logical px)
// NOTE for the page: every data-anidoodle name must be unique. Two elements with one name make the
// host log a new "rect" for that name on every poll, and the log grows without end.
const CAT_X = 8, CAT_TOP = GROUND - BODY.length;                  // cells
const FACE: P = [(CAT_X + 8) * CELL, (CAT_TOP + 7) * CELL];
const EASEL_X = 54;

const lookAt = (d: Discrete): P => {
  const a = attentionOf(d);
  if (d.pressed === "board" && d.pointer) return d.pointer;
  if (a && a !== "self" && d.rects[a]) return centre(d.rects[a]);
  return d.pointer ?? [FACE[0] + 30, FACE[1]];
};

export const pixelPal: Piece = {
  meta: { title: "Pixla the pixel kitten", W: GW * CELL, H: GH * CELL, loop: LOOP, alt: "A pixel-art kitten beside a tiny easel, who watches you paint and cheers when you save." },
  input: {
    springs: {
      look: { omega: 0.25, target: (d) => lookAt(d) },
      busy: { omega: 0.12, target: (d) => (d.pressed === "board" ? 1 : 0) },
    },
  },
  bake: function* (env) { yield "sky"; sky(env); },
  draw: (ctx, t, env, s) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    const bg = sky(env); ctx.drawImage(bg.canvas as CanvasImageSource, 0, 0);
    const px = painter(ctx, env.scale);
    clouds(px, t, s.reduced);
    easel(px, t, s);
    kitten(px, mood(t, s));
  },
};

// ---------------------------------------------------------------- drawing helpers
// k is a palette name, or (for the easel heart only) the painter's own picked colour
type Px = (x: number, y: number, k: K | string) => void;
const painter = (ctx: Ctx, scale: number): Px => {
  const cs = CELL * scale;
  return (x, y, k) => {
    if (x < 0 || y < 0 || x >= GW || y >= GH) return;
    const x0 = Math.round(x * cs), y0 = Math.round(y * cs);
    ctx.fillStyle = k in C ? C[k as K] : k; ctx.fillRect(x0, y0, Math.round((x + 1) * cs) - x0, Math.round((y + 1) * cs) - y0);
  };
};
const hex = (s: string) => /^#[0-9a-f]{6}$/i.test(s) ? s : "#ff3d6e";

// the static sky and ground, laid once per scale
const sky = (env: Env) => {
  const k = `pixelPal:sky@${env.scale}`; const hit = env.cache.get(k) as ReturnType<Env["canvas"]> | undefined; if (hit) return hit;
  const L = env.canvas(Math.round(GW * CELL * env.scale), Math.round(GH * CELL * env.scale));
  const px = painter(L.ctx as unknown as Ctx, env.scale);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    let c: K = y < 7 ? "sky0" : y < 13 ? "sky1" : "sky2";
    if (y === 6 || y === 12) c = (x + y) % 2 ? (y === 6 ? "sky1" : "sky2") : c;   // 2x2 ordered dither at each band edge
    if (y === GROUND) c = "grass"; if (y > GROUND) c = (x * 7 + y * 3) % 11 === 0 ? "grassD" : y === GH - 1 ? "dirt" : "grass";
    px(x, y, c);
  }
  for (let x = 1; x < GW; x += 6) { px(x, GROUND - 1, "grassD"); px(x + 2, GROUND - 1, "grass"); }   // tufts
  env.cache.set(k, L); return L;
};

const CLOUD = ["..XXX....", ".XXXXX.XX.", "XXXXXXXXXX", ".SSSSSSSS."];
const clouds = (px: Px, t: number, reduced: boolean) => {
  [[0, 2, 1], [40, 5, 2]].forEach(([x0, y0, sp]) => {
    const off = reduced ? 0 : Math.floor(((t * sp) / LOOP) * (GW + 12));         // sp laps per loop: seamless
    const cx = ((x0 + off) % (GW + 12)) - 12;
    CLOUD.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") px(cx + i, y0 + j, row[i] === "S" ? "cloudS" : "cloud"); });
  });
};

const HEART = [".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."];
const BIGHEART = [".XX.XX.", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."];
const easel = (px: Px, t: number, s: InputState) => {
  const x = EASEL_X, top = 6;
  // legs and frame
  for (let y = top + 9; y < GROUND; y++) { px(x + 1 + Math.floor((y - top - 9) / 3), y, "woodD"); px(x + 11 - Math.floor((y - top - 9) / 3), y, "woodD"); }
  for (let y = top - 1; y < GROUND; y++) px(x + 6, y, "wood");
  for (let i = -1; i < 14; i++) { px(x + i, top - 1, "wood"); px(x + i, top + 9, "wood"); }
  for (let y = top - 1; y <= top + 9; y++) { px(x - 1, y, "wood"); px(x + 13, y, "wood"); }
  for (let y = top; y < top + 9; y++) for (let i = 0; i < 13; i++) px(x + i, y, "paper");
  // the painter's colour, as a heart that pops when it changes
  const col = hex(s.state);
  const pop = clip(s, "state", 24), big = pop && !s.reduced && pop.f < 14;
  const shape = big ? BIGHEART : HEART, ox = big ? 3 : 4, oy = big ? 1 : 2;
  shape.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "X") px(x + ox + i, top + oy + j, col); });
  if (pop && !s.reduced) { const f = pop.f; if (f % 8 < 4) { px(x - 2, top - 3, "star"); px(x + 14, top - 2, "star"); } }
};
// ---------------------------------------------------------------- mood: a pure function of tick + input
const sgn = (v: number, dead: number) => (v > dead ? 1 : v < -dead ? -1 : 0);
const mood = (t: number, s: InputState): Mood => {
  const R = s.reduced, lt = t % LOOP;
  const m: Mood = { eyes: "open", mouth: "none", gx: 0, gy: 0, tilt: 0, dy: 0, tail: 0, ear: false, puff: false, heart: -1, stars: -1, seed: 0 };
  // idle: tail sways (period 120), breath bob (period 240), blinks at 100 and 340, ear twitch at 400
  if (!R) {
    m.tail = [0, 1, 2, 1][Math.floor(lt / 30) % 4];
    if ((lt >= 100 && lt < 108) || (lt >= 340 && lt < 348) || (lt >= 356 && lt < 362)) m.eyes = "blink";
    m.ear = lt >= 400 && lt < 420 && lt % 10 < 5;
  }
  const look = s.spring.look as P;
  m.gx = sgn(look[0] - FACE[0], 24); m.gy = look[1] < FACE[1] - 30 ? -1 : 0;
  const busy = s.spring.busy as number;
  if (busy > 0.5) { m.eyes = m.eyes === "blink" ? "blink" : "focus"; m.mouth = "o"; if (!R) m.tail = [0, 1, 2, 1][Math.floor(lt / 8) % 4]; }
  const a = s.attention;
  if (a && a !== "self" && a !== "board" && busy < 0.5) m.mouth = "w";
  // reactions, latest wins
  const tool = ["pen", "erase", "fill", "efill", "pick", "palette", "recent", "size"].map((k) => clip(s, `click:${k}`, 30)).find(Boolean);
  if (tool) { m.ear = !R && tool.f % 10 < 5; if (!R) m.dy = tool.f < 10 ? -1 : 0; m.mouth = "w"; }
  const hmm = clip(s, "click:undo", 44) ?? clip(s, "click:redo", 44);
  if (hmm) { m.tilt = (s.since["click:undo"] ?? -1) >= (s.since["click:redo"] ?? -1) ? -1 : 1; m.mouth = "o"; m.gy = -1; }
  const clr = clip(s, "click:clear", 60);
  if (clr) { m.eyes = "wide"; m.mouth = "o"; m.puff = true; if (!R) m.dy = clr.f < 6 ? -1 : 0; }
  const save = clip(s, "click:save", 96);
  if (save) {
    const f = save.f; m.eyes = "happy"; m.mouth = "o"; m.stars = f; m.seed = reactionSeed(s, "click:save");
    if (!R) { const hop = f < 48 ? f : f - 48; m.dy = -Math.round(3 * Math.sin((Math.PI * Math.min(hop, 24)) / 24)); m.tail = 2; }
  }
  const poke = clip(s, "click:self", 72);
  if (poke) { m.eyes = "happy"; m.mouth = "w"; m.heart = poke.f; }
  return m;
};

// ---------------------------------------------------------------- the kitten, laid cell by cell
const kitten = (px: Px, m: Mood) => {
  const ox = CAT_X, oy = CAT_TOP + m.dy;
  const fill = new Map<number, K>();
  const put = (x: number, y: number, k: K) => fill.set(y * 256 + x + 64, k);
  BODY.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] !== ".") put(i, j, row[i] as K); });
  if (m.ear) { fill.delete(0 * 256 + 1 + 64); put(0, 1, "B"); }
  if (m.puff) { [[-1, 6], [-1, 7], [16, 6], [16, 7], [-1, 11], [16, 11]].forEach(([x, y]) => put(x, y, "B")); }
  TAILS[m.tail].forEach(([x, y, k]) => put(14 + x, 13 + y, k));
  // outline: every empty neighbour of the fill
  const outline = new Set<number>();
  fill.forEach((_, key) => { for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = key + dx + dy * 256; if (!fill.has(n)) outline.add(n); } });
  const at = (key: number): [number, number] => { const y = Math.floor((key) / 256), x = key - y * 256 - 64; return [x, y]; };
  // head tilt: shift the head rows (0..9) one cell, as a pixel animator would on twos
  const shift = (y: number) => (y <= 9 ? m.tilt : 0);
  outline.forEach((key) => { const [x, y] = at(key); px(ox + x + shift(y), oy + y, "O"); });
  fill.forEach((k, key) => { const [x, y] = at(key); px(ox + x + shift(y), oy + y, k); });
  // face
  const fx = (x: number) => ox + x + m.tilt, fy = (y: number) => oy + y;
  const eye = (cx: number) => {
    const x = cx + m.gx, y = 6 + m.gy;
    switch (m.eyes) {
      case "blink": px(fx(x), fy(7), "E"); px(fx(x + 1), fy(7), "E"); break;
      case "happy": px(fx(x - 1 + 1), fy(7), "E"); px(fx(x + 1), fy(6), "E"); px(fx(x + 2), fy(7), "E"); break;
      case "wide": for (let j = 0; j < 3; j++) { px(fx(cx), fy(5 + j), "E"); px(fx(cx + 1), fy(5 + j), "E"); } px(fx(cx), fy(5), "H"); break;
      case "focus": px(fx(x), fy(y + 1), "E"); px(fx(x + 1), fy(y + 1), "E"); px(fx(x), fy(y), "E"); px(fx(x + 1), fy(y), "E"); break;
      default: px(fx(x), fy(y), "H"); px(fx(x + 1), fy(y), "E"); px(fx(x), fy(y + 1), "E"); px(fx(x + 1), fy(y + 1), "E");
    }
  };
  eye(3); eye(11);
  if (m.mouth === "w") { px(fx(6), fy(9), "E"); px(fx(7), fy(10), "E"); px(fx(8), fy(10), "E"); px(fx(9), fy(9), "E"); }
  if (m.mouth === "o") { px(fx(7), fy(9), "N"); px(fx(8), fy(9), "N"); }
  // a floating heart when poked
  if (m.heart >= 0) { const y = oy + 4 - Math.floor(m.heart / 14); HEART.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "X") px(ox + 18 + i, y + j, "heart"); }); }
  // sparkles when saved: four twinkling stars, seeded by the click
  if (m.stars >= 0) {
    let h = m.seed;
    for (let n = 0; n < 5; n++) {
      h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
      const sx = ox - 4 + (h % 26), sy = 1 + ((h >>> 8) % 8), on = ((m.stars >> 3) + n) % 2 === 0;
      if (!on) continue;
      px(sx, sy, "star"); px(sx - 1, sy, "star"); px(sx + 1, sy, "star"); px(sx, sy - 1, "star"); px(sx, sy + 1, "star");
    }
  }
};

