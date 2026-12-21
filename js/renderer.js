// 骨架連線定義（對應 sensor_c922.py 與 web_sensor.js 的 11~32 號關節）
const SKELETON_EDGES = [
  ["l_shoulder", "r_shoulder"],
  ["l_shoulder", "l_elbow"],
  ["l_elbow", "l_wrist"],
  ["r_shoulder", "r_elbow"],
  ["r_elbow", "r_wrist"],
  ["l_shoulder", "l_hip"],
  ["r_shoulder", "r_hip"],
  ["l_hip", "r_hip"],
  ["l_hip", "l_knee"],
  ["l_knee", "l_ankle"],
  ["r_hip", "r_knee"],
  ["r_knee", "r_ankle"]
];

export class SilhouetteRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.showSkeleton = true;

    this._lastTime = null;
    this.resetEffects();
  }

  resetEffects() {
    this.particles = [];
    this.shockwaves = [];
    this.clearFlash = 0;
    this.shakeTime = 0;
    this.shatterHideTime = 0; // 第 5 關爆炸瞬間暫時隱藏本體，強化碎裂感
  }

  _getStageRect(w, h) {
    const targetAspect = 16 / 9;
    let drawH = h;
    let drawW = drawH * targetAspect;
    if (drawW > w) {
      drawW = w;
      drawH = drawW / targetAspect;
    }
    return {
      ox: (w - drawW) * 0.5,
      oy: (h - drawH) * 0.5,
      dw: drawW,
      dh: drawH
    };
  }

  _getCenterPoint(joints, rect) {
    if (joints && joints.l_shoulder && joints.r_shoulder) {
      const cx = (joints.l_shoulder[0] + joints.r_shoulder[0]) * 0.5;
      const cy = (joints.l_shoulder[1] + joints.r_shoulder[1]) * 0.5 + 0.08;
      return { x: rect.ox + cx * rect.dw, y: rect.oy + cy * rect.dh };
    }
    return { x: this.canvas.width * 0.5, y: this.canvas.height * 0.5 };
  }

  /**
   * 第 1~4 關過關特效：能量閃光 + 圓形擴散震波
   */
  triggerClearPulse(joints) {
    const rect = this._getStageRect(this.canvas.width, this.canvas.height);
    const center = this._getCenterPoint(joints, rect);
    this.clearFlash = 0.65;
    this.shockwaves.push({
      x: center.x,
      y: center.y,
      r: 30,
      maxR: this.canvas.width * 0.45,
      alpha: 1,
      color: "#D8FF02",
      lineWidth: 10
    });
  }

  /**
   * 第 5 關破關特效：人物肌纖維炸裂成大量像素粒子 + 雙重震波 + 畫面震動
   */
  triggerExplosion(data) {
    const { width: w, height: h } = this.canvas;
    const rect = this._getStageRect(w, h);
    const center = this._getCenterPoint(data?.joints, rect);

    this.clearFlash = 1.0;
    this.shakeTime = 0.65;
    this.shatterHideTime = 1.6;

    // 雙重震波（內紫外綠，呼應母體核心擊破）
    this.shockwaves.push(
      { x: center.x, y: center.y, r: 20, maxR: w * 0.65, alpha: 1, color: "#D8FF02", lineWidth: 16 },
      { x: center.x, y: center.y, r: 10, maxR: w * 0.48, alpha: 1, color: "#ff52e5", lineWidth: 10 }
    );

    const palette = ["#D8FF02", "#6aff9b", "#8bff4d", "#ff52e5", "#a98bff", "#ffffff"];
    const spawnParticle = (px, py) => {
      const ang = Math.atan2(py - center.y, px - center.x) + (Math.random() - 0.5) * 0.9;
      const speed = 260 + Math.random() * 980;
      this.particles.push({
        x: px,
        y: py,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed - Math.random() * 180,
        w: 8 + Math.random() * 24,
        h: 4 + Math.random() * 10,
        color: palette[Math.floor(Math.random() * palette.length)],
        life: 1.0,
        decay: 0.42 + Math.random() * 0.45
      });
    };

    // 直接從當下人物剪影 maskBits 取樣生成粒子
    if (data && data.maskBits && data.maskW && data.maskH) {
      const { maskW, maskH, maskBits } = data;
      const cellW = rect.dw / maskW;
      const cellH = rect.dh / maskH;
      const points = [];

      for (let y = 0; y < maskH; y += 2) {
        const row = y * maskW;
        for (let x = 0; x < maskW; x += 2) {
          if (maskBits[row + x]) {
            points.push([rect.ox + x * cellW, rect.oy + y * cellH]);
          }
        }
      }

      // 最多取 420 顆粒子確保流暢
      const step = Math.max(1, Math.floor(points.length / 420));
      for (let i = 0; i < points.length; i += step) {
        spawnParticle(points[i][0], points[i][1]);
      }
    }

    // 若沒有偵測到人物（例如按導播鍵跳關），從畫面中央爆開
    if (this.particles.length < 40) {
      for (let i = 0; i < 240; i++) {
        spawnParticle(
          center.x + (Math.random() - 0.5) * 260,
          center.y + (Math.random() - 0.5) * 420
        );
      }
    }
  }

  _updateEffects(dt) {
    if (this.clearFlash > 0) this.clearFlash = Math.max(0, this.clearFlash - dt * 2.2);
    if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
    if (this.shatterHideTime > 0) this.shatterHideTime = Math.max(0, this.shatterHideTime - dt);

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i];
      s.r += (s.maxR - s.r) * Math.min(1, dt * 6.5) + dt * 260;
      s.alpha -= dt * 1.45;
      if (s.alpha <= 0) this.shockwaves.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy = p.vy * 0.96 + 320 * dt; // 阻力 + 輕微重力
      p.life -= p.decay * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  render(data, time, bgCanvas = null) {
    const dt = this._lastTime === null ? 0.016 : Math.min(0.05, Math.max(0, time - this._lastTime));
    this._lastTime = time;
    this._updateEffects(dt);

    const { width: w, height: h } = this.canvas;
    const ctx = this.ctx;

    ctx.save();
    // 第 5 關爆炸時的畫面微震動
    if (this.shakeTime > 0) {
      const mag = this.shakeTime * 28;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. 動態 ASCII 背景或待機黑底
    if (bgCanvas) {
      ctx.drawImage(bgCanvas, 0, 0, w, h);
    } else {
      ctx.fillStyle = "#040806";
      ctx.fillRect(0, 0, w, h);
    }

    // 2. 人物肌纖維剪影與骨架（第 5 關炸裂期間暫時隱藏本體）
    if (data && data.has_person && this.shatterHideTime <= 0) {
      const rect = this._getStageRect(w, h);
      if (data.maskBits && data.maskW && data.maskH) {
        this._drawMuscleSilhouette(ctx, data, time, rect);
      }
      if (this.showSkeleton && data.joints) {
        this._drawSkeleton(ctx, data.joints, rect);
      }
    }

    // 3. 繪製擴散震波
    for (const s of this.shockwaves) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, s.alpha);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.lineWidth * s.alpha;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 4. 繪製爆炸粒子
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
    ctx.globalAlpha = 1;

    // 5. 過關瞬間亮綠閃光
    if (this.clearFlash > 0) {
      ctx.fillStyle = `rgba(216, 255, 2, ${(this.clearFlash * 0.28).toFixed(2)})`;
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  _drawMuscleSilhouette(ctx, data, time, rect) {
    const { maskW, maskH, maskBits } = data;
    const { ox, oy, dw, dh } = rect;
    const cellW = dw / maskW;
    const cellH = dh / maskH;
    const barH = Math.max(2, cellH * 0.68);

    for (let y = 0; y < maskH; y++) {
      const rowOffset = y * maskW;
      const py = oy + y * cellH;
      const wave = 0.5 + 0.5 * Math.sin(y * 0.35 - time * 4.5);

      let x = 0;
      while (x < maskW) {
        if (!maskBits[rowOffset + x]) {
          x++;
          continue;
        }
        const segMax = 3 + ((x * 7 + y * 13) % 4);
        let len = 0;
        while (x + len < maskW && len < segMax && maskBits[rowOffset + x + len]) {
          len++;
        }

        const px = ox + x * cellW;
        const pw = Math.max(2, len * cellW - 3);
        const pulse = 0.55 + 0.45 * Math.sin(x * 0.25 + y * 0.4 - time * 3.2);
        const alpha = (0.52 + 0.43 * wave * pulse).toFixed(2);

        ctx.fillStyle = pulse > 0.82
          ? `rgba(216, 255, 2, ${alpha})`
          : `rgba(106, 255, 155, ${alpha})`;
        ctx.fillRect(px, py, pw, barH);

        x += len;
      }
    }
  }

  _drawSkeleton(ctx, joints, rect) {
    const { ox, oy, dw, dh } = rect;

    ctx.strokeStyle = "rgba(106, 255, 155, 0.85)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [a, b] of SKELETON_EDGES) {
      const pa = joints[a];
      const pb = joints[b];
      if (!pa || !pb) continue;
      ctx.moveTo(ox + pa[0] * dw, oy + pa[1] * dh);
      ctx.lineTo(ox + pb[0] * dw, oy + pb[1] * dh);
    }
    ctx.stroke();

    ctx.fillStyle = "#ff52e5";
    for (const p of Object.values(joints)) {
      if (!p) continue;
      ctx.beginPath();
      ctx.arc(ox + p[0] * dw, oy + p[1] * dh, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
