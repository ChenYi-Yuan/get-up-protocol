// 第二關「尋找道具」：左右硬幣與鑰匙，雙手同時碰到就散開，收滿 3 組過關

const PALETTE = ["#D8FF02", "#6aff9b", "#8bff4d", "#ff52e5", "#a98bff"];
const TARGET_SETS = 3;

// 3 波道具出現位置（引導體驗者做 Y 字斜上 → 大字展開 → 高舉伸展）
const WAVES = [
  { lx: 0.24, ly: 0.34, rx: 0.76, ry: 0.34 },
  { lx: 0.20, ly: 0.46, rx: 0.80, ry: 0.46 },
  { lx: 0.28, ly: 0.26, rx: 0.72, ry: 0.26 }
];

function loadImage(src) {
  const img = new Image();
  img.src = src;
  return img;
}

export class Stage2Items {
  constructor() {
    this.coinImg = loadImage("./assets/item_coin.png");
    this.keyImg = loadImage("./assets/item_key.png");
    this.targetSets = TARGET_SETS;
    this.reset();
  }

  reset() {
    this.burstCount = 0;
    this.shards = [];
    this.comboCooldown = 0;
    const w0 = WAVES[0];
    this.items = [
      { id: "coin", side: "left",  nx: w0.lx, ny: w0.ly, active: true, scatterTimer: 0 },
      { id: "key",  side: "right", nx: w0.rx, ny: w0.ry, active: true, scatterTimer: 0 }
    ];
  }

  _getStageRect(w, h) {
    const targetAspect = 16 / 9;
    let drawH = h;
    let drawW = drawH * targetAspect;
    if (drawW > w) {
      drawW = w;
      drawH = drawW / targetAspect;
    }
    return { ox: (w - drawW) * 0.5, oy: (h - drawH) * 0.5, dw: drawW, dh: drawH };
  }

  update(dt, joints, canvasW, canvasH, isStage2Active) {
    this.comboCooldown = Math.max(0, this.comboCooldown - dt);

    for (let i = this.shards.length - 1; i >= 0; i--) {
      const s = this.shards[i];
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.95;
      s.vy = s.vy * 0.95 + 260 * dt;
      s.life -= s.decay * dt;
      if (s.life <= 0) this.shards.splice(i, 1);
    }

    // 未收滿 3 組前，散開 0.8 秒後在新位置重生下一組
    if (this.burstCount < this.targetSets) {
      const wave = WAVES[this.burstCount % WAVES.length];
      for (const it of this.items) {
        if (!it.active) {
          it.scatterTimer += dt;
          if (it.scatterTimer >= 0.8) {
            it.active = true;
            it.scatterTimer = 0;
            it.nx = it.side === "left" ? wave.lx : wave.rx;
            it.ny = it.side === "left" ? wave.ly : wave.ry;
          }
        }
      }
    }

    if (!isStage2Active || !joints?.l_wrist || !joints?.r_wrist) {
      return { burst: false, leftHit: false, rightHit: false };
    }

    const rect = this._getStageRect(canvasW, canvasH);
    const leftItem = this.items[0];
    const rightItem = this.items[1];
    const wrists = [joints.l_wrist, joints.r_wrist];
    const hitRadius = 0.14;

    const nearLeft = wrists.some((w) => Math.hypot(w[0] - leftItem.nx, w[1] - leftItem.ny) <= hitRadius);
    const nearRight = wrists.some((w) => Math.hypot(w[0] - rightItem.nx, w[1] - rightItem.ny) <= hitRadius);

    if (nearLeft && nearRight && this.comboCooldown <= 0 && leftItem.active && rightItem.active) {
      this.comboCooldown = 0.55;
      this.burstCount = Math.min(this.targetSets, this.burstCount + 1);

      for (const it of this.items) {
        it.active = false;
        it.scatterTimer = 0;
        const cx = rect.ox + it.nx * rect.dw;
        const cy = rect.oy + it.ny * rect.dh;
        this._spawnShards(cx, cy, it.id === "key" ? 1.35 : 1.0);
      }

      return { burst: true, leftHit: true, rightHit: true };
    }

    return { burst: false, leftHit: nearLeft, rightHit: nearRight };
  }

  _spawnShards(cx, cy, scaleX = 1.0) {
    const count = 48;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 220 + Math.random() * 640;
      this.shards.push({
        x: cx + (Math.random() - 0.5) * 60 * scaleX,
        y: cy + (Math.random() - 0.5) * 60,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 120,
        w: (14 + Math.random() * 26) * scaleX,
        h: 5 + Math.random() * 6,
        color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        life: 1.0,
        decay: 1.15 + Math.random() * 0.55
      });
    }
  }

  render(ctx, timeSec, hitState = { leftHit: false, rightHit: false }) {
    const { width: w, height: h } = ctx.canvas;
    const rect = this._getStageRect(w, h);

    for (const it of this.items) {
      if (!it.active) continue;
      const cx = rect.ox + it.nx * rect.dw;
      const cy = rect.oy + it.ny * rect.dh;
      const bob = Math.sin(timeSec * 4 + (it.side === "left" ? 0 : 1.5)) * 10;
      const isHit = it.side === "left" ? hitState.leftHit : hitState.rightHit;

      const img = it.id === "coin" ? this.coinImg : this.keyImg;
      const drawW = it.id === "coin" ? 165 : 230;
      const drawH = it.id === "coin" ? 165 : 120;

      ctx.save();
      ctx.strokeStyle = isHit ? "#D8FF02" : "rgba(106, 255, 155, 0.35)";
      ctx.lineWidth = isHit ? 4 : 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(cx, cy + bob, drawW * 0.56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (img.complete && img.naturalWidth > 0) {
        ctx.globalCompositeOperation = "screen";
        ctx.globalAlpha = isHit ? 1.0 : 0.9;
        ctx.drawImage(img, cx - drawW * 0.5, cy + bob - drawH * 0.5, drawW, drawH);
      }
      ctx.restore();
    }

    for (const s of this.shards) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.life);
      ctx.fillStyle = s.color;
      ctx.fillRect(s.x - s.w * 0.5, s.y - s.h * 0.5, s.w, s.h);
      ctx.restore();
    }
  }
}
