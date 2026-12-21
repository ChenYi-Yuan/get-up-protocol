function dist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function calcAngle(a, b, c) {
  const bax = a[0] - b[0], bay = a[1] - b[1];
  const bcx = c[0] - b[0], bcy = c[1] - b[1];
  const mag = Math.hypot(bax, bay) * Math.hypot(bcx, bcy) || 1;
  const cos = Math.max(-1, Math.min(1, (bax * bcx + bay * bcy) / mag));
  return (Math.acos(cos) * 180) / Math.PI;
}

const STAGE1_HOLD_SEC = 6.0;
const STAGE2_TARGET_SETS = 3;
const STAGE3_SIDE_SEC = 3.0;
const STAGE4_HOLD_SEC = 0.5;
const STAGE5_TARGET_PUNCHES = 12;

export class PoseJudge {
  constructor() {
    this.resetStageState();
  }

  resetStageState() {
    this.holdSec = 0;
    this.stage2Count = 0;
    this.twistLeftSec = 0;
    this.twistRightSec = 0;
    this.passStep = 0;
    this.passHoldSec = 0;
    this.passCooldown = 0;
    this.punchCount = 0;
    this.punchCooldown = 0;
    this.prevLWrist = null;
    this.prevRWrist = null;
  }

  addStage2Collect() {
    this.stage2Count = Math.min(STAGE2_TARGET_SETS, this.stage2Count + 1);
  }

  evaluate(stageId, joints, dt) {
    if (!joints || !joints.l_shoulder || !joints.r_shoulder) {
      return { progress: 0, statusText: "請站入鏡頭中央，顯示完整上半身", punchHit: false };
    }

    const ls = joints.l_shoulder;
    const rs = joints.r_shoulder;
    const le = joints.l_elbow;
    const re = joints.r_elbow;
    const lw = joints.l_wrist;
    const rw = joints.r_wrist;
    const lh = joints.l_hip;
    const rh = joints.r_hip;

    const sw = Math.max(0.06, dist(ls, rs));
    const shoulderY = (ls[1] + rs[1]) * 0.5;

    // === 第 1 關：雙手高舉過頭頂（6.0 秒） ===
    if (stageId === 1) {
      if (!lw || !rw || !le || !re) return { progress: 0, statusText: "請舉起雙手", punchHit: false };
      const highEnough = lw[1] < shoulderY - 0.55 * sw && rw[1] < shoulderY - 0.55 * sw;
      const straightEnough = calcAngle(ls, le, lw) > 130 && calcAngle(rs, re, rw) > 130;

      if (highEnough && straightEnough) {
        this.holdSec = Math.min(STAGE1_HOLD_SEC, this.holdSec + dt);
      } else {
        this.holdSec = Math.max(0, this.holdSec - dt * 0.4);
      }
      const progress = Math.round((this.holdSec / STAGE1_HOLD_SEC) * 100);
      return {
        progress,
        statusText: (highEnough && straightEnough)
          ? `動作達標！維持伸展 (${this.holdSec.toFixed(1)}s / ${STAGE1_HOLD_SEC.toFixed(1)}s)`
          : "請將雙手盡量高舉過頭並伸直",
        punchHit: false
      };
    }

    // === 第 2 關：雙手同時觸碰收集左右道具（3 組） ===
    if (stageId === 2) {
      const progress = Math.round((this.stage2Count / STAGE2_TARGET_SETS) * 100);
      const statusText = this.stage2Count >= STAGE2_TARGET_SETS
        ? "道具收集完成！"
        : `伸展雙手同時碰觸硬幣與鑰匙 (${this.stage2Count}/${STAGE2_TARGET_SETS})`;
      return { progress, statusText, punchHit: false };
    }

    // === 第 3 關：上半身左右大幅度旋轉扭轉（左右各維持 3.0 秒） ===
    if (stageId === 3) {
      if (!lw || !rw || !lh || !rh) return { progress: 0, statusText: "請左右轉動上半身", punchHit: false };
      const midX = (ls[0] + rs[0] + lh[0] + rh[0]) * 0.25;
      const bothLeft = lw[0] < midX - 0.35 * sw && rw[0] < midX - 0.35 * sw;
      const bothRight = lw[0] > midX + 0.35 * sw && rw[0] > midX + 0.35 * sw;

      if (bothLeft) this.twistLeftSec = Math.min(STAGE3_SIDE_SEC, this.twistLeftSec + dt);
      if (bothRight) this.twistRightSec = Math.min(STAGE3_SIDE_SEC, this.twistRightSec + dt);

      const leftDone = this.twistLeftSec >= STAGE3_SIDE_SEC;
      const rightDone = this.twistRightSec >= STAGE3_SIDE_SEC;
      const progress = Math.round(((this.twistLeftSec + this.twistRightSec) / (STAGE3_SIDE_SEC * 2)) * 100);

      let hint = `左 ${this.twistLeftSec.toFixed(1)}s/${STAGE3_SIDE_SEC}s ｜ 右 ${this.twistRightSec.toFixed(1)}s/${STAGE3_SIDE_SEC}s`;
      if (leftDone && !rightDone) hint = `左側完成！請轉向右側維持 (${this.twistRightSec.toFixed(1)}s / ${STAGE3_SIDE_SEC.toFixed(1)}s)`;
      else if (!leftDone && rightDone) hint = `右側完成！請轉向左側維持 (${this.twistLeftSec.toFixed(1)}s / ${STAGE3_SIDE_SEC.toFixed(1)}s)`;
      else if (bothLeft && !leftDone) hint = `很好！左側扭轉維持中 (${this.twistLeftSec.toFixed(1)}s / ${STAGE3_SIDE_SEC.toFixed(1)}s)`;
      else if (bothRight && !rightDone) hint = `很好！右側扭轉維持中 (${this.twistRightSec.toFixed(1)}s / ${STAGE3_SIDE_SEC.toFixed(1)}s)`;
      else if (progress >= 100) hint = "機關解鎖！電梯門正在開啟...";

      return { progress, statusText: hint, punchHit: false };
    }

    // === 第 4 關：4 拍節奏動作密碼（左送 → 右送 → 雙手大開 → 雙手高舉） ===
    if (stageId === 4) {
      if (!lw || !rw) return { progress: 0, statusText: "請舉起雙手進入密碼驗證", punchHit: false };

      this.passCooldown = Math.max(0, this.passCooldown - dt);
      const midX = (ls[0] + rs[0]) * 0.5;
      const wristDist = dist(lw, rw);

      const reachLeft = lw[0] < midX - 1.15 * sw || rw[0] < midX - 1.15 * sw;
      const reachRight = lw[0] > midX + 1.15 * sw || rw[0] > midX + 1.15 * sw;
      const bothOpen = wristDist > 1.95 * sw;
      const bothUp = lw[1] < shoulderY - 0.45 * sw && rw[1] < shoulderY - 0.45 * sw;

      const STEPS = [
        { label: "◀ 向左外送", ok: reachLeft && !bothOpen },
        { label: "▶ 向右外送", ok: reachRight && !bothOpen },
        { label: "◀▶ 雙手大開", ok: bothOpen },
        { label: "▲ 雙手高舉", ok: bothUp }
      ];

      let beatHit = false;
      if (this.passStep < 4 && this.passCooldown <= 0) {
        const cur = STEPS[this.passStep];
        if (cur.ok) {
          this.passHoldSec += dt;
          if (this.passHoldSec >= STAGE4_HOLD_SEC) {
            this.passStep += 1;
            this.passHoldSec = 0;
            this.passCooldown = 0.35;
            beatHit = true;
          }
        } else {
          this.passHoldSec = Math.max(0, this.passHoldSec - dt * 0.8);
        }
      }

      const progress = Math.min(
        100,
        Math.round(((this.passStep + Math.min(1, this.passHoldSec / STAGE4_HOLD_SEC)) / 4) * 100)
      );
      const statusText = this.passStep >= 4
        ? "4 拍密碼驗證通過！"
        : `第 ${this.passStep + 1} 拍：${STEPS[this.passStep].label} (${this.passStep}/4)`;

      return { progress, statusText, punchHit: beatHit };
    }

    // === 第 5 關：連續左右出拳（12 拳擊破防護罩） ===
    if (stageId === 5) {
      if (!lw || !rw || !le || !re) return { progress: 0, statusText: "準備左右出拳", punchHit: false };
      this.punchCooldown = Math.max(0, this.punchCooldown - dt);

      let punchHit = false;
      if (this.prevLWrist && this.prevRWrist && dt > 0.001) {
        const lSpeed = dist(lw, this.prevLWrist) / dt;
        const rSpeed = dist(rw, this.prevRWrist) / dt;
        const lExtended = calcAngle(ls, le, lw) > 130;
        const rExtended = calcAngle(rs, re, rw) > 130;

        if (this.punchCooldown <= 0 && ((lSpeed > 1.5 && lExtended) || (rSpeed > 1.5 && rExtended))) {
          this.punchCount = Math.min(STAGE5_TARGET_PUNCHES, this.punchCount + 1);
          this.punchCooldown = 0.35;
          punchHit = true;
        }
      }

      this.prevLWrist = [...lw];
      this.prevRWrist = [...rw];

      const progress = Math.round((this.punchCount / STAGE5_TARGET_PUNCHES) * 100);
      return {
        progress,
        statusText: `快速左右出拳擊破母體防護罩！(${this.punchCount}/${STAGE5_TARGET_PUNCHES})`,
        punchHit
      };
    }

    return { progress: 0, statusText: "", punchHit: false };
  }
}
