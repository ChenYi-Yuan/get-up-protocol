// === 請填入你的 Cloudinary 設定（Unsigned Upload Preset）===
const CLOUD_NAME = "i3ecanqd";
const UPLOAD_PRESET = "u6x0s7km";

const ASSETS = {
  polaroid: "./assets/polaroid_green.png",
  idFront: "./assets/id_front.png"
};

const POLAROID_SLOTS = [
  { x: 0.168, y: 0.104, w: 0.770, h: 0.258, cut: 0.045 },
  { x: 0.174, y: 0.376, w: 0.768, h: 0.264, cut: 0.045 },
  { x: 0.184, y: 0.650, w: 0.764, h: 0.260, cut: 0.045 }
];

const ID_AVATAR_BOX = { x: 0.042, y: 0.068, w: 0.348, h: 0.640 };

function loadImg(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  return img;
}

export class PhotoBooth {
  constructor() {
    this.mode = "polaroid"; // "polaroid" | "idcard"
    this.autoRotate = true;
    this.serialNo = 27;

    this.captures = [null, null, null];     // 舞台截圖（供背景合成下載用 PNG）
    this.silhouettes = [null, null, null];  // 去背全身剪影 DataURL（供隊友元件使用）
    this.bustSilhouette = null;             // 去背半身剪影 DataURL（供證件卡左側使用）
    this.uploadedUrls = {};

    // 離屏畫布：專門用來合成 PNG 上傳 Cloudinary 與本機下載
    this.offPolaroid = document.createElement("canvas");
    this.offPolaroid.width = 720;
    this.offPolaroid.height = 2160;

    this.offIdFront = document.createElement("canvas");
    this.offIdFront.width = 1000;
    this.offIdFront.height = 630;

    this.imgs = {
      polaroid: loadImg(ASSETS.polaroid),
      idFront: loadImg(ASSETS.idFront)
    };
  }

  reset() {
    this.captures = [null, null, null];
    this.silhouettes = [null, null, null];
    this.bustSilhouette = null;
    this.uploadedUrls = {};
    this.autoRotate = true;
    this.serialNo += 1;
  }

  /**
   * 抓拍：同時存下舞台畫面（給下載 PNG）與純去背剪影（給隊友的 iframe 元件）
   */
  capture(slotIndex, sourceCanvas, sensorData = null) {
    if (slotIndex < 0 || slotIndex > 2) return;

    // 1. 舞台畫面截圖
    const snap = document.createElement("canvas");
    snap.width = sourceCanvas.width;
    snap.height = sourceCanvas.height;
    snap.getContext("2d").drawImage(sourceCanvas, 0, 0);
    this.captures[slotIndex] = snap;

    // 2. 從 maskBits 輸出透明底去背剪影 PNG
    if (sensorData && sensorData.has_person && sensorData.maskBits) {
      const fullUrl = this._maskToDataUrl(sensorData, 1.0);
      if (fullUrl) this.silhouettes[slotIndex] = fullUrl;

      // 優先取第一次掃描或伸展時的畫面裁出上半身當證件照
      if (slotIndex === 0 || !this.bustSilhouette) {
        const bustUrl = this._maskToDataUrl(sensorData, 0.55);
        if (bustUrl) this.bustSilhouette = bustUrl;
      }
    }
  }

  /**
   * 將 sensorData.maskBits 裁切人物邊界，轉成透明背景 PNG DataURL
   * topRatio: 1.0 = 全身；0.55 = 半身頭像
   */
  _maskToDataUrl(sensorData, topRatio = 1.0) {
    const { maskW, maskH, maskBits } = sensorData;
    if (!maskW || !maskH || !maskBits) return null;

    let minX = maskW, maxX = -1, minY = maskH, maxY = -1;
    for (let y = 0; y < maskH; y++) {
      const row = y * maskW;
      for (let x = 0; x < maskW; x++) {
        if (maskBits[row + x]) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;

    const fullH = maxY - minY + 1;
    const cropH = Math.max(1, Math.round(fullH * topRatio));
    const cropW = maxX - minX + 1;

    const c = document.createElement("canvas");
    c.width = cropW;
    c.height = cropH;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#242522";

    for (let y = 0; y < cropH; y++) {
      const srcY = minY + y;
      if (srcY >= maskH) break;
      const row = srcY * maskW;
      for (let x = 0; x < cropW; x++) {
        if (maskBits[row + minX + x]) {
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    return c.toDataURL("image/png");
  }

  /**
   * 將體驗者資料與去背剪影送進隊友的兩個 iframe 元件
   */
  syncToIframes(polaroidWin, idCardWin, elapsedSec = 0) {
    const numStr = String(this.serialNo).padStart(3, "0");
    const timeStr = `${Math.max(1, Math.round(elapsedSec))}S`;

    // 若沒有抓拍到真人剪影（例如直接按預覽拍貼），傳 null 讓元件顯示內建示意圖
    const photos = [
      this.silhouettes[0] || null,
      this.silhouettes[1] || this.silhouettes[0] || null,
      this.silhouettes[2] || this.silhouettes[1] || this.silhouettes[0] || null
    ];

    if (polaroidWin) {
      polaroidWin.postMessage({
        type: "getup:set",
        data: {
          title2: `PROTOCOL_${numStr.slice(-2)}`,
          photos,
          silhouetteMode: "alpha",
          labels: [
            { tag: "F01/03", name: "SCAN" },
            { tag: "F02/03", name: "STRETCH" },
            { tag: "F03/03", name: "BREAK" }
          ],
          backFoot: `REC 0114-${numStr} · 2027.01.14`
        }
      }, "*");
    }

    if (idCardWin) {
      const bodyImg = this.silhouettes[1] || this.silhouettes[0] || null;
      const idData = {
        name: "AGENT",
        rows: [
          ["STYLE", `AGENT-${numStr.slice(-2)}`],
          ["TIME", timeStr],
          ["STATUS", "AWAKE"]
        ],
        stampNo: `NO. 0114-${numStr}`,
        silhouetteMode: "alpha",
        body: bodyImg
      };
      if (this.bustSilhouette) {
        idData.bust = this.bustSilhouette;
      }
      idCardWin.postMessage({ type: "getup:set", data: idData }, "*");
    }
  }

  /* ================= 以下為背景離屏 PNG 合成（供 QR 下載） ================= */
  _drawCover(ctx, src, dx, dy, dw, dh) {
    const sw = src.width || src.naturalWidth;
    const sh = src.height || src.naturalHeight;
    if (!sw || !sh) return;
    const srcRatio = sw / sh;
    const dstRatio = dw / dh;
    let sx = 0, sy = 0, cw = sw, ch = sh;
    if (srcRatio > dstRatio) {
      cw = sh * dstRatio;
      sx = (sw - cw) * 0.5;
    } else {
      ch = sw / dstRatio;
      sy = (sh - ch) * 0.5;
    }
    ctx.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh);
  }

  _clipChamferRect(ctx, x, y, w, h, cut) {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
    ctx.clip();
  }

  _renderOffscreen() {
    // 1. 合成拍貼 PNG
    const pCtx = this.offPolaroid.getContext("2d");
    const pw = this.offPolaroid.width, ph = this.offPolaroid.height;
    pCtx.fillStyle = "#040806";
    pCtx.fillRect(0, 0, pw, ph);
    if (this.imgs.polaroid.complete && this.imgs.polaroid.naturalWidth > 0) {
      pCtx.drawImage(this.imgs.polaroid, 0, 0, pw, ph);
    }
    POLAROID_SLOTS.forEach((slot, idx) => {
      const snap = this.captures[idx] || this.captures[0];
      const sx = slot.x * pw, sy = slot.y * ph, sw = slot.w * pw, sh = slot.h * ph;
      pCtx.save();
      this._clipChamferRect(pCtx, sx, sy, sw, sh, slot.cut * pw);
      pCtx.fillStyle = "#06110a";
      pCtx.fillRect(sx, sy, sw, sh);
      if (snap) this._drawCover(pCtx, snap, sx, sy, sw, sh);
      pCtx.restore();
    });

    // 2. 合成證件卡正面 PNG
    const iCtx = this.offIdFront.getContext("2d");
    const iw = this.offIdFront.width, ih = this.offIdFront.height;
    iCtx.fillStyle = "#111";
    iCtx.fillRect(0, 0, iw, ih);
    if (this.imgs.idFront.complete && this.imgs.idFront.naturalWidth > 0) {
      iCtx.drawImage(this.imgs.idFront, 0, 0, iw, ih);
    }
    const snap = this.captures[1] || this.captures[0] || this.captures[2];
    if (snap) {
      const ax = ID_AVATAR_BOX.x * iw, ay = ID_AVATAR_BOX.y * ih;
      const aw = ID_AVATAR_BOX.w * iw, ah = ID_AVATAR_BOX.h * ih;
      iCtx.save();
      iCtx.beginPath();
      iCtx.rect(ax, ay, aw, ah);
      iCtx.clip();
      iCtx.fillStyle = "#06110a";
      iCtx.fillRect(ax, ay, aw, ah);
      this._drawCover(iCtx, snap, ax, ay, aw, ah);
      iCtx.restore();
    }
  }

  async uploadCurrentAndGetUrl() {
    this._renderOffscreen();
    const cacheKey = this.mode;
    if (this.uploadedUrls[cacheKey]) {
      return { ok: true, url: this.uploadedUrls[cacheKey] };
    }
    if (!CLOUD_NAME || CLOUD_NAME.includes("你的_")) {
      return { ok: false, reason: "尚未設定 Cloudinary CLOUD_NAME / UPLOAD_PRESET" };
    }

    const sourceCanvas = this.mode === "polaroid" ? this.offPolaroid : this.offIdFront;
    const dataUrl = sourceCanvas.toDataURL("image/png");

    try {
      const formData = new FormData();
      formData.append("file", dataUrl);
      formData.append("upload_preset", UPLOAD_PRESET);

      const resp = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
        method: "POST",
        body: formData
      });
      const json = await resp.json();
      if (json.secure_url) {
        this.uploadedUrls[cacheKey] = json.secure_url;
        return { ok: true, url: json.secure_url };
      }
      return { ok: false, reason: `上傳失敗：${json.error?.message || "未知錯誤"}` };
    } catch {
      return { ok: false, reason: "網路錯誤，請改用本機下載 PNG" };
    }
  }

  downloadLocal() {
    this._renderOffscreen();
    const target = this.mode === "polaroid" ? this.offPolaroid : this.offIdFront;
    const link = document.createElement("a");
    link.download = `GET_UP_PROTOCOL_${this.mode}.png`;
    link.href = target.toDataURL("image/png");
    link.click();
  }
}
