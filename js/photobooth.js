// === 請填入你的 Cloudinary 設定（Unsigned Upload Preset）===
const CLOUD_NAME = "i3ecanqd";
const UPLOAD_PRESET = "u6x0s7km";

const ASSETS = {
  polaroid: {
    green: "./assets/polaroid_green.png",
    purple: "./assets/polaroid_purple.png",
    gray: "./assets/polaroid_gray.png"
  },
  idFront: "./assets/id_front.png",
  idBack: "./assets/id_back.png"
};

// 三格拍貼各格的相對比例座標 (x, y, w, h) 與斜切角大小
const POLAROID_SLOTS = [
  { x: 0.168, y: 0.104, w: 0.770, h: 0.258, cut: 0.045 }, // photo_01
  { x: 0.174, y: 0.376, w: 0.768, h: 0.264, cut: 0.045 }, // photo_02
  { x: 0.184, y: 0.650, w: 0.764, h: 0.260, cut: 0.045 }  // photo_03
];

// 證件卡正面左側頭像區相對比例座標（避開底部 OSPREY 字樣）
const ID_AVATAR_BOX = { x: 0.042, y: 0.068, w: 0.348, h: 0.640 };

// 證件卡背面右下角 QR Code 區相對比例座標
const ID_QR_BOX = { x: 0.772, y: 0.630, w: 0.098, h: 0.145 };

function loadImg(src) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = src;
  return img;
}

export class PhotoBooth {
  constructor() {
    this.mode = "polaroid"; // "polaroid" | "idcard"
    this.theme = "green";   // "green" | "purple" | "gray"
    this.idFlipped = false;

    this.captures = [null, null, null]; // 3 個抓拍離屏 canvas
    this.uploadedUrls = {};             // 快取已上傳的網址，避免重複上傳
    this.qrImageCache = {};             // 快取 QR Image 供證件卡背面繪製

    this.imgs = {
      polaroid: {
        green: loadImg(ASSETS.polaroid.green),
        purple: loadImg(ASSETS.polaroid.purple),
        gray: loadImg(ASSETS.polaroid.gray)
      },
      idFront: loadImg(ASSETS.idFront),
      idBack: loadImg(ASSETS.idBack)
    };
  }

  reset() {
    this.captures = [null, null, null];
    this.uploadedUrls = {};
    this.idFlipped = false;
  }

  /**
   * 抓拍主舞台畫面到第 slotIndex 格 (0, 1, 2)
   */
  capture(slotIndex, sourceCanvas) {
    if (slotIndex < 0 || slotIndex > 2) return;
    const snap = document.createElement("canvas");
    snap.width = sourceCanvas.width;
    snap.height = sourceCanvas.height;
    snap.getContext("2d").drawImage(sourceCanvas, 0, 0);
    this.captures[slotIndex] = snap;
  }

  /**
   * 裁切並居中滿版繪製（cover 模式）
   */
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

  /**
   * 繪製斜切角多邊形裁切路徑
   */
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

  /**
   * 繪製三格拍貼（720 x 2160 比例自動貼合底圖）
   */
  renderPolaroid(targetCanvas) {
    const ctx = targetCanvas.getContext("2d");
    const w = targetCanvas.width;
    const h = targetCanvas.height;

    ctx.fillStyle = "#040806";
    ctx.fillRect(0, 0, w, h);

    const frameImg = this.imgs.polaroid[this.theme];
    if (frameImg && frameImg.complete && frameImg.naturalWidth > 0) {
      ctx.drawImage(frameImg, 0, 0, w, h);
    }

    // 將 3 張抓拍依序裁切貼入 photo_01 ~ photo_03
    POLAROID_SLOTS.forEach((slot, idx) => {
      const snap = this.captures[idx] || this.captures[0];
      const sx = slot.x * w;
      const sy = slot.y * h;
      const sw = slot.w * w;
      const sh = slot.h * h;
      const cut = slot.cut * w;

      ctx.save();
      this._clipChamferRect(ctx, sx, sy, sw, sh, cut);
      ctx.fillStyle = "#06110a";
      ctx.fillRect(sx, sy, sw, sh);

      if (snap) {
        this._drawCover(ctx, snap, sx, sy, sw, sh);
      } else {
        ctx.fillStyle = "#6aff9b";
        ctx.font = "bold 28px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`PHOTO_0${idx + 1}`, sx + sw / 2, sy + sh / 2);
      }
      ctx.restore();
    });
  }

  /**
   * 繪製證件卡正面（左側自動套入體驗者剪影）
   */
  renderIdFront(targetCanvas) {
    const ctx = targetCanvas.getContext("2d");
    const w = targetCanvas.width;
    const h = targetCanvas.height;

    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);

    const img = this.imgs.idFront;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, w, h);
    }

    // 優先取第 2 張（伸展）或第 1 張（掃描）剪影填入左側頭像區
    const snap = this.captures[1] || this.captures[0] || this.captures[2];
    if (snap) {
      const ax = ID_AVATAR_BOX.x * w;
      const ay = ID_AVATAR_BOX.y * h;
      const aw = ID_AVATAR_BOX.w * w;
      const ah = ID_AVATAR_BOX.h * h;

      ctx.save();
      ctx.beginPath();
      ctx.rect(ax, ay, aw, ah);
      ctx.clip();
      ctx.fillStyle = "#06110a";
      ctx.fillRect(ax, ay, aw, ah);
      this._drawCover(ctx, snap, ax, ay, aw, ah);
      ctx.restore();
    }
  }

  /**
   * 繪製證件卡背面（右下角自動替換為個人下載 QR Code）
   */
  renderIdBack(targetCanvas, qrImgEl = null) {
    const ctx = targetCanvas.getContext("2d");
    const w = targetCanvas.width;
    const h = targetCanvas.height;

    ctx.fillStyle = "#111";
    ctx.fillRect(0, 0, w, h);

    const img = this.imgs.idBack;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.drawImage(img, 0, 0, w, h);
    }

    if (qrImgEl && qrImgEl.complete && qrImgEl.naturalWidth > 0) {
      const qx = ID_QR_BOX.x * w;
      const qy = ID_QR_BOX.y * h;
      const qw = ID_QR_BOX.w * w;
      const qh = ID_QR_BOX.h * h;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(qx - 4, qy - 4, qw + 8, qh + 8);
      ctx.drawImage(qrImgEl, qx, qy, qw, qh);
    }
  }

  /**
   * 上傳目前選擇的成品（拍貼或證件卡正面）到 Cloudinary 並回傳下載網址
   */
  async uploadCurrentAndGetUrl(polaroidCanvas, idFrontCanvas) {
    const cacheKey = this.mode === "polaroid" ? `polaroid_${this.theme}` : "idcard_front";
    if (this.uploadedUrls[cacheKey]) {
      return { ok: true, url: this.uploadedUrls[cacheKey] };
    }

    if (!CLOUD_NAME || CLOUD_NAME.includes("你的_")) {
      return { ok: false, reason: "尚未設定 Cloudinary CLOUD_NAME / UPLOAD_PRESET" };
    }

    const sourceCanvas = this.mode === "polaroid" ? polaroidCanvas : idFrontCanvas;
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
    } catch (err) {
      return { ok: false, reason: `網路錯誤，請改用本機下載 PNG` };
    }
  }

  downloadLocal(polaroidCanvas, idFrontCanvas, idBackCanvas) {
    let target = polaroidCanvas;
    let filename = `GET_UP_PROTOCOL_polaroid_${this.theme}.png`;

    if (this.mode === "idcard") {
      target = this.idFlipped ? idBackCanvas : idFrontCanvas;
      filename = `GET_UP_PROTOCOL_passcard_${this.idFlipped ? "back" : "front"}.png`;
    }

    const link = document.createElement("a");
    link.download = filename;
    link.href = target.toDataURL("image/png");
    link.click();
  }
}
