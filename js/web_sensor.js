import {
  FilesetResolver,
  PoseLandmarker,
  HandLandmarker
} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs";

const WASM_URL =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm";
const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const HAND_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

const MASK_W = 128;
const MASK_H = 72;

// 與 sensor_c922.py 完全一致的 11~32 號關節對應
const JOINT_MAP = {
  l_shoulder: 11,
  r_shoulder: 12,
  l_elbow: 13,
  r_elbow: 14,
  l_wrist: 15,
  r_wrist: 16,
  l_pinky: 17,
  r_pinky: 18,
  l_index: 19,
  r_index: 20,
  l_thumb: 21,
  r_thumb: 22,
  l_hip: 23,
  r_hip: 24,
  l_knee: 25,
  r_knee: 26,
  l_ankle: 27,
  r_ankle: 28,
  l_heel: 29,
  r_heel: 30,
  l_foot_index: 31,
  r_foot_index: 32
};

export class WebSensor {
  constructor() {
    this.connected = false;
    this.loading = false;
    this.statusMsg = "未啟動";
    this.fps = 0;

    this._video = null;
    this._stream = null;
    this._landmarker = null;
    this._handLandmarker = null;
    this._rafId = null;
    this._lastVideoTime = -1;
    this._frameCount = 0;
    this._lastFpsTime = performance.now();

    this.latest = {
      ts: 0,
      source: "web_cam",
      has_person: false,
      joints: {},
      hands: [], // 雙手 21 點座標陣列（供第 4 關 TNDA 判定）
      maskW: MASK_W,
      maskH: MASK_H,
      maskBits: null
    };
  }

  async start() {
    if (this.connected || this.loading) return;
    this.loading = true;
    this.statusMsg = "正在請求鏡頭權限...";

    try {
      // 1. 開啟訪客視訊鏡頭
      this._stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        },
        audio: false
      });

      this._video = document.createElement("video");
      this._video.srcObject = this._stream;
      this._video.playsInline = true;
      this._video.muted = true;
      await this._video.play();

      // 2. 首次啟動時載入 MediaPipe WASM 與身體＋手部模型
      if (!this._landmarker || !this._handLandmarker) {
        this.statusMsg = "正在載入 AI 骨架與手勢模型（首次約需 5~8 秒）...";
        const vision = await FilesetResolver.forVisionTasks(WASM_URL);

        if (!this._landmarker) {
          this._landmarker = await PoseLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: MODEL_URL,
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numPoses: 1,
            outputSegmentationMasks: true,
            minPoseDetectionConfidence: 0.6,
            minTrackingConfidence: 0.6
          });
        }

        if (!this._handLandmarker) {
          this._handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: HAND_MODEL_URL,
              delegate: "GPU"
            },
            runningMode: "VIDEO",
            numHands: 2,
            minHandDetectionConfidence: 0.5,
            minHandPresenceConfidence: 0.5,
            minTrackingConfidence: 0.5
          });
        }
      }

      this.connected = true;
      this.loading = false;
      this.statusMsg = "瀏覽器鏡頭運作中";
      this._lastVideoTime = -1;
      this._loop();
    } catch (err) {
      this.loading = false;
      this.connected = false;
      this.statusMsg = `啟動失敗：${err.message || "無法存取鏡頭"}`;
      this.stop();
    }
  }

  stop() {
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    if (this._stream) {
      this._stream.getTracks().forEach((t) => t.stop());
      this._stream = null;
    }
    if (this._video) {
      this._video.srcObject = null;
      this._video = null;
    }
    this.connected = false;
    this.loading = false;
    this.fps = 0;
    this.latest.has_person = false;
    this.latest.joints = {};
    this.latest.hands = [];
    this.latest.maskBits = null;
  }

  _loop() {
    if (!this.connected || !this._video || !this._landmarker) return;

    const video = this._video;
    if (video.readyState >= 2 && video.currentTime !== this._lastVideoTime) {
      this._lastVideoTime = video.currentTime;
      const nowMs = performance.now();
      const results = this._landmarker.detectForVideo(video, nowMs);

      this.latest.ts = Number((Date.now() / 1000).toFixed(3));
      this.latest.source = "web_cam";

      // 身體骨架與去背遮罩
      if (results.landmarks && results.landmarks.length > 0) {
        this.latest.has_person = true;
        const lm = results.landmarks[0];
        const joints = {};

        for (const [name, idx] of Object.entries(JOINT_MAP)) {
          const p = lm[idx];
          joints[name] = [
            Number((1 - p.x).toFixed(4)),
            Number(p.y.toFixed(4))
          ];
        }
        this.latest.joints = joints;

        if (results.segmentationMasks && results.segmentationMasks.length > 0) {
          const segMask = results.segmentationMasks[0];
          this.latest.maskBits = this._downsampleMaskMirrored(segMask);
          segMask.close();
        } else {
          this.latest.maskBits = null;
        }
      } else {
        this.latest.has_person = false;
        this.latest.joints = {};
        this.latest.maskBits = null;
      }

      // 雙手 21 點手勢偵測（同樣做水平鏡像 1 - p.x）
      if (this._handLandmarker) {
        const handResults = this._handLandmarker.detectForVideo(video, nowMs);
        if (handResults.landmarks && handResults.landmarks.length > 0) {
          this.latest.hands = handResults.landmarks.map((hLm) =>
            hLm.map((p) => [
              Number((1 - p.x).toFixed(4)),
              Number(p.y.toFixed(4))
            ])
          );
        } else {
          this.latest.hands = [];
        }
      }

      this._updateFps();
    }

    this._rafId = requestAnimationFrame(() => this._loop());
  }

  _downsampleMaskMirrored(segMask) {
    const srcW = segMask.width;
    const srcH = segMask.height;
    const data = segMask.getAsFloat32Array();
    const out = new Uint8Array(MASK_W * MASK_H);

    for (let y = 0; y < MASK_H; y++) {
      const sy = Math.min(srcH - 1, Math.floor((y / MASK_H) * srcH));
      const srcRow = sy * srcW;
      const dstRow = y * MASK_W;

      for (let x = 0; x < MASK_W; x++) {
        const sx = Math.min(
          srcW - 1,
          Math.floor(((MASK_W - 1 - x) / MASK_W) * srcW)
        );
        out[dstRow + x] = data[srcRow + sx] > 0.5 ? 1 : 0;
      }
    }
    return out;
  }

  _updateFps() {
    this._frameCount++;
    const now = performance.now();
    if (now - this._lastFpsTime >= 1000) {
      this.fps = Math.round(
        (this._frameCount * 1000) / (now - this._lastFpsTime)
      );
      this._frameCount = 0;
      this._lastFpsTime = now;
    }
  }
}
