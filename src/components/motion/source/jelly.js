// 果冻弹跳开关 · 夏夏的AI灵感 第 26 期《一颗开关的 10 种性格》· 02 Squishy Jelly
// 移植自 xiaxia-motion-library/26-switch-jelly effect.js：纯 Canvas 2D + 欠阻尼弹簧物理。
// 剥离了整页棚拍背景、标题文字、颗粒纹理、Web Audio 拟音与演示时间轴；只保留开关本体与交互弹簧。
//
// 用法：
//   const ctl = createJellyController();
//   ctl.flip(checked);            // 受控值变化时入队一次拨动事件
//   ctl.update(dt);               // 每帧推进时间（秒）
//   const state = ctl.buildState();
//   renderJelly(canvas, state, { width, height });

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const u = clamp((x - a) / Math.max(1e-9, b - a), 0, 1);
  return u * u * (3 - 2 * u);
};
const easeOutCubic = (x) => { const u = clamp(x); return 1 - (1 - u) ** 3; };
const easeOutQuart = (x) => { const u = clamp(x); return 1 - (1 - u) ** 4; };

function rgba(c, a) {
  return `rgba(${c[0]},${c[1]},${c[2]},${clamp(a, 0, 1)})`;
}

function roundRect(c, x, y, w, h, r) {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  // 圆角达到半高时退化为两端半圆的胶囊路径：直接用左右两个半圆弧，
  // 避免圆角矩形 arcTo 在大圆角处残留钝角，端部更饱满圆润。
  if (rr >= h * 0.5 - 0.5) {
    const r2 = h / 2;
    c.beginPath();
    c.moveTo(x + r2, y);
    c.lineTo(x + w - r2, y);
    c.arc(x + w - r2, y + r2, r2, -Math.PI / 2, Math.PI / 2);
    c.lineTo(x + r2, y + h);
    c.arc(x + r2, y + r2, r2, Math.PI / 2, Math.PI * 1.5);
    c.closePath();
    return;
  }
  c.beginPath();
  c.moveTo(x + rr, y);
  c.arcTo(x + w, y, x + w, y + h, rr);
  c.arcTo(x + w, y + h, x, y + h, rr);
  c.arcTo(x, y + h, x, y, rr);
  c.arcTo(x, y, x + w, y, rr);
  c.closePath();
}

// 原片舞台坐标系：托盘 564×276，圆角 138，果冻球半径 106。
const TW = 564;
const TH = 276;
const TR = 138;
const BLOB_R = 106;

function drawSwitch(c, s) {
  const hitDtAll = s.hitDt >= 0 ? s.hitDt : 0;
  const hasHit = s.hitDt >= 0;
  const hitDir = s.lastTo === 0 ? -1 : 1; // +1 撞右壁，-1 撞左壁

  const pos = s.pos;
  const vel = s.vel;
  const speedStretch = Math.min(0.36, Math.abs(vel) * 0.068);
  let stretchX = 1.0 + speedStretch;
  let stretchY = 1.0 / (1.0 + speedStretch * 0.78);
  let wobblePhase = 0;
  let bubbleLag = -clamp(vel * 4.5, -26, 26);

  if (s.pressP > 0) {
    const p = easeOutCubic(s.pressP);
    stretchX += p * 0.24;
    stretchY *= (1 - p * 0.12);
  }
  const flightDur = 0.095;
  if (hasHit && hitDtAll >= flightDur) {
    const hitDt = hitDtAll - flightDur;
    const hitRamp = smoothstep(0, 0.032, hitDt);
    const jiggle = Math.exp(-hitDt * 6.5) * Math.cos(hitDt * 30.0) * hitRamp;
    const jiggleSin = Math.exp(-hitDt * 6.5) * Math.sin(hitDt * 30.0) * hitRamp;
    stretchX = stretchX - 0.28 * jiggle;
    stretchY = stretchY + 0.28 * jiggle;
    wobblePhase = jiggleSin * hitDir;
    bubbleLag += 20 * jiggleSin * hitDir;
  }

  const colT = smoothstep(0.18, 0.92, clamp(pos));
  const baseCol = [Math.round(lerp(255, 32, colT)), Math.round(lerp(88, 214, colT)), Math.round(lerp(132, 156, colT))];
  const deepCol = [Math.round(lerp(214, 14, colT)), Math.round(lerp(42, 158, colT)), Math.round(lerp(88, 114, colT))];
  const hiCol = [Math.round(lerp(255, 165, colT)), Math.round(lerp(195, 255, colT)), Math.round(lerp(212, 232, colT))];

  // 托盘撞墙回弹
  let traySX = 1.0, traySY = 1.0, trayShiftX = 0;
  if (hasHit && hitDtAll > flightDur) {
    const hitDt = hitDtAll - flightDur;
    const trayKick = Math.exp(-hitDt * 9.5) * Math.sin(hitDt * 25.0);
    traySX = 1.0 + 0.044 * trayKick;
    traySY = 1.0 - 0.032 * trayKick;
    trayShiftX = 9.5 * trayKick * hitDir;
  }

  // 托盘（轨道）
  c.save();
  c.translate(trayShiftX, 0);
  c.scale(traySX, traySY);
  // 落影压到极淡：部分安卓 webview 会把 canvas 阴影画成方形投影，
  // 在球贴壁端下方露出浅色矩形框，立体感改由渐变与高光承担。
  c.save();
  c.shadowColor = 'rgba(120, 96, 104, 0.05)';
  c.shadowBlur = 5;
  c.shadowOffsetY = 1;
  roundRect(c, -TW / 2, -TH / 2, TW, TH, TR);
  const trayG = c.createLinearGradient(0, -TH / 2, 0, TH / 2);
  trayG.addColorStop(0, 'rgba(255,255,255,0.94)');
  trayG.addColorStop(1, rgba(hiCol, 0.38));
  c.fillStyle = trayG;
  c.fill();
  c.restore();

  const IN = 10;
  c.save();
  roundRect(c, -TW / 2 + IN, -TH / 2 + IN, TW - 2 * IN, TH - 2 * IN, (TH - 2 * IN) / 2);
  const inG = c.createLinearGradient(0, -TH / 2, 0, TH / 2);
  inG.addColorStop(0, rgba(baseCol, 0.10));
  inG.addColorStop(1, 'rgba(255,255,255,0.5)');
  c.fillStyle = inG;
  c.fill();
  c.restore();

  // 轨道外轮廓：一圈细柔亮白描边，小尺寸下也保持可见。
  c.save();
  roundRect(c, -TW / 2, -TH / 2, TW, TH, TR);
  c.strokeStyle = 'rgba(255,255,255,0.8)';
  c.lineWidth = 3;
  c.stroke();
  c.restore();
  c.restore();

  const blobR = BLOB_R;
  const bx = lerp(-TW / 2 + 138, TW / 2 - 144, clamp(pos, -0.02, 1.02));

  c.save();
  c.translate(bx, 0);

  // 撞墙时挤出的小色点
  if (hasHit && hitDtAll > flightDur && hitDtAll < 0.44) {
    const u = (hitDtAll - flightDur) / (0.44 - flightDur);
    for (let i = 0; i < 6; i++) {
      const ang = (hitDir > 0 ? 0 : Math.PI) + (-0.95 + i * 0.38);
      const dist = 85 + easeOutQuart(u) * (88 + (i % 3) * 26);
      const dx = Math.cos(ang) * dist;
      const dy = Math.sin(ang) * dist + u * u * 36;
      const dr = (1 - u) * (10 + (i % 2) * 5);
      c.beginPath();
      c.arc(dx, dy, Math.max(0.5, dr), 0, Math.PI * 2);
      c.fillStyle = rgba(baseCol, (1 - u) * 0.78);
      c.fill();
    }
  }

  // 果冻球（有机波纹轮廓）
  c.save();
  c.shadowColor = rgba(deepCol, 0.14);
  c.shadowBlur = 7;
  c.shadowOffsetY = 2;
  c.beginPath();
  const N = 64;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const nearWall = (hitDir > 0 && pos > 0.88 && ca > 0) || (hitDir < 0 && pos < 0.12 && ca < 0);
    const wallFlatten = nearWall ? Math.max(0, 1 - stretchX) * ca * ca * 26 * hitDir : 0;
    const organicRipple = wobblePhase * Math.cos(3 * a) * 9;
    const px = ca * blobR * stretchX - wallFlatten + organicRipple;
    const py = sa * blobR * stretchY + Math.sin(2 * a) * wobblePhase * 5;
    i === 0 ? c.moveTo(px, py) : c.lineTo(px, py);
  }
  c.closePath();

  const jg = c.createRadialGradient(-28 * stretchX, -34 * stretchY, 12, 8, 12, blobR * 1.25);
  jg.addColorStop(0, rgba(hiCol, 0.96));
  jg.addColorStop(0.32, rgba(baseCol, 0.92));
  jg.addColorStop(0.78, rgba(deepCol, 0.94));
  jg.addColorStop(1, rgba(hiCol, 0.82));
  c.fillStyle = jg;
  c.fill();
  c.restore();

  // 果冻内气泡
  const bubbles = [
    { x: -34, y: -18, r: 10 }, { x: 24, y: 26, r: 13 }, { x: -12, y: 36, r: 7 },
    { x: 38, y: -14, r: 8 }, { x: -42, y: 18, r: 6 }, { x: 6, y: -32, r: 5 },
  ];
  for (let i = 0; i < bubbles.length; i++) {
    const bb = bubbles[i];
    const ox = bb.x * stretchX + bubbleLag * (0.7 + 0.1 * i);
    const oy = bb.y * stretchY + Math.sin(s.t * 3 + i) * 3;
    c.beginPath();
    c.arc(ox, oy, bb.r, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.42)';
    c.fill();
    c.beginPath();
    c.arc(ox - bb.r * 0.3, oy - bb.r * 0.3, bb.r * 0.32, 0, Math.PI * 2);
    c.fillStyle = 'rgba(255,255,255,0.88)';
    c.fill();
  }

  // 顶部与底部高光
  c.save();
  c.scale(stretchX, stretchY);
  c.beginPath();
  c.ellipse(-26, -46, 44, 19, -0.35, 0, Math.PI * 2);
  const specG = c.createLinearGradient(0, -68, 0, -24);
  specG.addColorStop(0, 'rgba(255,255,255,0.92)');
  specG.addColorStop(1, 'rgba(255,255,255,0.06)');
  c.fillStyle = specG;
  c.fill();
  c.beginPath();
  c.ellipse(38, 52, 26, 9, -0.3, 0, Math.PI * 2);
  c.fillStyle = 'rgba(255,255,255,0.34)';
  c.fill();
  c.restore();

  c.restore();
}

// 交互弹簧状态机：单弹簧模型。
// 只维护当前位置 pos / 速度 vel / 目标端 target，弹簧从当前位置连续收敛到目标，
// 不再把历史事件的弹簧位移线性叠加——反复快速拨动时位置不会反向振荡、不会脱钩。
export function createJellyController() {
  const STIFF = 310;
  const DAMP = 15.5;
  let liveT = 0;
  let pos = 0;          // 0 = 左(关)，1 = 右(开)，欠阻尼下可越调
  let vel = 0;
  let target = 0;
  let lastTo = 0;
  let pressStart = -Infinity;
  let hitT = -Infinity;
  let pressed = false;

  // 入队一次拨动：设目标端，记录按压起点与撞壁计时。
  function flip(to) {
    target = to ? 1 : 0;
    lastTo = target;
    pressStart = liveT;
    hitT = -Infinity;
    pressed = true;
  }

  function update(dt) {
    const d = Math.min(0.05, Math.max(0, dt));
    liveT += d;
    // 按压预压只在最初 85ms 内有效，过后复位，避免静止态球被持续拉成椭圆。
    if (pressed && liveT - pressStart > 0.085) pressed = false;
    // 欠阻尼弹簧：朝目标端收敛，自带过冲回弹（果冻弹跳手感）。
    const acc = STIFF * (target - pos) - DAMP * vel;
    vel += acc * d;
    pos += vel * d;
    // 首次到达目标端附近时记下撞壁时刻，供撞墙挤压/抖动使用。
    if (hitT === -Infinity) {
      const reached = target === 1 ? pos >= 0.99 : pos <= 0.01;
      if (reached) hitT = liveT;
    }
    // 静止吸附：消除微振荡，保证末态严格落在目标端。
    if (Math.abs(pos - target) < 0.002 && Math.abs(vel) < 0.005) {
      pos = target;
      vel = 0;
    }
  }

  function buildState() {
    const pressDur = 0.085;
    const pressP = pressed ? clamp((liveT - pressStart) / pressDur, 0, 1) : 0;
    const hitDt = hitT === -Infinity ? -1 : liveT - hitT;
    return {
      t: liveT,
      pos,
      vel,
      target,
      pressP,
      lastTo,
      hitDt,
      curOn: target,
      mini: false,
    };
  }

  // 瞬时就位：不播弹簧，直接把开关落到指定状态（用于初始值）。
  function setInstant(to) {
    target = to ? 1 : 0;
    lastTo = target;
    pos = target;
    vel = 0;
    hitT = -Infinity;
    pressed = false;
  }

  return {
    flip,
    update,
    buildState,
    setInstant,
    get curOn() { return target; },
  };
}

// 把开关画到画布上。画布尺寸由组件按 width/height × DPR 设好。
export function renderJelly(canvas, state, { width, height }) {
  const c = canvas.getContext('2d');
  if (!c) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, width, height);
  c.save();
  c.translate(width / 2, height / 2);
  // 宽高方向都参与缩放并取较小值，再整体内缩留安全边，
  // 避免轨道端部圆弧外缘被画布边界裁成直边（左端圆、右端方的根因）。
  const s = Math.min(width / TW, height / TH) * 0.88;
  c.scale(s, s);
  drawSwitch(c, state);
  c.restore();
}
