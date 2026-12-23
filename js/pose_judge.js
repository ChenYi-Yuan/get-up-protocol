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

function handAngle(pStart, pEnd) {
  const dx = pEnd[0] - pStart[0];
  const dy = pStart[1] - pEnd[1];
  return (Math.atan2(dy, dx) * 180) / Math.PI;
}

const STAGE1_HOLD_SEC = 6.0;
const STAGE2_TARGET_SETS = 3;
const STAGE3_SIDE_SEC = 3.0;
const TNDA_SEQ = ["T", "N", "D", "A"];
const STAGE4_HOLD_SEC = 1.5; // 展場建議 1.5 秒（要改回 3.0 改這裡即可）
const STAGE5_TARGET_PUNCHES = 12;

function checkTndaLetter(leftLm, rightLm, target) {
  const scale = Math.max(dist(leftLm[0], leftLm[9]), dist(rightLm[0], rightLm[9]), 0.05);
  const lAng = handAngle(leftLm[0], leftLm[12]);
  const rAng = handAngle(rightLm[0], rightLm[12]);

  if (target === "T") {
    const lVert = Math.abs(lAng) >= 45 && Math.abs(lAng) <= 135;
    const rVert = Math.abs(rAng) >= 45 && Math.abs(rAng) <= 135;
    const lHorz = Math.abs(lAng) <= 40 || Math.abs(lAng) >= 140;
    const rHorz = Math.abs(rAng) <= 40 || Math.abs(rAng) >= 140;
    if ((lVert && rHorz) || (rVert && lHorz)) {
      let minD = Infinity;
      for (const i of [0, 9, 12]) {
        for (const j of [0, 9, 12]) {
          minD = Math.min(minD, dist(leftLm[i], rightLm[j]));
        }
      }
      return minD < scale * 2.2
        ? { ok: true, msg: "T 鎖定中！" }
        : { ok: false, msg: "T：請將雙手再靠近一點" };
    }
    return { ok: false, msg: "T：一手垂直、一手水平交叉" };
  }

  if (target === "N") {
    const lDown = leftLm[12][1] > leftLm[0][1];
    const rUp = rightLm[12][1] < rightLm[0][1];
    const thumbsNear = dist(leftLm[4], rightLm[4]) < scale * 2.2;
    if (lDown && rUp && thumbsNear) return { ok: true, msg: "N 鎖定中！" };
    return { ok: false, msg: "N：左手朝下、右手朝上，拇指靠近" };
  }

  if (target === "D") {
    const lVert = lAng >= 75 && lAng <= 115;
    const rCurvedC = rightLm[5][0] > rightLm[8][0];
    const topNear = Math.min(dist(leftLm[8], rightLm[8]), dist(leftLm[12], rightLm[8])) < scale * 1.9;
    const botNear = Math.min(dist(leftLm[0], rightLm[4]), dist(leftLm[5], rightLm[4])) < scale * 2.0;
    const cOpen = (rightLm[4][1] - rightLm[8][1]) > scale * 0.4;
    if (lVert && rCurvedC && topNear && botNear && cOpen) return { ok: true, msg: "D 鎖定中！" };
    return { ok: false, msg: "D：左手打直、右手比 C 靠上左手" };
  }

  if (target === "A") {
    const lSlant = lAng >= 20 && lAng <= 70;
    const rSlant = rAng >= 110 && rAng <= 160;
    const apexDist = Math.min(dist(leftLm[8], rightLm[8]), dist(leftLm[12], rightLm[12]));
    const wristDist = dist(leftLm[0], rightLm[0]);
    const isTriangle = apexDist < scale * 1.7 && wristDist > apexDist * 1.5;
    const thumbXOverlap = leftLm[4][0] >= rightLm[4][0];
    const thumbYAlign = Math.abs(leftLm[4][1] - rightLm[4][1]) < scale * 0.4;
    const thumbClose = Math.min(
      dist(leftLm[4], rightLm[4]),
      dist(leftLm[4], rightLm[3]),
      dist(rightLm[4], leftLm[3])
    ) < scale * 0.65;
    if (lSlant && rSlant && isTriangle && thumbXOverlap && thumbYAlign && thumbClose) {
      return { ok: true, msg: "A 鎖定中！" };
    }
    return { ok: false, msg: "A：雙手斜靠成三角形、拇指重疊" };
  }

  return { ok: false, msg: "" };
}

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
    this.lPunchReady = true;
    this.rPunchReady = true;
    this.prevLWrist = null;
    this.prevRWrist = null;
  }

  addStage2Collect() {
    this.stage2Count = Math.min(STAGE2_TARGET_SETS, this.stage2Count + 1);
  }

  evaluate(stageId, joints, dt, hands = []) {
    // === 第 4 關：雙手比出 T → N → D → A（優先使用 HandLandmarker 的 hands 資料） ===
    if (stageId === 4) {
      this.passCooldown = Math.max(0, this.passCooldown - dt);
      const target = TNDA_SEQ[this.passStep] || "A";
      let matched = false;
      let msg = `請舉起雙手比出「${target}」(${hands?.length || 0}/2 隻手)`;

      if (this.passStep < TNDA_SEQ.length && hands && hands.length >= 2) {
        const h1 = hands[0];
        const h2 = hands[1];
        const [leftLm, rightLm] = h1[9][0] < h2[9][0] ? [h1, h2] : [h2, h1];
        const res = checkTndaLetter(leftLm, rightLm, target);
        matched = res.ok;
        msg = res.msg;
      }

      let beatHit = false;
      if (this.passStep < TNDA_SEQ.length && this.passCooldown <= 0) {
        if (matched) {
          this.passHoldSec += dt;
          if (this.passHoldSec >= STAGE4_HOLD_SEC) {
            this.passStep += 1;
            this.passHoldSec = 0;
            this.passCooldown = 0.4;
            beatHit = true;
          }
        } else {
          this.passHoldSec = Math.max(0, this.passHoldSec - dt * 0.5);
        }
      }

      const progress = Math.min(
        100,
        Math.round(((this.passStep + Math.min(1, this.passHoldSec / STAGE4_HOLD_SEC)) / TNDA_SEQ.length) * 100)
      );
      const statusText = this.passStep >= TNDA_SEQ.length
        ? "TNDA 密碼驗證通過！"
        : `${msg} (${this.passHoldSec.toFixed(1)}s / ${STAGE4_HOLD_SEC.toFixed(1)}s)`;

      return { progress, statusText, punchHit: beatHit };
    }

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

    // === 第 5 關：連續左右出拳（收拳 -> 出拳 狀態機，12 拳擊破防護罩） ===
    if (stageId === 5) {
      if (!lw || !rw || !le || !re) {
        return { progress: 0, statusText: "雙手握拳舉至胸前，準備左右出拳", punchHit: false };
      }
      this.punchCooldown = Math.max(0, this.punchCooldown - dt);

      const lAngle = calcAngle(ls, le, lw);
      const rAngle = calcAngle(rs, re, rw);
      const lReach = dist(lw, ls) / sw;
      const rReach = dist(rw, rs) / sw;
      const lInZone = Math.abs(lw[1] - shoulderY) < 0.95 * sw;
      const rInZone = Math.abs(rw[1] - shoulderY) < 0.95 * sw;

      if (lAngle < 100 || lReach < 0.85) this.lPunchReady = true;
      if (rAngle < 100 || rReach < 0.85) this.rPunchReady = true;

      let punchHit = false;
      if (this.prevLWrist && this.prevRWrist && dt > 0.001) {
        const lSpeed = dist(lw, this.prevLWrist) / dt;
        const rSpeed = dist(rw, this.prevRWrist) / dt;
        const lPunch = this.lPunchReady && lInZone && lAngle > 115 && lReach > 1.1 && lSpeed > 0.8;
        const rPunch = this.rPunchReady && rInZone && rAngle > 115 && rReach > 1.1 && rSpeed > 0.8;

        if (this.punchCooldown <= 0 && (lPunch || rPunch)) {
          this.punchCount = Math.min(STAGE5_TARGET_PUNCHES, this.punchCount + 1);
          this.punchCooldown = 0.22;
          if (lPunch) this.lPunchReady = false;
          if (rPunch) this.rPunchReady = false;
          punchHit = true;
        }
      }

      this.prevLWrist = [...lw];
      this.prevRWrist = [...rw];

      const progress = Math.round((this.punchCount / STAGE5_TARGET_PUNCHES) * 100);
      return {
        progress,
        statusText: `左右快速出拳擊破母體！(${this.punchCount}/${STAGE5_TARGET_PUNCHES})`,
        punchHit
      };
    }

    return { progress: 0, statusText: "", punchHit: false };
  }
}
