// === Cloudinary 免費圖床設定（要讓手機掃 QR Code 下載時再填入） ===
const CLOUDINARY_CLOUD_NAME = "i3ecanqd";     // 例: "dxyz12345"
const CLOUDINARY_UPLOAD_PRESET = "u6x0s7km";  // 例: "getup_unsigned"

const THEMES = {
  green: {
    bg: "#05140c",
    border: "#6aff9b",
    accent: "#8bff4d",
    sub: "#a8f5c2",
    panelBg: "#020905",
    label: "MATRIX GREEN"
  },
  purple: {
    bg: "#12061c",
    border: "#d46aff",
    accent: "#ff52e5",
    sub: "#e6b8ff",
    panelBg: "#08020d",
    label: "CYBER PURPLE"
  }
};

const SLOT_LABELS = [
  "01 // RESIDUAL SCAN",
  "02 // SYSTEM STRETCH",
  "03 // MATRIX BREAK"
];

export class PhotoBooth {
  constructor() {
    this.shots = [null, null, null]; // 存放 3 個離屏 canvas
    this.theme = "green";            // "green" | "purple"
    this.side = "front";             // "front" | "back"
    this.uploadedUrls = { green: null, purple: null };
  }

  reset() {
    this.shots = [null, null, null];
    this.side = "front";
    this.uploadedUrls = { green: null, purple: null };
  }

  /**
   * 從主舞台 canvas 擷取中央人物區域（避免 2:1 兩側黑邊過多）
   * slotIndex: 0=初次掃描, 1=伸展闖關, 2=最後一拳
   */
  capture(slotIndex, stageCanvas) {
    if (slotIndex < 0 || slotIndex > 2) return;

    const snap = document.createElement("canvas");
    snap.width = 640;
    snap.height = 420;
    const sctx = snap.getContext("2d");

    // 從 1920x960 中央裁切 1360x892（與 640x420 同比例）
    const cropW = stageCanvas.width * 0.71;
    const cropH = cropW * (snap.height / snap.width);
    const sx = (stageCanvas.width - cropW) * 0.5;
    const sy = Math.max(0, (stageCanvas.height - cropH) * 0.5);

    sctx.fillStyle = "#040806";
    sctx.fillRect(0, 0, snap.width, snap.height);
    sctx.drawImage(stageCanvas, sx, sy, cropW, cropH, 0, 0, snap.width, snap.height);

    this.shots[slotIndex] = snap;
    // 有新照片時清空舊上傳快取
    this.uploadedUrls = { green: null, purple: null };
  }

  /**
   * 繪製三格拍貼到指定 canvas（固定 720x1560 拍貼比例）
   */
  renderCard(targetCanvas, elapsedSec = 0) {
    const W = 720;
    const H = 1560;
    if (targetCanvas.width !== W || targetCanvas.height !== H) {
      targetCanvas.width = W;
      targetCanvas.height = H;
    }

    const ctx = targetCanvas.getContext("2d");
    const t = THEMES[this.theme] || THEMES.green;

    if (this.side === "back") {
      this._renderBackCircuit(ctx, W, H, t);
      return;
    }

    // === 正面三格拍貼 ===
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);

    // 外框雙線
    ctx.strokeStyle = t.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, W - 36, H - 36);
    ctx.strokeStyle = `${t.border}55`;
    ctx.lineWidth = 1;
    ctx.strokeRect(28, 28, W - 56, H - 56);

    // 頂部標題區
    ctx.fillStyle = t.accent;
    ctx.font = 'bold 30px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText("GET UP PROTOCOL", W * 0.5, 76);

    ctx.fillStyle = t.sub;
    ctx.font = '16px "Courier New", monospace';
    ctx.fillText(`03 / PHOTO BOOTH  //  ${t.label}`, W * 0.5, 106);

    // 三格照片區
    const frameX = 48;
    const frameW = W - 96; // 624
    const frameH = 408;
    const gap = 24;
    let curY = 132;

    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = t.panelBg;
      ctx.fillRect(frameX, curY, frameW, frameH);

      if (this.shots[i]) {
        ctx.drawImage(this.shots[i], frameX, curY, frameW, frameH);
      } else {
        ctx.fillStyle = `${t.sub}66`;
        ctx.font = '20px "Courier New", monospace';
        ctx.textAlign = "center";
        ctx.fillText("[ NO CAPTURE ]", frameX + frameW * 0.5, curY + frameH * 0.5);
      }

      // 照片邊框與左下標籤
      ctx.strokeStyle = t.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(frameX, curY, frameW, frameH);

      ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
      ctx.fillRect(frameX + 8, curY + frameH - 34, 240, 26);
      ctx.fillStyle = t.accent;
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.textAlign = "left";
      ctx.fillText(SLOT_LABELS[i], frameX + 16, curY + frameH - 16);

      curY += frameH + gap;
    }

    // 底部通關資訊
    const nowStr = new Date().toLocaleDateString("zh-TW");
    ctx.fillStyle = t.border;
    ctx.font = 'bold 20px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText("STATUS: AWAKE // SLEEP MODE OVERRIDDEN", W * 0.5, H - 82);

    ctx.fillStyle = t.sub;
    ctx.font = '16px "Courier New", monospace';
    ctx.fillText(`DATE: ${nowStr}   |   TIME: ${elapsedSec.toFixed(1)}s`, W * 0.5, H - 50);
  }

  /**
   * 背面：電路紋理預覽（之後美術給圖可直接替換）
   */
  _renderBackCircuit(ctx, W, H, t) {
    ctx.fillStyle = t.bg;
    ctx.fillRect(0, 0, W, H);

    // 繪製程序化電路走線與焊點
    ctx.strokeStyle = `${t.border}44`;
    ctx.lineWidth = 2;

    const cols = 12;
    const rows = 26;
    const stepX = W / cols;
    const stepY = H / rows;

    for (let r = 1; r < rows; r++) {
      for (let c = 1; c < cols; c++) {
        const seed = Math.sin(c * 19.1 + r * 73.7) * 10000;
        const frac = seed - Math.floor(seed);
        const x = c * stepX;
        const y = r * stepY;

        ctx.beginPath();
        ctx.moveTo(x, y);
        if (frac < 0.33) {
          ctx.lineTo(x + stepX, y);
          ctx.lineTo(x + stepX + 16, y + 16);
        } else if (frac < 0.66) {
          ctx.lineTo(x, y + stepY);
          ctx.lineTo(x - 16, y + stepY + 16);
        } else {
          ctx.lineTo(x + stepX * 0.5, y + stepY * 0.5);
        }
        ctx.stroke();

        if (frac > 0.72) {
          ctx.fillStyle = `${t.accent}88`;
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 中央徽章框
    ctx.fillStyle = `${t.bg}ee`;
    ctx.strokeStyle = t.border;
    ctx.lineWidth = 3;
    ctx.fillRect(110, H * 0.5 - 120, W - 220, 240);
    ctx.strokeRect(110, H * 0.5 - 120, W - 220, 240);

    ctx.fillStyle = t.accent;
    ctx.font = 'bold 34px "Courier New", monospace';
    ctx.textAlign = "center";
    ctx.fillText("GET UP PROTOCOL", W * 0.5, H * 0.5 - 32);

    ctx.fillStyle = t.sub;
    ctx.font = '18px "Courier New", monospace';
    ctx.fillText("CIRCUIT BACKSIDE PREVIEW", W * 0.5, H * 0.5 + 14);
    ctx.fillText("SYSTEM REBOOT VERIFIED", W * 0.5, H * 0.5 + 52);

    ctx.strokeStyle = t.border;
    ctx.lineWidth = 4;
    ctx.strokeRect(18, 18, W - 36, H - 36);
  }

  /**
   * 強制產出「正面」拍貼 PNG Blob（確保上傳與下載的都是正面照片）
   */
  async exportFrontBlob(elapsedSec = 0) {
    const offscreen = document.createElement("canvas");
    const prevSide = this.side;
    this.side = "front";
    this.renderCard(offscreen, elapsedSec);
    this.side = prevSide;

    return new Promise((resolve) => offscreen.toBlob(resolve, "image/png"));
  }

  /**
   * 上傳到 Cloudinary 並回傳公開圖片網址
   */
  async uploadFrontAndGetUrl(elapsedSec = 0) {
    if (this.uploadedUrls[this.theme]) {
      return { ok: true, url: this.uploadedUrls[this.theme] };
    }

    if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
      return {
        ok: false,
        reason: "尚未填入 Cloudinary 設定（目前為本機預覽，可直接點下方下載 PNG）"
      };
    }

    const blob = await this.exportFrontBlob(elapsedSec);
    const formData = new FormData();
    formData.append("file", blob, `getup_${this.theme}_${Date.now()}.png`);
    formData.append("upload_preset", CLOUDINARY_UPLOAD_PRESET);

    try {
      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
        { method: "POST", body: formData }
      );
      const json = await res.json();
      if (!res.ok || !json.secure_url) {
        return { ok: false, reason: json.error?.message || "上傳失敗" };
      }
      this.uploadedUrls[this.theme] = json.secure_url;
      return { ok: true, url: json.secure_url };
    } catch (err) {
      return { ok: false, reason: `網路連線失敗：${err.message}` };
    }
  }

  /**
   * 本機備援下載 PNG
   */
  async downloadLocal(elapsedSec = 0) {
    const blob = await this.exportFrontBlob(elapsedSec);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `GET_UP_PROTOCOL_${this.theme}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
