export class SensorClient {
  constructor(url = "ws://127.0.0.1:8765") {
    this.url = url;
    this.ws = null;
    this.connected = false;
    this.fps = 0;
    this._frameCount = 0;
    this._lastFpsTime = performance.now();

    this.latest = {
      ts: 0,
      source: "none",
      has_person: false,
      joints: {},
      hands: [],     // 新增：雙手 21 點座標陣列（供第 4 關 TNDA 判定）
      maskW: 0,
      maskH: 0,
      maskBits: null // Uint8Array(w * h)，值為 0 或 1
    };
  }

  connect() {
    this.ws = new WebSocket(this.url);

    this.ws.addEventListener("open", () => {
      this.connected = true;
    });

    this.ws.addEventListener("message", (event) => {
      try {
        const data = JSON.parse(event.data);
        this.latest.ts = data.ts || 0;
        this.latest.source = data.source || "unknown";
        this.latest.has_person = Boolean(data.has_person);
        this.latest.joints = data.joints || {};
        this.latest.hands = data.hands || [];

        if (data.mask && data.mask.data) {
          this.latest.maskW = data.mask.w;
          this.latest.maskH = data.mask.h;
          this.latest.maskBits = this._unpackMask(
            data.mask.data,
            data.mask.w * data.mask.h
          );
        } else {
          this.latest.maskBits = null;
        }

        this._updateFps();
      } catch (err) {
        console.error("[WS] JSON 解析失敗:", err);
      }
    });

    this.ws.addEventListener("close", () => {
      this.connected = false;
      this.latest.has_person = false;
      this.latest.hands = [];
      setTimeout(() => this.connect(), 1500);
    });

    this.ws.addEventListener("error", () => {
      this.ws?.close();
    });
  }

  // 對應 Python np.packbits (預設 big-endian：最高位元為第一個像素)
  _unpackMask(base64Str, totalPixels) {
    const raw = atob(base64Str);
    const out = new Uint8Array(totalPixels);
    let idx = 0;
    for (let i = 0; i < raw.length && idx < totalPixels; i++) {
      const byte = raw.charCodeAt(i);
      for (let bit = 7; bit >= 0 && idx < totalPixels; bit--) {
        out[idx++] = (byte >> bit) & 1;
      }
    }
    return out;
  }

  _updateFps() {
    this._frameCount++;
    const now = performance.now();
    if (now - this._lastFpsTime >= 1000) {
      this.fps = Math.round((this._frameCount * 1000) / (now - this._lastFpsTime));
      this._frameCount = 0;
      this._lastFpsTime = now;
    }
  }
}
