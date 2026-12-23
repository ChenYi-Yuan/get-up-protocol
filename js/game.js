import { PoseJudge } from "./pose_judge.js";

export const STAGES = [
  {
    id: 1,
    code: "01 // INFILTRATE",
    title: "潛進數位基地",
    instruction: "雙手高舉過頭頂，帶動脊椎與側腰延展",
    targetMuscles: "斜方肌 / 側腰肌群",
    duration: 15,
    tip: "偵測動作啟動！向上伸展能幫久坐的背部拉開舒展空間，喚醒上半身知覺。"
  },
  {
    id: 2,
    code: "02 // LOCATE",
    title: "尋找道具",
    instruction: "雙手向兩側伸展，同時碰觸硬幣與鑰匙收集 3 組道具",
    targetMuscles: "菱形肌 / 前鋸肌",
    duration: 15,
    tip: "取得解密道具！向上開展能讓緊繃的肩頸放鬆打開，讓呼吸更順暢。"
  },
  {
    id: 3,
    code: "03 // UNLOCK",
    title: "開啟機關",
    instruction: "雙腳固定，上半身左右大幅度旋轉扭轉",
    targetMuscles: "腹斜肌與下背核心",
    duration: 15,
    tip: "機關已解除！久坐容易讓身體僵硬，適度扭轉核心能幫腰背釋放緊繃感。"
  },
  {
    id: 4,
    code: "04 // DECRYPT",
    title: "密碼解鎖",
    instruction: "面向鏡頭，用雙手依序比出密碼手勢：T → N → D → A",
    targetMuscles: "前臂 / 手腕與上肢協調",
    duration: 20,
    tip: "密碼驗證通過！精準控制雙手與上肢肌群，能有效舒緩長期打字與滑手機的手部僵硬。"
  },
  {
    id: 5,
    code: "05 // BREAK THE LIMIT",
    title: "找到母體，拳擊破局",
    instruction: "連續左右快速出拳，擊破母體核心防護罩",
    targetMuscles: "上肢與核心心肺升溫",
    duration: 20,
    tip: "母體已擊破！短時間快速出拳能瞬間讓身體升溫，系統正式重啟，歡迎回到現實！"
  }
];

const AUTO_START_SEC = 2.0; // 雙手比出開場三角形手勢維持 2 秒自動開始
const TIP_AUTO_NEXT_SEC = 3.0;     // 第 1~4 關結束後 3 秒自動下一關
const LAST_TIP_TO_BOOTH_SEC = 5.0; // 第 5 關結束後 5 秒自動進拍貼

export class GameFlow {
  constructor({ onCapture, onComplete, onStageClear } = {}) {
    this.judge = new PoseJudge();
    this.onCapture = onCapture || (() => {});
    this.onComplete = onComplete || (() => {});
    this.onStageClear = onStageClear || (() => {});

    this.phase = "IDLE"; // IDLE | SCANNING | STAGE | TIP | DONE
    this.stageIdx = 0;
    this.phaseTimer = 0;
    this.totalElapsed = 0;
    this.progress = 0;
    this.statusText = "雙手向兩側張開超過肩膀 1.5 秒即可自動開始";
    this.tipPreviewMode = false;
    this.tipCountdown = 0;
    this.autoStartHold = 0;
    this.punchFlash = 0;
    this._capturedSlots = [false, false, false];
  }

  currentStage() {
    return STAGES[this.stageIdx];
  }

  _triggerCapture(slotIndex) {
    if (!this._capturedSlots[slotIndex]) {
      this._capturedSlots[slotIndex] = true;
      this.onCapture(slotIndex);
    }
  }

  start() {
    this.phase = "SCANNING";
    this.stageIdx = 0;
    this.phaseTimer = 0;
    this.totalElapsed = 0;
    this.progress = 0;
    this.autoStartHold = 0;
    this.tipPreviewMode = false;
    this.tipCountdown = 0;
    this._capturedSlots = [false, false, false];
    this.judge.resetStageState();
  }

  reset() {
    this.phase = "IDLE";
    this.stageIdx = 0;
    this.phaseTimer = 0;
    this.totalElapsed = 0;
    this.progress = 0;
    this.autoStartHold = 0;
    this.tipPreviewMode = false;
    this.tipCountdown = 0;
    this._capturedSlots = [false, false, false];
    this.statusText = "雙手向兩側張開超過肩膀 1.5 秒即可自動開始";
    this.judge.resetStageState();
  }

  goToStage(idx) {
    this.stageIdx = Math.max(0, Math.min(STAGES.length - 1, idx));
    this.phase = this.tipPreviewMode ? "TIP" : "STAGE";
    this.phaseTimer = 0;
    this.progress = 0;
    this.tipCountdown = 0;
    this.judge.resetStageState();
  }

  finishToPhotoBooth() {
    for (let i = 0; i < 3; i++) {
      this._triggerCapture(i);
    }
    this.phase = "DONE";
    this.onComplete();
  }

  prevStage() {
    if (this.phase === "IDLE" || this.phase === "SCANNING") {
      this.goToStage(0);
      return;
    }
    this.goToStage(this.stageIdx - 1);
  }

  nextStage() {
    if (this.phase === "IDLE") {
      this.start();
      return;
    }
    if (this.phase === "SCANNING") {
      this._triggerCapture(0);
      this.goToStage(0);
      return;
    }
    if (this.stageIdx === 1) {
      this._triggerCapture(1);
    }
    if (this.stageIdx < STAGES.length - 1) {
      this.goToStage(this.stageIdx + 1);
    } else {
      this._triggerCapture(2);
      this.finishToPhotoBooth();
    }
  }

  setTipPreview(enabled) {
    this.tipPreviewMode = enabled;
    if (this.phase === "STAGE" && enabled) {
      this.phase = "TIP";
      this.phaseTimer = 0;
    } else if (this.phase === "TIP" && !enabled) {
      this.phase = "STAGE";
    }
  }

  closeTipAndContinue() {
    this.tipPreviewMode = false;
    this.tipCountdown = 0;
    if (this.stageIdx < STAGES.length - 1) {
      this.goToStage(this.stageIdx + 1);
    } else {
      this.finishToPhotoBooth();
    }
  }

  _checkTriangleLockGesture(hands) {
    if (!hands || hands.length < 2) return { ok: false, count: hands?.length || 0 };

    const h1 = hands[0];
    const h2 = hands[1];
    const [L, R] = h1[9][0] < h2[9][0] ? [h1, h2] : [h2, h1];

    const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const scale = Math.max(dist2(L[0], L[9]), dist2(R[0], R[9]), 0.05);

    // 1. 雙手食指尖 (8) 相接，且形成上窄下寬的三角形 (食指指根 5 的距離 > 指尖 8)
    const tipDist = dist2(L[8], R[8]);
    const mcpDist = dist2(L[5], R[5]);
    const tipsTouch = tipDist < scale * 0.75;
    const isTriangle = mcpDist > tipDist * 1.25 && mcpDist < scale * 2.2;

    // 2. 雙手食指伸直向上（指尖 8 高於指節 6 與指根 5）
    const lIndexUp = L[8][1] < L[6][1] && L[6][1] < L[5][1];
    const rIndexUp = R[8][1] < R[6][1] && R[6][1] < R[5][1];

    // 3. 其餘三指扣合在食指下方（中指 12、無名指 16、小指 20 的 y 都低於食指尖 8）
    const lOthersLower = L[12][1] > L[8][1] + scale * 0.25 && L[16][1] > L[8][1] + scale * 0.25;
    const rOthersLower = R[12][1] > R[8][1] + scale * 0.25 && R[16][1] > R[8][1] + scale * 0.25;

    // 4. 雙手掌心 (9) 靠在一起（代表有交扣動作，而非遠距離比劃）
    const palmsClose = dist2(L[9], R[9]) < scale * 2.0;

    return {
      ok: tipsTouch && isTriangle && lIndexUp && rIndexUp && lOthersLower && rOthersLower && palmsClose,
      count: 2
    };
  }

  update(dt, sensorData, allowAutoStart = true) {
    if (this.punchFlash > 0) {
      this.punchFlash = Math.max(0, this.punchFlash - dt * 3.5);
    }

    if (this.phase === "DONE") return;

    // === 待機階段：雙手食指成三角形、其餘三指交扣，維持 3 秒自動開始 ===
    if (this.phase === "IDLE") {
      const check = allowAutoStart ? this._checkTriangleLockGesture(sensorData?.hands) : { ok: false, count: 0 };
      if (check.ok) {
        this.autoStartHold = Math.min(AUTO_START_SEC, this.autoStartHold + dt);
        this.progress = Math.round((this.autoStartHold / AUTO_START_SEC) * 100);
        this.statusText = `手勢鎖定中！請維持不動 (${this.autoStartHold.toFixed(1)}s / ${AUTO_START_SEC.toFixed(1)}s)`;

        if (this.autoStartHold >= AUTO_START_SEC) {
          this.start();
        }
      } else {
        this.autoStartHold = Math.max(0, this.autoStartHold - dt * 0.8);
        this.progress = Math.round((this.autoStartHold / AUTO_START_SEC) * 100);
        this.statusText = `雙手食指尖相接成三角形、其餘三指交扣維持 ${AUTO_START_SEC} 秒啟動 (${check.count}/2 隻手)`;
      }
      return;
    }

    this.phaseTimer += dt;
    this.totalElapsed += dt;

    // === 掃描階段 ===
    if (this.phase === "SCANNING") {
      this.progress = Math.min(100, Math.round((this.phaseTimer / 3.5) * 100));
      this.statusText = "正在建立數位殘影 (RESIDUAL SELF IMAGE)...";
      if (this.progress >= 85) {
        this._triggerCapture(0);
      }
      if (this.phaseTimer >= 3.5) {
        this.goToStage(0);
      }
      return;
    }

    // === 關卡互動階段 ===
    if (this.phase === "STAGE") {
      const stage = this.currentStage();
      const res = this.judge.evaluate(stage.id, sensorData?.joints, dt, sensorData?.hands);
      this.progress = res.progress;
      this.statusText = res.statusText;
      if (res.punchHit) this.punchFlash = 1;

      if (this.progress >= 100) {
        if (stage.id === 2) this._triggerCapture(1);
        if (stage.id === 5) this._triggerCapture(2);

        this.onStageClear(stage.id, sensorData);
        this.phase = "TIP";
        this.phaseTimer = 0;
      }
      return;
    }

    // === 過場提示階段：自動倒數轉場 ===
    if (this.phase === "TIP" && !this.tipPreviewMode) {
      const isLastStage = this.stageIdx === STAGES.length - 1;
      const waitSec = isLastStage ? LAST_TIP_TO_BOOTH_SEC : TIP_AUTO_NEXT_SEC;
      this.tipCountdown = Math.max(0, waitSec - this.phaseTimer);

      if (this.phaseTimer >= waitSec) {
        this.closeTipAndContinue();
      }
    }
  }
}
