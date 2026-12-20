const SKELETON_EDGES = [
  ["l_shoulder", "r_shoulder"],
  ["l_shoulder", "l_hip"], ["r_shoulder", "r_hip"], ["l_hip", "r_hip"],
  ["l_shoulder", "l_elbow"], ["l_elbow", "l_wrist"],
  ["l_wrist", "l_pinky"], ["l_wrist", "l_index"], ["l_wrist", "l_thumb"], ["l_pinky", "l_index"],
  ["r_shoulder", "r_elbow"], ["r_elbow", "r_wrist"],
  ["r_wrist", "r_pinky"], ["r_wrist", "r_index"], ["r_wrist", "r_thumb"], ["r_pinky", "r_index"],
  ["l_hip", "l_knee"], ["l_knee", "l_ankle"],
  ["l_ankle", "l_heel"], ["l_ankle", "l_foot_index"], ["l_heel", "l_foot_index"],
  ["r_hip", "r_knee"], ["r_knee", "r_ankle"],
  ["r_ankle", "r_heel"], ["r_ankle", "r_foot_index"], ["r_heel", "r_foot_index"]
];

export class SilhouetteRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.showSkeleton = true;
  }

  render(sensorData, timeSec) {
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    ctx.fillStyle = "#040806";
    ctx.fillRect(0, 0, cw, ch);

    // 計算 16:9 相機區域在 2:1 畫布內的等比例置中範圍
    const camRatio = (sensorData.maskW && sensorData.maskH)
      ? sensorData.maskW / sensorData.maskH
      : 16 / 9;
    const drawH = ch;
    const drawW = drawH * camRatio;
    const offsetX = (cw - drawW) * 0.5;
    const offsetY = 0;

    // 標示偵測區邊界（開發期對位用，正式展可拿掉）
    ctx.strokeStyle = "rgba(106, 255, 155, 0.16)";
    ctx.lineWidth = 1;
    ctx.strokeRect(offsetX, offsetY, drawW, drawH);

    if (!sensorData.has_person || !sensorData.maskBits) {
      ctx.fillStyle = "rgba(159, 240, 184, 0.55)";
      ctx.font = '24px "Courier New", monospace';
      ctx.textAlign = "center";
      ctx.fillText("等待偵測人物（請站到鏡頭前）", cw * 0.5, ch * 0.5);
      return;
    }

    this._drawMuscleFiberMask(
      sensorData.maskBits,
      sensorData.maskW,
      sensorData.maskH,
      offsetX,
      offsetY,
      drawW,
      drawH,
      timeSec
    );

    if (this.showSkeleton) {
      this._drawSkeleton(sensorData.joints, offsetX, offsetY, drawW, drawH);
    }
  }

  _drawMuscleFiberMask(bits, mw, mh, ox, oy, dw, dh, t) {
    const ctx = this.ctx;
    const cellW = dw / mw;
    const cellH = dh / mh;

    // 1. 暗綠底層剪影：確保全身輪廓清楚，不會散掉
    ctx.fillStyle = "rgba(35, 130, 75, 0.28)";
    for (let y = 0; y < mh; y++) {
      const rowOffset = y * mw;
      for (let x = 0; x < mw; x++) {
        if (bits[rowOffset + x] === 1) {
          ctx.fillRect(ox + x * cellW, oy + y * cellH, cellW + 0.5, cellH + 0.5);
        }
      }
    }

    // 2. 肌纖維橫條 pattern：沿著每一列連續前景畫出細密纖維條
    const fiberH = Math.max(2, cellH * 0.42);
    for (let y = 0; y < mh; y++) {
      const rowOffset = y * mw;
      let runStart = -1;

      for (let x = 0; x <= mw; x++) {
        const isFg = x < mw && bits[rowOffset + x] === 1;
        if (isFg && runStart === -1) {
          runStart = x;
        } else if (!isFg && runStart !== -1) {
          // 在這段連續人體寬度內，切成細密肌纖維短條
          const py = oy + y * cellH + (cellH - fiberH) * 0.5;
          let cx = runStart;
          while (cx < x) {
            const hash = Math.sin(cx * 12.9898 + y * 78.233 + Math.floor(t * 8) * 3.1) * 43758.5453;
            const frac = hash - Math.floor(hash);
            const segCells = 1.5 + frac * 3.2; // 限制長度，避免糊成大片
            const endX = Math.min(x, cx + segCells);

            const alpha = 0.55 + frac * 0.45;
            ctx.fillStyle = `rgba(122, 255, 118, ${alpha.toFixed(2)})`;
            ctx.fillRect(
              ox + cx * cellW,
              py,
              Math.max(2, (endX - cx) * cellW - 2),
              fiberH
            );
            cx = endX + 0.6;
          }
          runStart = -1;
        }
      }
    }
  }

  _drawSkeleton(joints, ox, oy, dw, dh) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(106, 255, 155, 0.75)";
    ctx.lineWidth = 2;

    for (const [a, b] of SKELETON_EDGES) {
      const pa = joints[a];
      const pb = joints[b];
      if (!pa || !pb) continue;
      ctx.beginPath();
      ctx.moveTo(ox + pa[0] * dw, oy + pa[1] * dh);
      ctx.lineTo(ox + pb[0] * dw, oy + pb[1] * dh);
      ctx.stroke();
    }

    ctx.fillStyle = "#ff52e5";
    for (const pt of Object.values(joints)) {
      ctx.beginPath();
      ctx.arc(ox + pt[0] * dw, oy + pt[1] * dh, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
