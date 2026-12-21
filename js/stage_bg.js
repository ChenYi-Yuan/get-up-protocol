// 整合 LV.01 ~ LV.05 五關 ASCII 動態背景循環（20 秒無縫循環＋離屏 20FPS 快取）

const LOOP = 20;
const TAU = Math.PI * 2;
const BG = "#070A05";
const RAMP = ["#0B1007", "#111A0A", "#18230E", "#1F2D12", "#283A17", "#32481C", "#3E5822", "#4B6A28", "#5A7E2E"];
const HI = ["#7E9A24", "#A2C21C", "#C9EC12"];
const PUR = ["#3A2470", "#5A3AAE", "#7E4EE7", "#A98BFF"];

const fr = (x) => x - Math.floor(x);
const hash = (a, b = 0, c = 0) => fr(Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const shade = (I) => RAMP[Math.min(RAMP.length - 1, Math.floor(clamp(I, 0, 1) * RAMP.length))];

function uiMask(u, v) {
  let m = 1;
  const cx = Math.abs(u - 0.5);
  m *= 1 - 0.55 * (1 - sstep(0.12, 0.24, cx)) * sstep(0.12, 0.3, v);
  if (u > 0.2 && u < 0.8 && v < 0.14) m *= 0.45;
  if (u > 0.23 && u < 0.77 && v > 0.88) m *= 0.4;
  return m;
}

export class StageBackground {
  constructor(width = 1920, height = 960) {
    this.W = width;
    this.H = height;
    this.CW = 12;
    this.CH = 24;
    this.FONT = 24;
    this.COLS = Math.floor(this.W / this.CW); // 160
    this.ROWS = Math.floor(this.H / this.CH); // 40
    this.AX = this.CW / this.CH;              // 0.5

    this.canvas = document.createElement("canvas");
    this.canvas.width = this.W;
    this.canvas.height = this.H;
    this.ctx = this.canvas.getContext("2d");

    this._lastDrawMs = 0;
    this._lastStageId = -1;

    this._scenes = {
      1: this._createLV01(),
      2: this._createLV02(),
      3: this._createLV03(),
      4: this._createLV04(),
      5: this._createLV05()
    };
  }

  /**
   * 取得當前關卡的背景離屏 canvas（內建 20 FPS 節流快取）
   * opts.doorOpen: 第 3 關電梯門開啟進度 (0 = 緊閉, 1 = 全開)
   */
  getCanvas(stageId, timeSec, opts = {}) {
    const cellFn = this._scenes[stageId];
    if (!cellFn) return null;

    const nowMs = performance.now();
    if (stageId !== this._lastStageId || nowMs - this._lastDrawMs >= 50) {
      this._lastStageId = stageId;
      this._lastDrawMs = nowMs;
      this._draw(cellFn, timeSec % LOOP, opts);
    }
    return this.canvas;
  }

  _draw(cellFn, t, opts) {
    const { ctx: g, W, H, COLS, ROWS, CW, CH, FONT } = this;
    g.fillStyle = BG;
    g.fillRect(0, 0, W, H);
    g.font = `700 ${FONT}px "Cubic 11", "Courier New", Consolas, monospace`;
    g.textBaseline = "top";

    const buckets = new Map();
    for (let y = 0; y < ROWS; y++) {
      const v = y / ROWS;
      for (let x = 0; x < COLS; x++) {
        const res = cellFn(x, y, t, opts);
        if (!res || res[0] === " ") continue;
        const [c, I, col, forceBright] = res;
        const m = forceBright ? 1 : uiMask(x / COLS, v);
        const effI = I * m;
        if (effI < 0.03) continue;

        const k = col && (forceBright || m > 0.68) ? col : shade(effI * 0.95);
        let b = buckets.get(k);
        if (!b) buckets.set(k, (b = []));
        b.push(c, x * CW, y * CH);
      }
    }

    for (const [k, a] of buckets) {
      g.fillStyle = k;
      for (let i = 0; i < a.length; i += 3) {
        g.fillText(a[i], a[i + 1], a[i + 2]);
      }
    }
  }

  /* ================= LV.01 潛進數位基地 ================= */
  _createLV01() {
    const { COLS, ROWS } = this;
    const GY = Math.round(ROWS * 0.78);
    const mkTowers = (seed, minW, maxW, minH, maxH, gap) => {
      const a = [];
      let x = -2, i = 0;
      while (x < COLS + 2) {
        const w = minW + Math.floor(hash(seed, i) * (maxW - minW + 1));
        a.push({ x, w, h: minH + Math.floor(hash(seed, i, 7) * (maxH - minH + 1)), id: i });
        x += w + gap + Math.floor(hash(seed, i, 9) * 3);
        i++;
      }
      return a;
    };
    const FAR = mkTowers(3, 9, 16, 10, 22, 1);
    const NEAR = mkTowers(11, 10, 18, 8, 20, 2);
    const PIL = [Math.round(COLS * 0.2), Math.round(COLS * 0.8)];
    const BEAMS = [0.3, 0.45, 0.6, 0.75];
    const CLOUDS = [
      { x: 8, y: 3, w: 30, s: 1 }, { x: 60, y: 7, w: 22, s: 2 },
      { x: 105, y: 2, w: 36, s: 1 }, { x: 38, y: 10, w: 18, s: 2 }, { x: 135, y: 5, w: 26, s: 1 }
    ];
    const LOBES = [[0, 0, 0.5], [-0.28, 0.6, 0.32], [0.3, 0.4, 0.38]];

    const tower = (L, x, y, t, near) => {
      const sw = Math.round(Math.sin((TAU * t) / LOOP) * (near ? 0.6 : 1.2));
      const wx = x + sw, h = GY - y;
      if (h < 1) return null;
      for (const b of L) {
        if (wx < b.x || wx >= b.x + b.w || h > b.h) continue;
        const lx = wx - b.x;
        if (h === b.h) return [lx === 0 || lx === b.w - 1 ? "+" : "=", near ? 0.85 : 0.62, null];
        if (lx === 0 || lx === b.w - 1) return ["|", near ? 0.78 : 0.56, null];
        if (h % 4 === 0) return ["-", near ? 0.6 : 0.42, null];
        if (lx === b.w - 2) return ["%", near ? 0.3 : 0.22, null];
        if (lx % 3 === 1 && h % 4 === 2) {
          const r = hash(b.id * 9 + lx, h, near ? 1 : 2), dim = near ? 0.34 : 0.26;
          if (r < 0.5) {
            const k = 1 + Math.floor(hash(r, 3) * 2);
            const e = sstep(-0.15, 0.15, Math.sin((TAU * k * t) / LOOP + r * 97));
            if (e > 0.5) return ["#", 0.95, r < 0.04 ? HI[2] : r < 0.16 ? HI[1] : HI[0]];
            if (e > 0.05) return ["#", dim + (0.75 - dim) * e * 2, null];
          }
          return ["#", dim, null];
        }
        if (near && b.id % 3 === 1 && h >= 6 && h <= 7 && lx > 2 && lx < b.w - 3) return ["=", 0.7, HI[0]];
        const ramp = near ? ".:-=" : ".,:-";
        const i = Math.floor((1 - lx / b.w) * 3) + (hash(wx >> 1, y) > 0.7 ? 1 : 0);
        return [ramp[Math.min(3, i)], near ? 0.24 : 0.17, null];
      }
      return null;
    };

    const cloud = (x, y, t) => {
      const SPAN = COLS + 60;
      for (const c of CLOUDS) {
        const cx = ((c.x + (t / LOOP) * c.s * SPAN) % SPAN) - 30;
        let best = 9;
        for (const [ox, oy, sc] of LOBES) {
          const dx = (x - (cx + ox * c.w)) / (c.w * 0.5 * sc);
          const dy = (y - c.y + oy * 3) / (3.4 * sc);
          best = Math.min(best, dx * dx + dy * dy);
        }
        best += hash(x >> 1, y, 8) * 0.25;
        if (best < 1) {
          const k = Math.min(3, Math.floor((1 - best) * 5));
          return [":-=+"[k], 0.34 + 0.1 * k, null];
        }
      }
      return null;
    };

    return (x, y, t) => {
      let o = null;
      if (y < GY && hash(x, y, 3) > 0.978) {
        const tw = Math.sin((TAU * (2 + Math.floor(hash(y, x, 5) * 4)) * t) / LOOP + hash(y, x) * 9);
        if (tw > -0.3) o = [tw > 0.6 ? "*" : ".", tw > 0.6 ? 0.7 : 0.4, tw > 0.6 ? HI[0] : null];
      }
      const cl = cloud(x, y, t);
      if (cl) o = cl;
      let b = tower(FAR, x, y, t, 0);
      if (b) o = b;
      b = tower(NEAR, x, y, t, 1);
      if (b) o = b;

      const top = Math.round(GY * 0.22);
      for (const px of PIL) {
        if (Math.abs(x - px) <= 1 && y >= top && y < GY) {
          o = [x === px ? "#" : "|", 0.6, null];
          for (const bh of BEAMS) if (y === Math.round(top + (GY - top) * bh)) o = ["@", 0.95, HI[0]];
        }
      }
      if (x > PIL[0] + 1 && x < PIL[1] - 1) {
        BEAMS.forEach((bh, i) => {
          if (y !== Math.round(top + (GY - top) * bh)) return;
          const ph = fr(t / 5 - i * 0.12);
          const on = sstep(0, 0.08, ph) * (1 - sstep(0.55, 0.75, ph));
          if (on > 0.05) o = ["=", 0.55 + 0.45 * on, on > 0.5 ? HI[0] : null];
        });
      }

      const sx = fr(t / 5) * (COLS + 30) - 15, d = x - sx;
      if (y < GY && d <= 0 && d > -10) {
        const k = 1 + d / 10;
        if (d > -1) o = ["|", 1, HI[1]];
        else if (o) o = [o[0], Math.max(o[1], 0.35 + 0.4 * k), k > 0.6 ? HI[0] : o[2]];
        else if (hash(x, y) > 0.55) o = [":", 0.18 + 0.3 * k, null];
      }

      if (y >= GY) {
        const m = Math.floor(t * 6), dpt = y - GY;
        if (dpt === 0) o = ["=", 0.72, null];
        else if (dpt === 1) o = [(x + m) % 6 === 0 ? "+" : "-", 0.5, null];
        else if (dpt === 2) o = ["=", 0.62, null];
        else {
          o = [hash((x + m) % 120, y) > 0.45 ? ":" : ".", 0.2 + 0.02 * dpt, null];
          if (dpt === 4 && (x + m) % 12 < 7) o = ["=", 0.85, HI[0]];
          if (dpt === 6 && (x + m * 2) % 24 < 12) o = ["-", 0.55, null];
          if (y === ROWS - 1) o = ["=", 0.5, null];
        }
      }
      return o;
    };
  }

  /* ================= LV.02 尋找道具 ================= */
  _createLV02() {
    const { COLS, ROWS, AX } = this;
    const GY = Math.round(ROWS * 0.84);
    const CHX = Math.round(COLS * 0.17), CHY = Math.round(ROWS * 0.24);
    const RACKS = [];
    let rx = 1, ri = 0;
    while (rx < COLS - 4) {
      const w = 12 + Math.floor(hash(21, ri) * 6);
      RACKS.push({ x: rx, w, top: 4 + Math.floor(hash(22, ri) * 5), id: ri });
      rx += w + 2;
      ri++;
    }

    const chipCell = (x, y, t) => {
      const dx = x - CHX, dy = y - CHY;
      if (Math.abs(dx) <= 7 && Math.abs(dy) <= 3) {
        if (Math.abs(dx) === 7 || Math.abs(dy) === 3) {
          return [Math.abs(dx) === 7 && Math.abs(dy) === 3 ? "+" : Math.abs(dy) === 3 ? "=" : "|", 0.95, HI[1]];
        }
        if (dy === 0 && dx >= -3 && dx <= 3) return ["DECRYPT"[dx + 3], 1, HI[2]];
        const p = 0.5 + 0.5 * Math.sin((TAU * 4 * t) / LOOP);
        return ["#", 0.7 + 0.3 * p, p > 0.5 ? HI[1] : HI[0]];
      }
      if ((Math.abs(dy) === 4 || Math.abs(dy) === 5) && Math.abs(dx) <= 6 && dx % 2 === 0) return ["|", 0.8, HI[0]];
      if (Math.abs(dx) >= 8 && Math.abs(dx) <= 9 && Math.abs(dy) <= 2 && dy % 2 === 0) return ["-", 0.8, HI[0]];
      const br = 0.55 + 0.35 * Math.sin((TAU * 2 * t) / LOOP);
      if (Math.abs(dx) === 12 && Math.abs(dy) >= 4 && Math.abs(dy) <= 6) return ["|", br, HI[0]];
      if (Math.abs(dy) === 6 && Math.abs(dx) >= 9 && Math.abs(dx) <= 12) return ["=", br, HI[0]];
      return null;
    };

    let PT = -1;
    const PM = new Map();

    return (x, y, t) => {
      let o = null;
      if (y === 1) o = ["=", 0.45, null];
      else if (y === 2 && x % 18 === 9) o = ["V", 0.5, null];

      for (const r of RACKS) {
        if (x < r.x || x >= r.x + r.w || y < r.top || y >= GY) continue;
        const lx = x - r.x, ly = y - r.top;
        if (lx === 0 || lx === r.w - 1) { o = ["|", 0.72, null]; break; }
        if (ly === 0) { o = ["=", 0.8, null]; break; }
        if (ly % 5 === 0) { o = ["=", 0.6, null]; break; }
        const shelf = Math.floor(ly / 5), row = ly % 5, slot = Math.floor((lx - 1) / 4), sx = (lx - 1) % 4;
        const r0 = hash(r.id, shelf, slot);
        if (r0 < 0.62 && row >= 2) {
          if (sx === 0) o = ["[", 0.5, null];
          else if (sx === 3) o = ["]", 0.5, null];
          else if (row === 3 && sx === 1 && r0 < 0.3) {
            const e = r0 < 0.15 ? sstep(-0.15, 0.15, Math.sin((TAU * (1 + (Math.floor(r0 * 20) % 2)) * t) / LOOP + r0 * 97)) : 0;
            o = e > 0.5 ? ["#", 0.95, HI[0]] : ["#", 0.32 + 0.4 * e, null];
          } else {
            o = [row === 2 ? "=" : ":", 0.3, null];
          }
          break;
        }
        o = [hash(x, y) > 0.6 ? ":" : ".", 0.16, null];
        break;
      }

      if (t !== PT) {
        PT = t;
        PM.clear();
        for (let i = 0; i < 70; i++) {
          const px = Math.floor(hash(i, 1) * COLS), k = 1 + Math.floor(hash(i, 2) * 2);
          PM.set(Math.floor(GY - fr((k * t) / LOOP + hash(i, 3)) * (GY + 2)) * COLS + px, i);
        }
      }
      const pi = PM.get(y * COLS + x);
      if (pi !== undefined) o = [hash(pi, 4) > 0.7 ? "*" : ".", 0.6, hash(pi, 4) > 0.7 ? HI[0] : null];

      const dd = Math.hypot((x - CHX) * AX * 1.15, y - CHY);
      for (let k = 0; k < 2; k++) {
        const ph = fr(t / 2.5 + k * 0.5), R = 4.5 + ph * 16;
        if (Math.abs(dd - R) < 0.55) {
          const L = (1 - ph) * 0.85;
          if (L > 0.08) o = [L > 0.45 ? "=" : ":", 0.3 + L, L > 0.45 ? HI[0] : null];
        }
      }
      if (dd < 6.5 && !o) o = [".", 0.3, null];
      const c = chipCell(x, y, t);
      if (c) o = c;

      if (y >= GY) {
        const m = Math.floor(t * 4), dpt = y - GY;
        if (dpt === 0) o = ["=", 0.78, null];
        else if (dpt === 1) o = [(x + m) % 4 === 0 ? "#" : "=", 0.6, (x + m) % 4 === 0 ? HI[0] : null];
        else if (dpt === 2) o = ["=", 0.62, null];
        else {
          o = [x % 8 === 0 ? "|" : hash(x, y) > 0.5 ? ":" : ".", x % 8 === 0 ? 0.4 : 0.2, null];
          if (y === ROWS - 1) o = ["=", 0.5, null];
        }
      }
      return o;
    };
  }

  /* ================= LV.03 開啟機關（支援通關後電梯門打開） ================= */
  _createLV03() {
    const { COLS, ROWS, AX } = this;
    const GY = Math.round(ROWS * 0.86);
    const GEARS = [
      { x: COLS * 0.15, y: ROWS * 0.46, R: 8, n: 14, dir: 1 },
      { x: COLS * 0.85, y: ROWS * 0.46, R: 8, n: 14, dir: -1 },
      { x: COLS * 0.27, y: ROWS * 0.22, R: 4.5, n: 8, dir: -2 },
      { x: COLS * 0.73, y: ROWS * 0.72, R: 4.5, n: 8, dir: 2 }
    ];
    const DX0 = Math.round(COLS * 0.36), DX1 = Math.round(COLS * 0.64), DY0 = Math.round(ROWS * 0.12), DY1 = GY;

    const gearCell = (G, x, y, t) => {
      const dx = (x - G.x) * AX, dy = y - G.y, r = Math.hypot(dx, dy);
      if (r > G.R + 1.6) return null;
      const a = Math.atan2(dy, dx) - (G.dir * TAU * t) / LOOP;
      if (r > G.R) return fr((a * G.n) / TAU) < 0.45 ? ["#", 0.72, null] : null;
      if (r > G.R - 1.1) return ["=", 0.85, null];
      if (r < 1.3) return ["@", 0.95, HI[0]];
      if (r < 2.1) return ["+", 0.6, null];
      const sp = fr((a * 6) / TAU);
      if (sp < 0.07 || sp > 0.93) {
        const aa = Math.abs(Math.sin(a));
        return [aa > 0.7 ? "|" : aa < 0.35 ? "-" : "/", 0.62, null];
      }
      return [":", 0.2, null];
    };

    return (x, y, t, opts = {}) => {
      let o = null;
      const px = x % 20, py = y % 8;
      if (px === 0 || py === 0) o = [px === 0 && py === 0 ? "+" : px === 0 ? "|" : "-", 0.3, null];
      else if ((px === 2 || px === 18) && (py === 2 || py === 6)) o = [".", 0.32, null];
      else o = [hash(x, y) > 0.75 ? ":" : " ", 0.13, null];

      for (const [py0, sp] of [[Math.round(ROWS * 0.2), 2], [Math.round(ROWS * 0.68), 3]]) {
        if (y === py0 - 1 || y === py0 + 1) o = ["=", 0.62, null];
        if (y === py0) {
          o = ["-", 0.38, null];
          const p = (x + Math.floor((t / LOOP) * sp * COLS)) % 26;
          if (p < 3) o = [p === 2 ? "*" : "o", 0.9, HI[0]];
        }
        if ((y === py0 - 1 || y === py0 + 1) && x % 26 === 13) o = ["#", 0.7, null];
      }

      for (const vx of [Math.round(COLS * 0.06), Math.round(COLS * 0.94)]) {
        if (x === vx - 1 || x === vx + 1) o = ["|", 0.55, null];
        if (x === vx) {
          o = [":", 0.3, null];
          const p = (y + Math.floor((t / LOOP) * 2 * ROWS)) % 12;
          if (p < 2) o = ["o", 0.85, HI[0]];
        }
      }

      for (const G of GEARS) {
        const c = gearCell(G, x, y, t);
        if (c) o = c;
      }

      for (const [pxx, ph] of [[DX0 - 4, 0], [DX1 + 4, 0.5]]) {
        const ext = Math.round(ROWS * 0.18 * (0.5 + 0.5 * Math.sin(TAU * ((2 * t) / LOOP + ph))));
        const top = Math.round(ROWS * 0.2), cyl = top + 8;
        if (Math.abs(x - pxx) === 2 && y >= top && y <= cyl) o = ["|", 0.7, null];
        if (Math.abs(x - pxx) < 2 && y === top) o = ["=", 0.7, null];
        if (Math.abs(x - pxx) < 2 && y > top && y <= cyl) o = [":", 0.32, null];
        if (x === pxx && y > cyl && y <= cyl + ext) o = ["|", 0.85, HI[0]];
        if (Math.abs(x - pxx) <= 2 && y === cyl + ext + 1) o = ["=", 0.9, HI[0]];
      }

      // === 中央電梯門（支援 doorOpen: 0 → 1 往兩側滑開） ===
      if (x >= DX0 && x <= DX1 && y >= DY0 && y < DY1) {
        const ly = y - DY0;
        const mid = Math.round((DX0 + DX1) / 2);
        const halfW = mid - DX0 - 1;
        const doorOpen = clamp(opts.doorOpen || 0, 0, 1);
        const slide = Math.round(doorOpen * halfW);
        const leftEdge = mid - slide;
        const rightEdge = mid + slide;

        if (x === DX0 || x === DX1) {
          o = ["#", 0.85, doorOpen > 0.05 ? HI[0] : null];
        } else if (y === DY0) {
          o = ["=", 0.9, doorOpen > 0.05 ? HI[1] : null];
        } else if (doorOpen > 0.02 && x > leftEdge && x < rightEdge) {
          // 門縫打開後的通道光芒
          const distFromMid = Math.abs(x - mid) / Math.max(1, slide);
          const beam = 1 - distFromMid * 0.7;
          if (y === DY0 + 2 && Math.abs(x - mid) <= 4) {
            o = ["OPEN_GATE"[x - mid + 4] || " ", 1, HI[2], true];
          } else if (distFromMid < 0.25) {
            o = [":", 0.95, HI[2], true];
          } else if (distFromMid < 0.65) {
            o = ["|", 0.75 * beam, HI[1], true];
          } else {
            o = [".", 0.55 * beam, HI[0], true];
          }
        } else if (x === leftEdge || x === rightEdge) {
          // 門片內緣高亮邊框
          o = ["|", 1, HI[1], doorOpen > 0.02];
        } else {
          // 左右兩扇滑動中的門片本體
          const isRight = x > mid;
          const panelX = isRight ? x - slide : x + slide;
          const lx = panelX - DX0;
          o = [(lx + ly) % 6 < 3 !== isRight ? "/" : "\\", 0.26, null];
          if (ly % 7 === 3 && (panelX === DX0 + 2 || panelX === DX1 - 2)) o = ["@", 0.6, null];
          if (Math.abs(panelX - mid) === 2 && ly % 4 === 2) {
            const k = Math.floor((DY1 - y) / 4), n = Math.floor((DY1 - DY0) / 4);
            const lit = doorOpen > 0.02 || fr(t / LOOP) * (n + 3) > k;
            o = lit ? ["#", 1, HI[1]] : ["#", 0.35, null];
          }
        }
      }

      if (y >= GY) {
        const dpt = y - GY;
        if (dpt === 0) o = ["=", 0.8, null];
        else if (dpt === 1) o = [x % 4 < 2 ? "/" : " ", 0.5, null];
        else if (dpt === 2) o = ["=", 0.6, null];
        else o = [x % 3 === 0 ? "|" : ".", x % 3 === 0 ? 0.32 : 0.18, null];
      }
      return o;
    };
  }

  /* ================= LV.04 密碼解鎖 ================= */
  _createLV04() {
    const { COLS, ROWS, AX } = this;
    const GY = Math.round(ROWS * 0.88);
    const DCX = COLS / 2, DCY = ROWS * 0.47;
    const HEX = "0123456789ABCDEF";
    const KP = [
      { x: Math.round(COLS * 0.14), y: Math.round(ROWS * 0.3) },
      { x: Math.round(COLS * 0.86), y: Math.round(ROWS * 0.3) }
    ];
    const KEYS = "123456789*0#";

    const keypad = (P, x, y, t, side) => {
      const lx = x - P.x + 10, ly = y - P.y;
      if (lx < 0 || lx > 20 || ly < -2 || ly > 17) return null;
      if (ly === -2 || ly === 17) return ["=", 0.7, null];
      if (lx === 0 || lx === 20) return ["|", 0.65, null];
      if (ly < 0) return null;
      const col = Math.floor((lx - 1) / 6.4), row = Math.floor(ly / 4.25);
      const kx = lx - 1 - Math.round(col * 6.4), ky = ly - Math.round(row * 4.25);
      if (col > 2 || row > 3) return null;
      const id = row * 3 + col, seq = Math.floor(t * 1.5 + side * 7) % 12;
      const hit = Math.floor(hash(seq, side, 5) * 12) === id;
      if (ky === 0 || ky === 3) return kx >= 0 && kx <= 5 ? ["-", hit ? 0.95 : 0.5, hit ? HI[0] : null] : null;
      if (kx === 0 || kx === 5) return ky > 0 && ky < 3 ? ["|", hit ? 0.95 : 0.5, hit ? HI[0] : null] : null;
      if (ky === 1 && kx === 2) return [KEYS[id], hit ? 1 : 0.55, hit ? HI[2] : null];
      if (ky > 0 && ky < 3 && kx > 0 && kx < 5) return [hit ? "#" : " ", hit ? 0.6 : 0, hit ? HI[0] : null];
      return null;
    };

    return (x, y, t) => {
      let o = null;
      const sp = 1 + Math.floor(hash(x, 9) * 2);
      const off = Math.floor((t / LOOP) * sp * ROWS * 2);
      const v = hash(x, (y - off + ROWS * 40) % (ROWS * 2));
      if (x % 2 === 0 && v > 0.55) o = [HEX[Math.floor(v * 16) % 16], v > 0.93 ? 0.42 : 0.17, null];

      const dx = (x - DCX) * AX, dy = y - DCY, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r < 17.5 && r > 16.5) o = ["#", 0.72, null];
      else if (r <= 16.5 && r > 15.6) o = ["=", 0.5, null];
      if (r < 16.5) {
        for (const [R, dir, n] of [[14.2, 1, 24], [11.2, -1, 18], [8.2, 1, 12]]) {
          if (Math.abs(r - R) < 0.6) {
            const aa = a - (dir * TAU * t) / LOOP, s = fr((aa * n) / TAU);
            o = s < 0.18 ? [String(Math.floor(fr(aa / TAU) * n) % 10), 0.8, null] : [s < 0.5 ? "-" : ".", 0.35, null];
          } else if (Math.abs(r - R + 1.4) < 0.45) {
            o = ["=", 0.5, null];
          }
        }
        if (r < 5.6 && r > 4.8) o = ["#", 0.85, HI[0]];
        if (r < 4.8) {
          const sp2 = fr(((a + (TAU * 2 * t) / LOOP) * 4) / TAU);
          o = sp2 < 0.12 ? ["+", 0.7, null] : [":", 0.25, null];
        }
        if (r < 1.4) o = ["@", 1, HI[1]];
      }
      if (Math.abs(x - DCX) <= 1 && y === Math.round(DCY - 17.6)) o = ["V", 1, HI[1]];

      KP.forEach((P, i) => {
        const c = keypad(P, x, y, t, i);
        if (c) o = c;
      });

      const row = 2, cx0 = Math.round(COLS / 2 - 17);
      if (y === row && x >= cx0 && x < cx0 + 34) {
        const i = x - cx0, slot = Math.floor(i / 4), sx = i % 4;
        if (i < 2) o = [">", 0.8, HI[0]];
        else if (slot >= 1 && slot <= 6 && sx >= 1 && sx <= 2) {
          const filled = t > slot * 2.5, blink = t > 16 && Math.floor(t * 4) % 2 === 0;
          o = filled ? [String(Math.floor(hash(slot, 7) * 10)), blink ? 1 : 0.9, HI[blink ? 2 : 1]] : ["_", 0.5, null];
        }
      }
      if ((y === row - 1 || y === row + 1) && x >= cx0 - 1 && x <= cx0 + 34) o = ["=", 0.55, null];

      if (y >= GY) {
        const dpt = y - GY, m = Math.floor(t * 3);
        if (dpt === 0) o = ["=", 0.8, null];
        else if (dpt === 1) o = [(x + m) % 10 === 0 ? "#" : "-", 0.55, (x + m) % 10 === 0 ? HI[0] : null];
        else o = [x % 6 === 0 ? "|" : hash(x, y) > 0.5 ? ":" : ".", x % 6 === 0 ? 0.35 : 0.18, null];
      }
      return o;
    };
  }

  /* ================= LV.05 找到母體 ================= */
  _createLV05() {
    const { COLS, ROWS, AX } = this;
    const GY = Math.round(ROWS * 0.88);
    const CX = COLS / 2, CY = ROWS * 0.4;
    const TOWERS = [];
    let tx = 0, ti = 0;
    while (tx < COLS) {
      const w = 9 + Math.floor(hash(51, ti) * 6);
      TOWERS.push({ x: tx, w, h: 8 + Math.floor(hash(52, ti) * 14), id: ti });
      tx += w + 1;
      ti++;
    }

    return (x, y, t) => {
      let o = null;
      const dx = (x - CX) * AX, dy = y - CY, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
      if (r > 14 && fr((a * 24) / TAU) < 0.035) o = [":", 0.2, null];
      else if (hash(x, y, 2) > 0.985) o = [".", 0.25, null];

      for (const b of TOWERS) {
        const h = GY - y;
        if (x < b.x || x >= b.x + b.w || h < 1 || h > b.h || Math.abs(x - CX) < 26) continue;
        const lx = x - b.x;
        if (h === b.h) o = [lx === 0 || lx === b.w - 1 ? "+" : "=", 0.7, null];
        else if (lx === 0 || lx === b.w - 1) o = ["|", 0.62, null];
        else if (h % 4 === 0) o = ["-", 0.5, null];
        else if (lx % 3 === 1 && h % 4 === 2) {
          const rr = hash(b.id * 9 + lx, h, 5);
          const e = rr < 0.5 ? sstep(-0.15, 0.15, Math.sin((TAU * (1 + (Math.floor(rr * 30) % 2)) * t) / LOOP + rr * 97)) : 0;
          o = e > 0.5 ? ["#", 0.95, HI[0]] : ["#", 0.3 + 0.4 * e, null];
        } else o = [hash(x, y) > 0.6 ? ":" : ".", 0.2, null];
      }

      for (const side of [-1, 1]) {
        const k = (x - CX) * side;
        if (k < 14 || k > COLS / 2) continue;
        const py = Math.round(CY + 3 + (k - 14) * 0.18);
        if (y === py - 1 || y === py + 1) o = ["=", 0.55, null];
        if (y === py) {
          o = ["-", 0.35, null];
          const p = (k + Math.floor((t / LOOP) * 3 * COLS)) % 18;
          if (p < 3) o = [p === 0 ? "*" : "o", 0.95, HI[0]];
        }
      }

      for (const [R, sp, tilt] of [[22, 1, 0.28], [26, -1, 0.2]]) {
        const ex = dx / R, ey = dy / (R * tilt), e = Math.hypot(ex, ey);
        if (Math.abs(e - 1) < (0.06 / tilt) * 0.5) {
          const ang = Math.atan2(ey, ex), q = fr(((ang - (sp * TAU * t) / LOOP) * 8) / TAU);
          o = q < 0.035 ? ["@", 0.95, HI[1]] : [".", 0.36, null];
        }
      }

      if (r > 9.5 && r < 14) {
        const q = ((2 / 3) * x * AX * 1.2) / 1.6;
        const qq = ((-1 / 3) * x * AX * 1.2 + (Math.sqrt(3) / 3) * y) / 1.6;
        const hx = Math.round(q), hy = Math.round(qq);
        const fx = Math.abs(q - hx), fy = Math.abs(qq - hy);
        const edge = Math.max(fx, fy, Math.abs(fx - fy)) > 0.36;
        const wave = 0.5 + 0.5 * Math.sin(a * 3 - (TAU * 2 * t) / LOOP);
        const shell = 1 - Math.abs(r - 11.75) / 2.25;
        if (edge) o = [(hx + hy) % 2 ? "/" : "\\", (0.35 + 0.55 * wave) * shell + 0.15, wave > 0.75 ? HI[0] : null];
        else if (!o || o[1] < 0.2) o = [".", 0.15, null];
      }
      if (Math.abs(r - 14) < 0.45) o = ["=", 0.62, null];

      if (r < 7.5) {
        const p = 0.5 + 0.5 * Math.sin((TAU * 4 * t) / LOOP), k = 1 - r / 7.5;
        const ramp = " .:-=+*#%@", i = Math.min(9, Math.floor((k * 0.85 + 0.15 * p) * 10));
        o = [ramp[i], 1, PUR[Math.min(3, Math.floor(k * 3.2 + p * 0.6))]];
        if (Math.abs(r - 7.2) < 0.35) o = ["#", 1, PUR[2]];
      }

      if (y >= GY) {
        const dpt = y - GY, m = Math.floor(t * 6);
        if (dpt === 0) o = ["=", 0.8, null];
        else if (dpt === 1) o = [(x + m) % 8 === 0 ? "+" : "-", 0.55, null];
        else {
          o = [hash((x + m) % 120, y) > 0.5 ? ":" : ".", 0.2, null];
          if (dpt === 3 && (Math.abs(x - CX) + m) % 10 < 5) o = ["=", 0.6, HI[0]];
        }
      }
      return o;
    };
  }
}
