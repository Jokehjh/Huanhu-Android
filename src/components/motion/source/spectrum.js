// 夏夏的AI灵感 · 第 28 期《一格音量的 10 种响法》· 03 频谱声柱墙音量（Studio Spectrum Wall）
// 纯 HTML5 Canvas 2D 原片同源渲染器，零外部框架与图片依赖，MIT 开源。

  const W = 1440, H = 1080, CX = W / 2, CY = H / 2;
  const BPM = 128.0;
  const BEAT = 60.0 / BPM;
  const BAR = BEAT * 4.0;
  const TAU = Math.PI * 2;

  const FONT_CN = '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", -apple-system, sans-serif';
  const FONT_NUM = '"SF Pro Display", "Helvetica Neue", -apple-system, sans-serif';
  const FONT_MONO = '"SF Mono", "Menlo", "JetBrains Mono", monospace';

  // 严格确定性数学工具（零 Math.random）
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (a, m) => ((a % m) + m) % m;
  const smoothstep = (e0, e1, x) => { const t = clamp((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const easeInCubic = (t) => Math.pow(clamp(t), 3);
  const easeInOutCubic = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
  const easeOutBack = (t, s = 1.45) => { const x = clamp(t) - 1; return 1 + (s + 1) * x * x * x + s * x * x; };
  const springHit = (dt, freq = 18, damp = 6.2) => (dt > 0 ? Math.exp(-damp * dt) * Math.sin(freq * dt) : 0);
  const beatKick = (lt) => Math.exp(-mod(Math.max(0, lt) / BEAT, 1) * 7.8);
  const hash1 = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123; return s - Math.floor(s); };
  const mixRGB = (a, b, t) => [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)), Math.round(lerp(a[2], b[2], t))];
  const rgb = (v, a = 1) => `rgba(${v[0]},${v[1]},${v[2]},${clamp(a)})`;

  function roundPath(c, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    if (c.roundRect) {
      c.roundRect(x, y, w, h, rr);
    } else {
      c.moveTo(x + rr, y);
      c.arcTo(x + w, y, x + w, y + h, rr);
      c.arcTo(x + w, y + h, x, y + h, rr);
      c.arcTo(x, y + h, x, y, rr);
      c.arcTo(x, y, x + w, y, rr);
      c.closePath();
    }
  }

  function linearGrad(c, x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [p, col] of stops) g.addColorStop(p, col);
    return g;
  }

  function haze(c, x, y, rx, ry, col, a) {
    if (a <= 0.002 || rx <= 0 || ry <= 0) return;
    c.save(); c.translate(x, y); c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgb(col, a));
    g.addColorStop(0.28, rgb(col, a * 0.56));
    g.addColorStop(0.64, rgb(col, a * 0.16));
    g.addColorStop(1, rgb(col, 0));
    c.fillStyle = g; c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  function uiText(c, str, x, y, size, color, weight = 500, align = 'center', fam = FONT_CN) {
    c.save();
    c.font = `${weight} ${size}px ${fam}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.fillText(str, x, y);
    c.restore();
  }

  // 确定性微纸纹平铺纹理
  const grainPattern = (() => {
    const g = document.createElement('canvas'); g.width = 160; g.height = 160;
    const gc = g.getContext('2d'); const img = gc.createImageData(160, 160);
    let seed = 519283;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const bv = (seed >>> 24) & 255, d = bv > 128 ? 255 : 0;
      img.data[i] = d; img.data[i + 1] = d; img.data[i + 2] = d;
      img.data[i + 3] = Math.round(((seed >>> 16) & 15) * 0.52);
    }
    gc.putImageData(img, 0, 0);
    return gc.createPattern(g, 'repeat');
  })();


  function drawHexBolt(c, x, y, r) {
    c.save(); c.translate(x, y);
    c.beginPath(); c.arc(0, 0, r, 0, TAU);
    c.fillStyle = linearGrad(c, -r, -r, r, r, [[0, '#6A6C72'], [0.5, '#2C2E33'], [1, '#101114']]);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.7; c.stroke();
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + Math.PI / 6;
      const px = Math.cos(a) * r * 0.52, py = Math.sin(a) * r * 0.52;
      if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = '#090A0C'; c.fill();
    c.restore();
  }

  let liveOverride = null;

  // ================= 原片同源核心绘制逻辑（频谱声柱墙音量） =================
  function getVol03(lt) {
    if (liveOverride !== null) return liveOverride;
    const p = clamp(lt / BAR);
    if (p < 0.25) return lerp(0.34, 0.84, easeOutCubic(p / 0.25));
    if (p < 0.54) return lerp(0.84, 1.00, easeOutCubic((p - 0.25) / 0.29));
    if (p < 0.78) return lerp(1.00, 0.56, easeInOutCubic((p - 0.54) / 0.24));
    return lerp(0.56, 0.78, easeOutCubic((p - 0.78) / 0.22));
  }

  function drawVL03_SpectrumWall(c, lt, opts = {}) {
    const mini = !!opts.mini;
    const masterVol = getVol03(lt);
    const bk = beatKick(lt);

    c.save();
    haze(c, 0, 0, 210, 180, [222, 188, 128], 0.08 + 0.08 * masterVol);

    // 1. 拉丝黑钛录音室面板外壳＋4 螺栓
    c.save();
    c.shadowColor = 'rgba(0,0,0,0.84)'; c.shadowBlur = 24; c.shadowOffsetY = 10;
    roundPath(c, -134, -108, 268, 216, 16);
    c.fillStyle = linearGrad(c, -134, -108, 134, 108, [[0, '#2B2C32'], [0.5, '#15161B'], [1, '#0B0C0F']]);
    c.fill();
    c.restore();
    roundPath(c, -134, -108, 268, 216, 16);
    c.strokeStyle = 'rgba(232,226,214,0.22)'; c.lineWidth = 1.2; c.stroke();

    for (const sx of [-122, 122]) for (const sy of [-96, 96]) drawHexBolt(c, sx, sy, 3.6);

    // 凹陷玻璃黑显屏
    roundPath(c, -112, -84, 186, 168, 8);
    c.fillStyle = '#0A0B0E'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = 1.0; c.stroke();

    // 2. 10 列×12 段高定音频柱（底象牙白→中香槟金→顶暗朱砂 Peak-Hold 悬浮点！）
    const cols = 10, rows = 12;
    const colW = 12, gapX = 5.2, rowH = 8.5, gapY = 4.2;
    const x0 = -112 + 10, yBot = 84 - 12;

    for (let col = 0; col < cols; col++) {
      // 确定性频段包络（中低频饱满、高频灵动）
      const envShape = 0.72 + 0.28 * Math.sin((col / (cols - 1)) * Math.PI);
      const osc = 0.5 + 0.5 * Math.sin(lt * (11 + col * 1.3) + col * 0.9);
      const curLvl = clamp(masterVol * envShape * (0.64 + 0.36 * osc + 0.14 * bk));
      const peakLvl = clamp(curLvl + 0.16 * (1 - mod(lt * 1.8 + col * 0.17, 1) * 0.6));
      const litCount = Math.round(curLvl * rows);
      const peakRow = Math.min(rows - 1, Math.round(peakLvl * rows));
      const cx = x0 + col * (colW + gapX);

      for (let r = 0; r < rows; r++) {
        const ry = yBot - (r + 1) * rowH - r * gapY;
        const isLit = r < litCount;
        const isPeak = r === peakRow && litCount > 0;
        let fill = 'rgba(255,255,255,0.045)';
        if (isLit || isPeak) {
          if (r >= 10) fill = '#C93B32';      // 克制暗朱砂红区
          else if (r >= 6) fill = '#DFBF80';  // 18K 香槟金中区
          else fill = '#EAE5D8';              // 暖象牙白低区
        }
        roundPath(c, cx, ry, colW, rowH, 2.2);
        c.fillStyle = fill;
        if (isPeak && !isLit) {
          c.save(); c.globalAlpha = 0.85; c.fill(); c.restore();
        } else {
          c.fill();
        }
      }
    }

    // 3. 右侧独立拉丝香槟银主推子轨（直观同步总音量）
    const sx = 98;
    roundPath(c, sx - 4, -76, 8, 152, 4);
    c.fillStyle = '#08090C'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.8; c.stroke();
    const fillH = 148 * masterVol;
    roundPath(c, sx - 3, 74 - fillH, 6, fillH, 3);
    c.fillStyle = '#D9B675'; c.fill();

    // 精车横向推子小帽
    const knobY = lerp(70, -70, masterVol);
    roundPath(c, sx - 12, knobY - 7, 24, 14, 3.5);
    c.fillStyle = linearGrad(c, sx - 12, knobY - 7, sx + 12, knobY + 7, [[0, '#F4F2EC'], [0.5, '#A8A6A0'], [1, '#4E4F53']]);
    c.fill();
    c.strokeStyle = '#18191C'; c.lineWidth = 1.2; c.stroke();

    c.restore();
  }

  function drawStageBgAndHeader(c, dx, dy) {
    const isDark = true;
    const bg = c.createRadialGradient(CX + dx * 0.35, CY - 20 + dy * 0.35, 60, CX, CY, 960);
    bg.addColorStop(0, '#121318');
    bg.addColorStop(1, '#06070A');
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    c.save();
    c.translate(dx * 0.28, dy * 0.28);
    c.strokeStyle = isDark ? 'rgba(255,255,255,0.032)' : 'rgba(24,25,28,0.036)';
    c.lineWidth = 1;
    c.beginPath(); c.moveTo(CX, 200); c.lineTo(CX, H - 90); c.stroke();
    c.beginPath(); c.moveTo(190, CY + 24); c.lineTo(W - 190, CY + 24); c.stroke();
    c.restore();

    c.save();
    c.globalAlpha = isDark ? 0.22 : 0.24;
    c.fillStyle = grainPattern;
    c.fillRect(0, 0, W, H);
    c.restore();

    uiText(c, '03', CX, 78, 17, isDark ? 'rgba(255,255,255,0.42)' : 'rgba(24,25,28,0.38)', 600, 'center', FONT_MONO);
    uiText(c, '频谱声柱墙', CX, 118, 34, isDark ? '#F5F7FB' : '#18191C', 600, 'center', FONT_CN);
  }

  function computeLiveState(live) {
    return clamp(live.vol);
  }

  const CONFIG = {"id": "28-volume-spectrum", "kind": "spectrum", "order": "03", "name": "频谱声柱墙音量", "shortTitle": "频谱声柱墙", "enName": "Studio Spectrum Wall", "dark": true, "axis": "vertical", "duration": 1.95};

  const VolumeEffect = {
    config: CONFIG,
    renderDemo(c, pos) {
      liveOverride = null;
      const lt = CONFIG.kind === 'fork' ? clamp(pos, 0, BAR + 0.30) : clamp(pos, 0, BAR);
      const p = clamp(lt / BAR);
      const dx = Math.sin(p * Math.PI) * 8;
      const sc = lerp(0.985, 1.035, p);
      drawStageBgAndHeader(c, dx, 0);
      c.save();
      c.translate(CX + dx, CY + 24);
      c.scale(sc * 2.12, sc * 2.12);
      drawVL03_SpectrumWall(c, lt, { mini: false });
      c.restore();
    },
    renderLive(c, live) {
      liveOverride = computeLiveState(live);
      drawStageBgAndHeader(c, 0, 0);
      c.save();
      c.translate(CX, CY + 24);
      c.scale(2.12, 2.12);
      drawVL03_SpectrumWall(c, live.clock, { mini: false });
      c.restore();
      liveOverride = null;
    },
  };

export default VolumeEffect;
