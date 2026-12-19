import { AppConfig, DisplayMode, PomodoroState, TextItem, WeatherInfo } from './types';

export const W = 9;
export const H = 11;

export type RGBFrame = Uint8Array; // length 9 * 11 * 3 = 297

export function createFrame(): RGBFrame {
  return new Uint8Array(W * H * 3);
}

export function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  const hue = ((h % 256) + 256) % 256;
  const sat = Math.max(0, Math.min(255, s)) / 255;
  const val = Math.max(0, Math.min(255, v)) / 255;
  const c = val * sat;
  const x = c * (1 - Math.abs(((hue / 42.6667) % 2) - 1));
  const m = val - c;
  let r = 0, g = 0, b = 0;
  if (hue < 42.6667) [r, g, b] = [c, x, 0];
  else if (hue < 85.3333) [r, g, b] = [x, c, 0];
  else if (hue < 128) [r, g, b] = [0, c, x];
  else if (hue < 170.6667) [r, g, b] = [0, x, c];
  else if (hue < 213.3333) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  ];
}

export function setPx(buf: RGBFrame, x: number, y: number, r: number, g: number, b: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const i = (iy * W + ix) * 3;
  buf[i] = Math.max(0, Math.min(255, r));
  buf[i + 1] = Math.max(0, Math.min(255, g));
  buf[i + 2] = Math.max(0, Math.min(255, b));
}

export function addPx(buf: RGBFrame, x: number, y: number, r: number, g: number, b: number) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || ix >= W || iy < 0 || iy >= H) return;
  const i = (iy * W + ix) * 3;
  buf[i] = Math.min(255, buf[i] + r);
  buf[i + 1] = Math.min(255, buf[i + 1] + g);
  buf[i + 2] = Math.min(255, buf[i + 2] + b);
}

// Compact 3x5 font matching firmware
const DIGITS_3X5 = [
  [0b111, 0b101, 0b101, 0b101, 0b111],
  [0b010, 0b110, 0b010, 0b010, 0b111],
  [0b111, 0b001, 0b111, 0b100, 0b111],
  [0b111, 0b001, 0b111, 0b001, 0b111],
  [0b101, 0b101, 0b111, 0b001, 0b001],
  [0b111, 0b100, 0b111, 0b001, 0b111],
  [0b111, 0b100, 0b111, 0b101, 0b111],
  [0b111, 0b001, 0b001, 0b010, 0b010],
  [0b111, 0b101, 0b111, 0b101, 0b111],
  [0b111, 0b101, 0b111, 0b001, 0b111],
];

const ALPHA_3X5: Record<string, number[]> = {
  A: [0b010, 0b101, 0b111, 0b101, 0b101],
  B: [0b110, 0b101, 0b110, 0b101, 0b110],
  C: [0b011, 0b100, 0b100, 0b100, 0b011],
  D: [0b110, 0b101, 0b101, 0b101, 0b110],
  E: [0b111, 0b100, 0b110, 0b100, 0b111],
  F: [0b111, 0b100, 0b110, 0b100, 0b100],
  G: [0b011, 0b100, 0b101, 0b101, 0b011],
  H: [0b101, 0b101, 0b111, 0b101, 0b101],
  I: [0b111, 0b010, 0b010, 0b010, 0b111],
  J: [0b001, 0b001, 0b001, 0b101, 0b010],
  K: [0b101, 0b101, 0b110, 0b101, 0b101],
  L: [0b100, 0b100, 0b100, 0b100, 0b111],
  M: [0b101, 0b111, 0b111, 0b101, 0b101],
  N: [0b101, 0b111, 0b111, 0b111, 0b101],
  O: [0b010, 0b101, 0b101, 0b101, 0b010],
  P: [0b110, 0b101, 0b110, 0b100, 0b100],
  Q: [0b010, 0b101, 0b101, 0b111, 0b011],
  R: [0b110, 0b101, 0b110, 0b101, 0b101],
  S: [0b011, 0b100, 0b010, 0b001, 0b110],
  T: [0b111, 0b010, 0b010, 0b010, 0b010],
  U: [0b101, 0b101, 0b101, 0b101, 0b111],
  V: [0b101, 0b101, 0b101, 0b101, 0b010],
  W: [0b101, 0b101, 0b111, 0b111, 0b101],
  X: [0b101, 0b101, 0b010, 0b101, 0b101],
  Y: [0b101, 0b101, 0b010, 0b010, 0b010],
  Z: [0b111, 0b001, 0b010, 0b100, 0b111],
};

function glyph3x5(ch: string): { rows: number[]; w: number } {
  if (ch >= '0' && ch <= '9') return { rows: DIGITS_3X5[ch.charCodeAt(0) - 48], w: 3 };
  const u = ch.toUpperCase();
  if (ALPHA_3X5[u]) return { rows: ALPHA_3X5[u], w: 3 };
  if (ch === ' ') return { rows: [0, 0, 0, 0, 0], w: 2 };
  if (ch === ':') return { rows: [0, 1, 0, 1, 0], w: 1 };
  if (ch === '.') return { rows: [0, 0, 0, 0, 1], w: 1 };
  if (ch === '!') return { rows: [1, 1, 1, 0, 1], w: 1 };
  if (ch === '-') return { rows: [0, 0, 0b111, 0, 0], w: 3 };
  if (ch === '+') return { rows: [0, 0b010, 0b111, 0b010, 0], w: 3 };
  if (ch === '/') return { rows: [0b001, 0b001, 0b010, 0b100, 0b100], w: 3 };
  return { rows: [0b111, 0b101, 0b101, 0b101, 0b111], w: 3 };
}

function measureText3x5(text: string): number {
  let w = 0;
  for (let i = 0; i < text.length; i++) {
    w += glyph3x5(text[i]).w;
    if (i + 1 < text.length) w += 1;
  }
  return w;
}

function drawText3x5(buf: RGBFrame, x: number, y: number, text: string, col: [number, number, number], rainbow = false, hueOff = 0) {
  let cx = Math.round(x);
  for (let i = 0; i < text.length; i++) {
    const g = glyph3x5(text[i]);
    const c = rainbow ? hsvToRgb(hueOff + i * 24, 240, 255) : col;
    for (let r = 0; r < 5; r++) {
      for (let colIdx = 0; colIdx < g.w; colIdx++) {
        if (g.rows[r] & (1 << (g.w - 1 - colIdx))) {
          setPx(buf, cx + colIdx, y + r, c[0], c[1], c[2]);
        }
      }
    }
    cx += g.w + 1;
  }
}

function drawDigit(buf: RGBFrame, x: number, y: number, d: number, col: [number, number, number]) {
  drawText3x5(buf, x, y, String(Math.abs(d) % 10), col, false, 0);
}

// 4x5 glyphs for 2-char vertical marquee
const DIGITS_4X5 = [
  [0b0110,0b1001,0b1001,0b1001,0b0110],[0b0010,0b0110,0b0010,0b0010,0b0111],
  [0b1110,0b0001,0b0110,0b1000,0b1111],[0b1110,0b0001,0b0110,0b0001,0b1110],
  [0b1001,0b1001,0b1111,0b0001,0b0001],[0b1111,0b1000,0b1110,0b0001,0b1110],
  [0b0111,0b1000,0b1110,0b1001,0b0110],[0b1111,0b0001,0b0010,0b0100,0b0100],
  [0b0110,0b1001,0b0110,0b1001,0b0110],[0b0110,0b1001,0b0111,0b0001,0b1110],
];
const ALPHA_4X5: Record<string, number[]> = {
  A:[0b0110,0b1001,0b1111,0b1001,0b1001], B:[0b1110,0b1001,0b1110,0b1001,0b1110],
  C:[0b0111,0b1000,0b1000,0b1000,0b0111], D:[0b1110,0b1001,0b1001,0b1001,0b1110],
  E:[0b1111,0b1000,0b1110,0b1000,0b1111], F:[0b1111,0b1000,0b1110,0b1000,0b1000],
  G:[0b0111,0b1000,0b1011,0b1001,0b0111], H:[0b1001,0b1001,0b1111,0b1001,0b1001],
  I:[0b1110,0b0100,0b0100,0b0100,0b1110], J:[0b0001,0b0001,0b0001,0b1001,0b0110],
  K:[0b1001,0b1010,0b1100,0b1010,0b1001], L:[0b1000,0b1000,0b1000,0b1000,0b1111],
  M:[0b1001,0b1111,0b1111,0b1001,0b1001], N:[0b1001,0b1101,0b1011,0b1001,0b1001],
  O:[0b0110,0b1001,0b1001,0b1001,0b0110], P:[0b1110,0b1001,0b1110,0b1000,0b1000],
  Q:[0b0110,0b1001,0b1001,0b1011,0b0111], R:[0b1110,0b1001,0b1110,0b1010,0b1001],
  S:[0b0111,0b1000,0b0110,0b0001,0b1110], T:[0b1111,0b0110,0b0110,0b0110,0b0110],
  U:[0b1001,0b1001,0b1001,0b1001,0b0110], V:[0b1001,0b1001,0b1001,0b0110,0b0110],
  W:[0b1001,0b1001,0b1111,0b1111,0b1001], X:[0b1001,0b0110,0b0110,0b0110,0b1001],
  Y:[0b1001,0b1001,0b0110,0b0010,0b0010], Z:[0b1111,0b0010,0b0100,0b1000,0b1111],
};

function drawChar4x5(buf: RGBFrame, x: number, y: number, ch: string, col: [number, number, number]) {
  let rows: number[] | undefined;
  if (ch >= '0' && ch <= '9') rows = DIGITS_4X5[ch.charCodeAt(0) - 48];
  else rows = ALPHA_4X5[ch.toUpperCase()];
  if (!rows) {
    if (ch !== ' ') drawText3x5(buf, x, y, ch, col);
    return;
  }
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      if (rows[r] & (1 << (3 - c))) setPx(buf, x + c, y + r, col[0], col[1], col[2]);
    }
  }
}

export function renderArtSim(style: number, nowMs: number, speed: number): RGBFrame {
  const buf = createFrame();
  const sp = 0.35 + (speed / 100) * 1.45;
  const t = (nowMs / 1000) * sp;

  switch (style) {
    case 0: // Plasma
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = Math.sin(x * 0.55 + t * 1.6) + Math.sin(y * 0.45 - t * 1.2) +
            Math.sin((x + y) * 0.42 + t * 0.9) + Math.sin(Math.hypot(x - 4, y - 5) * 0.85 - t * 2);
          const [r, g, b] = hsvToRgb((v + 4) * 32 + t * 24, 235, 175 + 80 * Math.sin(v * 0.8));
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    case 1: // Matrix Rain
      for (let x = 0; x < W; x++) {
        const spCol = 2.6 + ((x * 37) % 10) * 0.28;
        const head = ((t * spCol + x * 3.1) % (H + 6)) - 2;
        for (let y = 0; y < H; y++) {
          const d = head - y;
          if (d >= 0 && d < 6) {
            if (d < 1) setPx(buf, x, y, 180, 255, 195);
            else setPx(buf, x, y, 0, Math.round(235 * (1 - d / 6)), 45);
          }
        }
      }
      break;
    case 2: { // Lava Lamp
      const bx = [4 + 2.7 * Math.sin(t * 0.7), 4 + 2.9 * Math.cos(t * 0.55 + 1.4), 4 + 2.4 * Math.sin(t * 0.9 + 2.8)];
      const by = [5 + 4.2 * Math.cos(t * 0.45), 5 + 4.0 * Math.sin(t * 0.62 + 1.0), 5 + 3.8 * Math.cos(t * 0.75 + 2.2)];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let f = 0;
          for (let i = 0; i < 3; i++) f += 2.2 / ((x - bx[i]) ** 2 + (y - by[i]) ** 2 + 0.65);
          const bri = Math.max(12, Math.min(255, (f - 0.5) * 210));
          const [r, g, b] = hsvToRgb(215 + f * 26 + t * 10, 235, bri);
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    }
    case 3: // Synthwave Sunset
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          if (y <= 6) {
            const d = Math.hypot(x - 4, y - 4.2);
            if (d < 3.1) {
              if (y === 6 && Math.floor(t * 2) % 2 === 0) setPx(buf, x, y, 40, 0, 75);
              else {
                const [r, g, b] = hsvToRgb(Math.max(0, 38 - y * 6), 240, 255);
                setPx(buf, x, y, r, g, b);
              }
            } else {
              const [r, g, b] = hsvToRgb(195 + y * 5, 220, 45 + y * 10);
              setPx(buf, x, y, r, g, b);
            }
          } else {
            const w = Math.sin(x * 0.9 + t * 2.5 + y * 0.7);
            const [r, g, b] = hsvToRgb(w > 0.2 ? 132 : 212, 235, 95 + 115 * (0.5 + 0.5 * w));
            setPx(buf, x, y, r, g, b);
          }
        }
      }
      break;
    case 4: // Kaleidoscope
      for (let y = 0; y < 6; y++) {
        for (let x = 0; x < 5; x++) {
          const dx = 4 - x, dy = 5 - y;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const pat = Math.sin(r * 1.4 - t * 2.6) + Math.cos(ang * 4 + t * 1.7);
          const [cr, cg, cb] = hsvToRgb(pat * 42 + r * 26 + t * 30, 240, 160 + 95 * Math.sin(pat * 1.5));
          setPx(buf, x, y, cr, cg, cb);
          setPx(buf, W - 1 - x, y, cr, cg, cb);
          setPx(buf, x, H - 1 - y, cr, cg, cb);
          setPx(buf, W - 1 - x, H - 1 - y, cr, cg, cb);
        }
      }
      break;
    case 5: // Portal Vortex
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - 4, dy = y - 5;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const spv = Math.sin(ang * 3 + r * 1.35 - t * 4.2);
          if (r < 0.8) setPx(buf, x, y, 210, 245, 255);
          else {
            const [cr, cg, cb] = hsvToRgb(135 + r * 18 + spv * 35 - t * 35, 240, 145 + 110 * spv);
            setPx(buf, x, y, cr, cg, cb);
          }
        }
      }
      break;
    case 6: { // Cosmic Atom
      const core = 190 + 60 * Math.sin(t * 4);
      const [cr, cg, cb] = hsvToRgb(25, 180, core);
      setPx(buf, 4, 5, cr, cg, cb);
      const tilts = [0, 1.047, 2.094];
      const hues = [135, 215, 85];
      for (let i = 0; i < 3; i++) {
        for (let trail = 0; trail < 5; trail++) {
          const a = t * (2.6 + i * 0.45) + i * 2.1 - trail * 0.28;
          const ex = 3.6 * Math.cos(a), ey = 1.45 * Math.sin(a);
          const px = 4 + ex * Math.cos(tilts[i]) - ey * Math.sin(tilts[i]);
          const py = 5 + (ex * Math.sin(tilts[i]) + ey * Math.cos(tilts[i])) * 1.2;
          const [er, eg, eb] = hsvToRgb(hues[i], 235, 255 - trail * 45);
          addPx(buf, px, py, er, eg, eb);
        }
      }
      break;
    }
    case 7: { // Zen Breathing Ripple
      const breath = 0.5 + 0.5 * Math.sin(t * 0.85);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const r = Math.hypot(x - 4, y - 5);
          const w = 0.5 + 0.5 * Math.sin(r * 1.1 - t * 1.35);
          const [cr, cg, cb] = hsvToRgb(22 + 120 * breath, 185, 30 + 135 * w * (0.45 + 0.55 * breath));
          setPx(buf, x, y, cr, cg, cb);
        }
      }
      break;
    }
    case 8: { // Space Invader
      const f2 = Math.floor(t * 3.5) % 2 === 1;
      const inv = f2
        ? [0b00100100,0b10011001,0b11111111,0b11011011,0b01111110,0b10000001]
        : [0b00100100,0b00011000,0b01111110,0b11011011,0b11111111,0b01000010];
      const oy = 2 + Math.round(Math.sin(t * 2.2));
      const [r, g, b] = hsvToRgb(100 + t * 25, 235, 255);
      for (let row = 0; row < 6; row++) {
        for (let c = 0; c < 8; c++) {
          if (inv[row] & (1 << (7 - c))) setPx(buf, c, oy + row, r, g, b);
        }
      }
      break;
    }
    case 9: { // Pixel Heart
      const heart = [0b0110110,0b1111111,0b1111111,0b0111110,0b0011100,0b0001000];
      const [r, g, b] = hsvToRgb(245, 240, 160 + 95 * Math.abs(Math.sin(t * 3.2)));
      for (let row = 0; row < 6; row++) {
        for (let c = 0; c < 7; c++) {
          if (heart[row] & (1 << (6 - c))) setPx(buf, 1 + c, 2 + row, r, g, b);
        }
      }
      break;
    }
    case 10: { // Pac-Man
      const f2 = Math.floor(t * 3.5) % 2 === 1;
      const px = (Math.floor(t * 4.5) % 12) - 2;
      for (let dx = 1; dx <= 7; dx += 2) if (dx > px + 1) setPx(buf, dx, 5, 255, 210, 140);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy <= 5) {
            if (f2 && dx > 0 && Math.abs(dy) <= dx) continue;
            setPx(buf, px + dx, 5 + dy, 255, 220, 0);
          }
        }
      }
      break;
    }
    case 11: { // Arcade Ghost
      const f2 = Math.floor(t * 3.5) % 2 === 1;
      const ghost = f2
        ? [0b0111110,0b1111111,0b1111111,0b1111111,0b1111111,0b1111111,0b0101010]
        : [0b0111110,0b1111111,0b1111111,0b1111111,0b1111111,0b1111111,0b1010101];
      const hues = [0, 218, 132, 24];
      const [r, g, b] = hsvToRgb(hues[Math.floor(t * 1.1) % 4], 235, 255);
      const oy = 2 + (f2 ? 0 : 1);
      for (let row = 0; row < 7; row++) {
        for (let c = 0; c < 7; c++) if (ghost[row] & (1 << (6 - c))) setPx(buf, 1 + c, oy + row, r, g, b);
      }
      const eo = f2 ? 1 : 0;
      [2, 3, 5, 6].forEach((ex) => setPx(buf, ex, oy + 2, 255, 255, 255));
      setPx(buf, 2 + eo, oy + 2, 30, 80, 255);
      setPx(buf, 5 + eo, oy + 2, 30, 80, 255);
      break;
    }
    case 12: { // Pixel Rocket
      const f2 = Math.floor(t * 3.5) % 2 === 1;
      const oy = Math.round(Math.sin(t * 4.5));
      setPx(buf, 4, 1 + oy, 255, 60, 60);
      for (let y = 2; y <= 6; y++) for (let x = 3; x <= 5; x++) setPx(buf, x, y + oy, 235, 240, 255);
      setPx(buf, 4, 3 + oy, 0, 215, 255); setPx(buf, 4, 4 + oy, 0, 215, 255);
      [2, 6].forEach((fx) => { setPx(buf, fx, 5 + oy, 255, 50, 70); setPx(buf, fx, 6 + oy, 255, 50, 70); });
      setPx(buf, 4, 7 + oy, 255, 220, 40);
      setPx(buf, 3, 8 + oy, 255, f2 ? 110 : 60, 0);
      setPx(buf, 5, 8 + oy, 255, f2 ? 110 : 60, 0);
      setPx(buf, 4, 8 + oy, 255, 255, 180);
      if (f2) setPx(buf, 4, 9 + oy, 255, 90, 0);
      break;
    }
    case 13: { // Power-Up Mushroom
      const f2 = Math.floor(t * 3.5) % 2 === 1;
      const oy = 2 + (f2 ? 0 : 1);
      const cap = [0b0111110,0b1111111,0b1111111,0b1111111];
      for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) if (cap[r] & (1 << (6 - c))) setPx(buf, 1 + c, oy + r, 255, 35, 65);
      [[2,1],[3,1],[6,1],[4,2],[5,2]].forEach(([sx, sy]) => setPx(buf, sx, oy + sy, 255, 255, 255));
      for (let y = 4; y <= 6; y++) for (let x = 2; x <= 6; x++) setPx(buf, x, oy + y, 255, 225, 175);
      setPx(buf, 3, oy + 4, 40, 30, 30); setPx(buf, 5, oy + 4, 40, 30, 30);
      break;
    }
    case 14: { // Neon Metaballs
      const cx = [4 + 3 * Math.sin(t * 1.1), 4 + 3.2 * Math.cos(t * 0.85 + 2), 4 + 2.8 * Math.sin(t * 1.4 + 4)];
      const cy = [5 + 4 * Math.cos(t * 0.9), 5 + 4.2 * Math.sin(t * 1.2 + 1), 5 + 3.8 * Math.cos(t * 0.7 + 3)];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const ch = [0, 1, 2].map((i) => 255 * Math.exp(-(((x - cx[i]) ** 2 + (y - cy[i]) ** 2) * 0.28)));
          setPx(buf, x, y, ch[0], ch[1], ch[2]);
        }
      }
      break;
    }
    case 15: // Prism Waves
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const w1 = Math.sin(x * 0.65 + y * 0.48 - t * 3.1);
          const w2 = Math.cos(x * 0.45 - y * 0.62 + t * 2.3);
          const comb = (w1 + w2) * 0.5;
          const [r, g, b] = hsvToRgb(x * 16 + y * 14 + t * 55 + comb * 42, 240, Math.max(115, Math.min(255, 185 + 70 * comb)));
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    case 16: // Supernova
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - 4, dy = y - 5;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const ring = 0.5 + 0.5 * Math.sin(r * 1.55 - t * 4.2);
          const rays = 0.5 + 0.5 * Math.cos(ang * 5 + t * 2.1);
          const energy = ring * 0.65 + rays * 0.35;
          const [cr, cg, cb] = hsvToRgb(r * 28 - t * 45 + rays * 40, 235, Math.max(95, Math.min(255, 110 + energy * 145)));
          setPx(buf, x, y, cr, cg, cb);
        }
      }
      break;
    case 17: // Cyber Grid
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const onX = x % 3 === 0, onY = y % 3 === 0;
          const pulse = 0.5 + 0.5 * Math.sin(x * 0.7 + y * 0.7 - t * 4);
          const bgHue = 150 + 45 * Math.sin(t * 0.8 + x * 0.25);
          if (onX && onY) {
            const [r, g, b] = hsvToRgb(t * 45 + x * 18 + y * 14, 220, 180 + 75 * pulse);
            setPx(buf, x, y, r, g, b);
          } else if (onX || onY) {
            const [r, g, b] = hsvToRgb(132 + pulse * 85, 240, 125 + 125 * pulse);
            setPx(buf, x, y, r, g, b);
          } else {
            const [r, g, b] = hsvToRgb(bgHue, 220, 55 + 55 * pulse);
            setPx(buf, x, y, r, g, b);
          }
        }
      }
      break;
    case 18: { // Pixel Emojis
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const [r, g, b] = hsvToRgb(165 + x * 10 + y * 8 + t * 28, 215, 72);
          setPx(buf, x, y, r, g, b);
        }
      }
      const scene = Math.floor(t * 0.35) % 5;
      const f2 = Math.floor(t * 3) % 2 === 1;
      const face = [0b0111110,0b1111111,0b1111111,0b1111111,0b1111111,0b1111111,0b0111110];
      const drawFace = (r = 255, g = 205, b = 15) => {
        for (let row = 0; row < 7; row++) for (let c = 0; c < 7; c++) if (face[row] & (1 << (6 - c))) setPx(buf, 1 + c, 2 + row, r, g, b);
      };
      if (scene === 0) {
        drawFace();
        for (let c = 1; c <= 7; c++) setPx(buf, c, 4, 20, 20, 35);
        [2, 3, 5, 6].forEach((c) => setPx(buf, c, 5, 20, 20, 35));
        setPx(buf, f2 ? 3 : 2, 4, 120, 235, 255); setPx(buf, f2 ? 6 : 5, 4, 120, 235, 255);
        [3, 4, 5].forEach((c) => setPx(buf, c, 7, 160, 60, 0));
      } else if (scene === 1) {
        drawFace();
        const eg = f2 ? 30 : 70, eb = f2 ? 80 : 120;
        [[2,4],[3,4],[2,5],[5,4],[6,4],[5,5]].forEach(([x, y]) => setPx(buf, x, y, 255, eg, eb));
        [[2,6],[6,6],[3,7],[4,7],[5,7]].forEach(([x, y]) => setPx(buf, x, y, 150, 50, 0));
      } else if (scene === 2) {
        const alien = [0b0100010,0b0011100,0b0111110,0b1111111,0b1111111,0b0111110,0b0010100];
        const [r, g, b] = hsvToRgb(105 + t * 30, 230, 255);
        for (let row = 0; row < 7; row++) for (let c = 0; c < 7; c++) if (alien[row] & (1 << (6 - c))) setPx(buf, 1 + c, 2 + row, r, g, b);
        setPx(buf, 2, 5, 255, 40, 200);
        setPx(buf, 6, 5, 255, f2 ? 40 : 220, f2 ? 200 : 60);
        setPx(buf, 4, 6, 20, 30, 40);
      } else if (scene === 3) {
        drawFace();
        setPx(buf, 3, 4, 40, 25, 15);
        if (f2) setPx(buf, 5, 4, 40, 25, 15);
        else { setPx(buf, 5, 4, 180, 90, 0); setPx(buf, 6, 4, 180, 90, 0); }
        setPx(buf, 2, 6, 255, 90, 120); setPx(buf, 6, 6, 255, 90, 120);
        [3, 4, 5].forEach((c) => setPx(buf, c, 7, 150, 50, 0));
        if (f2) { setPx(buf, 0, 1, 255, 255, 120); setPx(buf, 8, 9, 255, 255, 120); }
        else { setPx(buf, 8, 1, 120, 255, 255); setPx(buf, 0, 9, 120, 255, 255); }
      } else {
        for (let y = 2; y <= 9; y++) {
          for (let x = 1; x <= 7; x++) {
            const dx = (x - 4) / (1.2 + (y - 2) * 0.25);
            const sway = Math.sin(t * 7 + y * 0.8) * 0.35;
            const d = Math.abs(dx + sway);
            if (d < 1 && (y > 3 || d < 0.55)) {
              if (d < 0.45 && y >= 5 && y <= 8) setPx(buf, x, y, 255, 245, 130);
              else if (d < 0.75 && y >= 4) setPx(buf, x, y, 255, 130, 15);
              else setPx(buf, x, y, 255, 40, 20);
            }
          }
        }
        setPx(buf, 4, f2 ? 1 : 2, 255, 200, 50);
      }
      break;
    }
  }
  return buf;
}

export function renderAudioSim(style: number, nowMs: number, gain: number): RGBFrame {
  const buf = createFrame();
  const t = nowMs / 1000;
  const gMul = Math.max(0.3, Math.min(1.8, gain / 100));
  const beat = Math.max(0, Math.sin(t * 4.2)) ** 2;
  const bands = Array.from({ length: W }, (_, b) => {
    const bass = Math.max(0, 1 - b / 5) * beat * 0.55;
    const wave = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * (2.5 + b * 0.6) + b));
    return Math.min(1, (bass + wave * 0.6) * (1 + b * 0.12) * gMul);
  });
  const colToBand = [7, 5, 3, 1, 0, 2, 4, 6, 8];
  const smoothVol = bands.reduce((a, b) => a + b, 0) / W;
  const smoothBass = (bands[0] + bands[1]) * 0.5;

  switch (style) {
    case 0: // Center-peaked Neon Spectrum
      for (let x = 0; x < W; x++) {
        const b = colToBand[x];
        const exactH = bands[b] * H;
        const fullH = Math.floor(exactH);
        const frac = exactH - fullH;
        for (let i = 0; i < fullH && i < H; i++) {
          const [r, g, bl] = hsvToRgb(t * 25 + x * 16 + i * 10, 238, 255);
          setPx(buf, x, H - 1 - i, r, g, bl);
        }
        if (fullH < H && frac > 0.05) {
          const [r, g, bl] = hsvToRgb(t * 25 + x * 16 + fullH * 10, 238, frac * 255);
          setPx(buf, x, H - 1 - fullH, r, g, bl);
        }
        setPx(buf, x, Math.max(0, H - 1 - Math.round(exactH)), 235, 245, 255);
      }
      break;
    case 1: { // Sonic Plasma
      const pt = t * (0.8 + smoothVol * 0.8);
      const boost = 0.45 + smoothVol * 0.55;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const v = Math.sin(x * 0.58 + pt * 1.3) + Math.sin(y * 0.48 - pt) +
            Math.sin(Math.hypot(x - 4, y - 5) * (0.85 + smoothBass * 0.45) - pt * 1.7);
          const [r, g, b] = hsvToRgb((v + 3) * 38 + pt * 28 + smoothBass * 45, 235, Math.max(45, (135 + 115 * Math.sin(v * 0.9)) * boost));
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    }
    case 2: { // Audio Lava
      const lt = t * 0.75;
      const rad = 1.6 + smoothBass * 1.8 + smoothVol;
      const bx = [4 + 2.7 * Math.sin(lt * 0.8), 4 + 2.9 * Math.cos(lt * 0.65 + 1.8), 4 + 2.4 * Math.sin(lt * 1.05 + 3.4)];
      const by = [5 + 4.1 * Math.cos(lt * 0.55), 5 + 3.9 * Math.sin(lt * 0.75 + 1.1), 5 + 3.7 * Math.cos(lt * 0.9 + 2.5)];
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          let f = 0;
          for (let i = 0; i < 3; i++) f += rad / ((x - bx[i]) ** 2 + (y - by[i]) ** 2 + 0.7);
          const [r, g, b] = hsvToRgb(195 + f * 28 + lt * 18 + smoothVol * 40, 235, Math.max(32, Math.min(255, (f - 0.45) * 195)));
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    }
    case 3: { // Pulse Nebula
      const nt = t * (0.85 + smoothVol * 0.65);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - 4, dy = y - 5;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const swirl = 0.5 + 0.5 * Math.sin(ang * 3 + r * 1.25 - nt * 2.2);
          const wave = 0.5 + 0.5 * Math.cos(r * 1.3 - nt * (1.8 + smoothBass * 1.5));
          const glow = (swirl * 0.55 + wave * 0.45) * (0.42 + smoothVol * 0.58 + smoothBass * 0.25);
          const [cr, cg, cb] = hsvToRgb(128 + r * 22 + swirl * 48 - nt * 24, 225, Math.max(38, Math.min(255, glow * 255)));
          setPx(buf, x, y, cr, cg, cb);
        }
      }
      break;
    }
  }
  return buf;
}

export function renderClockSim(style: number, nowMs: number, cfg: AppConfig, _weather: WeatherInfo): RGBFrame {
  const buf = createFrame();
  const d = new Date();
  const rawH = d.getHours();
  const hh = cfg.clock24h ? rawH : ((rawH % 12) || 12);
  const mm = d.getMinutes();
  const ss = d.getSeconds();
  const t = nowMs / 1000;

  const drawStacked = (c1: [number, number, number], c2: [number, number, number], barCol: [number, number, number], bar: boolean) => {
    drawDigit(buf, 1, 0, Math.floor(hh / 10), c1);
    drawDigit(buf, 5, 0, hh % 10, c1);
    drawDigit(buf, 1, 6, Math.floor(mm / 10), c2);
    drawDigit(buf, 5, 6, mm % 10, c2);
    if (bar) {
      const b = Math.floor((ss * W) / 60);
      for (let x = 0; x <= b && x < W; x++) {
        setPx(buf, x, 5, x === b ? 255 : barCol[0], x === b ? 255 : barCol[1], x === b ? 255 : barCol[2]);
      }
    } else if (ss % 2 === 0) {
      setPx(buf, 3, 5, barCol[0], barCol[1], barCol[2]);
      setPx(buf, 5, 5, barCol[0], barCol[1], barCol[2]);
    }
  };

  switch (style) {
    case 1: { // Aurora Digits
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const cur = Math.sin(x * 0.65 + t * 0.65 + Math.sin(y * 0.35 - t * 0.4));
          const rib = Math.exp(-(((y - 5 - cur * 2.2) * 0.42) ** 2));
          const shim = 0.65 + 0.35 * Math.sin(x * 1.2 - t * 1.5 + y * 0.4);
          const [r, g, b] = hsvToRgb(104 + cur * 26 + y * 6 + t * 4, 225, Math.min(96, Math.max(14, 18 + rib * shim * 78)));
          setPx(buf, x, y, r, g, b);
        }
      }
      const secCol = hsvToRgb(125 + 30 * Math.sin(t), 180, 120 + 135 * Math.abs(Math.sin(t * 2.2)));
      drawStacked([235, 252, 255], [175, 245, 235], secCol, false);
      break;
    }
    case 2: { // Nebula Pulse
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const dx = x - 4, dy = y - 5;
          const r = Math.hypot(dx, dy);
          const ang = Math.atan2(dy, dx);
          const wave = 0.5 + 0.5 * Math.sin(r * 1.25 - t * 1.6 + Math.cos(ang * 2 + t * 0.7));
          const [cr, cg, cb] = hsvToRgb(185 + r * 18 + t * 14 + wave * 32, 230, Math.min(88, Math.max(16, 20 + wave * 68)));
          setPx(buf, x, y, cr, cg, cb);
        }
      }
      const topCol = hsvToRgb(28 + 14 * Math.sin(t * 0.5), 70, 255);
      drawStacked(topCol, [255, 215, 245], hsvToRgb(t * 24, 210, 210), true);
      break;
    }
    default: { // Room Climate Split
      const slot = Math.floor(nowMs / 4000) % 3;
      if (slot === 0) {
        drawStacked([0, 225, 255], [255, 110, 210], [255, 220, 80], false);
      } else if (slot === 1) {
        drawText3x5(buf, 1, 0, 'TC', [255, 190, 60]);
        drawDigit(buf, 1, 6, 2, [40, 235, 140]);
        drawDigit(buf, 5, 6, 6, [40, 235, 140]);
        setPx(buf, 8, 6, 255, 220, 120);
      } else {
        drawText3x5(buf, 1, 0, 'RH', [120, 230, 255]);
        drawDigit(buf, 1, 6, 5, [50, 210, 255]);
        drawDigit(buf, 5, 6, 8, [50, 210, 255]);
        setPx(buf, 8, 10, 180, 240, 255);
      }
      break;
    }
  }
  return buf;
}

export function renderPomodoroSim(style: number, nowMs: number, pomo: PomodoroState): RGBFrame {
  const buf = createFrame();
  const frac = pomo.totalMs > 0 ? pomo.remainingMs / pomo.totalMs : 1;
  const isWork = pomo.phase === 0;
  const sand: [number, number, number] = isWork ? [255, 155, 35] : [40, 240, 175];

  switch (style) {
    case 0: { // Hourglass
      for (let x = 1; x <= 7; x++) { setPx(buf, x, 0, 75, 95, 130); setPx(buf, x, 10, 75, 95, 130); }
      const lw = [1,1,2,3,4,3,2,1,1], rw = [7,7,6,5,4,5,6,7,7];
      for (let i = 0; i < 9; i++) { setPx(buf, lw[i], i + 1, 75, 95, 130); setPx(buf, rw[i], i + 1, 75, 95, 130); }
      const top: number[][] = [], bot: number[][] = [];
      for (let y = 4; y >= 1; y--) for (let x = lw[y - 1] + 1; x <= rw[y - 1] - 1; x++) top.push([x, y]);
      for (let y = 9; y >= 6; y--) for (let x = lw[y - 1] + 1; x <= rw[y - 1] - 1; x++) bot.push([x, y]);
      const tc = Math.round(frac * top.length), bc = bot.length - tc;
      for (let i = 0; i < tc; i++) setPx(buf, top[i][0], top[i][1], sand[0], sand[1], sand[2]);
      for (let i = 0; i < bc; i++) setPx(buf, bot[i][0], bot[i][1], sand[0], sand[1], sand[2]);
      if (pomo.running) setPx(buf, 4, 5 + (Math.floor(nowMs / 180) % 2), 255, 255, 210);
      break;
    }
    case 1: { // Digits
      const sec = Math.ceil(pomo.remainingMs / 1000);
      const mm = Math.min(99, Math.floor(sec / 60)), ss = sec % 60;
      const c1: [number, number, number] = isWork ? [255, 100, 60] : [0, 240, 170];
      const c2: [number, number, number] = isWork ? [255, 200, 50] : [80, 200, 255];
      drawDigit(buf, 1, 0, Math.floor(mm / 10), c1); drawDigit(buf, 5, 0, mm % 10, c1);
      drawDigit(buf, 1, 6, Math.floor(ss / 10), c2); drawDigit(buf, 5, 6, ss % 10, c2);
      break;
    }
    case 2: { // Perimeter ring
      const perim: [number, number][] = [
        [4,0],[5,0],[6,0],[7,0],[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,6],[8,7],[8,8],[8,9],[8,10],
        [7,10],[6,10],[5,10],[4,10],[3,10],[2,10],[1,10],[0,10],[0,9],[0,8],[0,7],[0,6],[0,5],[0,4],[0,3],[0,2],[0,1],[0,0],[1,0],[2,0],[3,0]
      ];
      const lit = Math.round(frac * 36);
      perim.forEach(([x, y], i) => {
        if (i < lit) { const [r, g, b] = hsvToRgb((isWork ? 10 : 115) + i * 3, 235, 245); setPx(buf, x, y, r, g, b); }
        else setPx(buf, x, y, 12, 12, 18);
      });
      for (let y = 4; y <= 6; y++) for (let x = 3; x <= 5; x++) setPx(buf, x, y, isWork ? 160 : 20, isWork ? 30 : 160, 90);
      break;
    }
    case 3: { // Zen breathing focus
      const br = 0.45 + 0.55 * Math.sin(nowMs / 950);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const glow = Math.max(0, 1 - Math.hypot((x - 4) / 4.5, (y - 5) / 5.5) * 0.72);
          const [r, g, b] = hsvToRgb(isWork ? 165 - frac * 35 : 108, 195, glow * br * 215);
          setPx(buf, x, y, r, g, b);
        }
      }
      break;
    }
  }
  return buf;
}

export function renderTextSim(style: number, nowMs: number, cfg: AppConfig, texts: TextItem[]): RGBFrame {
  const buf = createFrame();
  const item = texts[cfg.activeTextIdx] || texts[0] || { line1: 'HELLO', line2: 'MATRIX' };
  const l1 = item.line1 || ' ';
  const l2 = item.line2 || '';
  const hex2rgb = (hex: number): [number, number, number] => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
  const c1 = hex2rgb(cfg.textColor1);
  const c2 = hex2rgb(cfg.textColor2);
  const stepMs = Math.max(35, 150 - cfg.textSpeed * 1.15);

  if (style === 2 || style === 3) {
    let comb = l2 ? `${l1} ${l2} ` : `${l1} `;
    if (comb.length % 2 !== 0) comb += ' ';
    const pairs = Math.max(1, comb.length / 2);
    if (style === 3) {
      const t = nowMs / 900;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const [r, g, b] = hsvToRgb(Math.sin(x * 0.6 + t) * 45 + Math.cos(y * 0.5 - t) * 45 + t * 30, 220, 48);
        setPx(buf, x, y, r, g, b);
      }
    }
    const scrollY = Math.floor(nowMs / stepMs) % (pairs * 6);
    for (let p = 0; p < pairs + 2; p++) {
      const idx = p % pairs;
      const y = p * 6 - scrollY;
      if (y > H || y + 5 < 0) continue;
      const colA = style === 3 ? [255, 255, 255] as [number, number, number] : hsvToRgb(nowMs / 30 + idx * 36, 235, 255);
      const colB = style === 3 ? hsvToRgb(nowMs / 30 + 120, 220, 255) : hsvToRgb(nowMs / 30 + idx * 36 + 48, 235, 255);
      drawChar4x5(buf, 0, y, comb[idx * 2], colA);
      drawChar4x5(buf, 5, y, comb[idx * 2 + 1], colB);
    }
    return buf;
  }

  if (style === 4) {
    const comb = l2 ? `${l1} ${l2}` : l1;
    const span = measureText3x5(comb) * 1.4 + W + 4;
    const off = Math.floor(nowMs / (stepMs * 0.9)) % Math.round(span);
    drawText3x5(buf, W - off, 3, comb, [255, 255, 255], true, nowMs / 30);
    return buf;
  }

  const w1 = measureText3x5(l1), w2 = measureText3x5(l2);
  const maxW = Math.max(w1, w2);
  const span = Math.max(W + 4, maxW + W + 6);
  const off = Math.floor(nowMs / stepMs) % span;
  const x1 = maxW > W ? W - off : Math.floor((W - w1) / 2);
  const x2 = maxW > W ? W - off : Math.floor((W - w2) / 2);
  const rainbow = style === 0;
  const colTop: [number, number, number] = style === 5 ? [255, 200, 130] : c1;
  const colBot: [number, number, number] = style === 5 ? [220, 140, 75] : c2;
  drawText3x5(buf, x1, 0, l1, colTop, rainbow, nowMs / 35);
  drawText3x5(buf, x2, 6, l2, colBot, rainbow, nowMs / 35 + 90);
  return buf;
}

export function renderCustomSim(style: number, nowMs: number, cfg: AppConfig): RGBFrame {
  const buf = createFrame();
  if (style === 1) {
    setPx(buf, 0, 0, 255, 0, 0);
    setPx(buf, 8, 0, 0, 255, 0);
    setPx(buf, 0, 10, 0, 0, 255);
    setPx(buf, 8, 10, 255, 255, 0);
    setPx(buf, 4, 5, 255, 255, 255);
  } else if (style === 2) {
    const r = (cfg.textColor1 >> 16) & 255, g = (cfg.textColor1 >> 8) & 255, b = cfg.textColor1 & 255;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) setPx(buf, x, y, r, g, b);
  } else {
    const ang = nowMs / 450;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const r = Math.hypot(x - 4, y - 5);
        const a = Math.atan2(y - 5, x - 4);
        const diff = ((ang - a) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
        if (r < 4.5 && diff < 1.1) {
          const v = Math.round((1 - diff / 1.1) * 180);
          setPx(buf, x, y, 0, v, v);
        }
      }
    }
    setPx(buf, 4, 5, 0, 255, 220);
  }
  return buf;
}

export function renderModeStyleSim(
  mode: DisplayMode,
  style: number,
  nowMs: number,
  cfg: AppConfig,
  pomo: PomodoroState,
  texts: TextItem[],
  weather: WeatherInfo
): RGBFrame {
  switch (mode) {
    case DisplayMode.ART: return renderArtSim(style, nowMs, cfg.artSpeed);
    case DisplayMode.AUDIO: return renderAudioSim(style, nowMs, cfg.audioGain);
    case DisplayMode.CLOCK: return renderClockSim(style, nowMs, cfg, weather);
    case DisplayMode.POMODORO: return renderPomodoroSim(style, nowMs, pomo);
    case DisplayMode.TEXT: return renderTextSim(style, nowMs, cfg, texts);
    case DisplayMode.CUSTOM: return renderCustomSim(style, nowMs, cfg);
    default: return renderArtSim(0, nowMs, cfg.artSpeed);
  }
}
