// 流光圆环 · 夏夏的AI灵感
// drawLoading(canvas, position, { labels: true, transparent: false })
// position 为动画位置（0 到 1），前三拍依次落在 0.25、0.5、0.75，最后一拍显示完成动作。
  const cfg = { "names": { "1": "流光圆环" }, "dark": [2], "colors": { "2": ["#28243c", "#0b0b17"] } };
  let DPR = 1;
  const W = 1440;
  const H = 1080;
  const CX = W / 2;
  const CY = H / 2;
  const BPM = 128;
  const BEAT = 60 / BPM;
  const BAR = BEAT * 4;
  const TAU = Math.PI * 2;
  const FONT_CN = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  const FONT_NUM = '"SF Pro Display", "Helvetica Neue", -apple-system, sans-serif';
  const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (a, m) => (a % m + m) % m;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const springHit = (dt, freq = 18, damp = 6.2) => dt > 0 ? Math.exp(-damp * dt) * Math.sin(freq * dt) : 0;
  const hash1 = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const rgb = (v, a = 1) => `rgba(${v[0]},${v[1]},${v[2]},${clamp(a)})`;
  function roundPath(c, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    c.beginPath();
    c.roundRect(x, y, w, h, rr);
  }
  function linearGrad(c, x0, y0, x1, y1, stops) {
    const g = c.createLinearGradient(x0, y0, x1, y1);
    for (const [p, col] of stops) g.addColorStop(p, col);
    return g;
  }
  function haze(c, x, y, rx, ry, col, a) {
    if (a <= 2e-3 || rx <= 0 || ry <= 0) return;
    c.save();
    c.translate(x, y);
    c.scale(rx, ry);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, rgb(col, a));
    g.addColorStop(0.28, rgb(col, a * 0.56));
    g.addColorStop(0.64, rgb(col, a * 0.16));
    g.addColorStop(1, rgb(col, 0));
    c.fillStyle = g;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }
  function uiText(c, str, x, y, size, color, weight = 500, align = "center", fam = FONT_CN) {
    c.save();
    c.font = `${weight} ${size}px ${fam}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillText(str, x, y);
    c.restore();
  }
  const grainPattern = (() => {
    const g = document.createElement("canvas");
    g.width = 160;
    g.height = 160;
    const gc = g.getContext("2d");
    const img = gc.createImageData(160, 160);
    let seed = 812419;
    for (let i = 0; i < img.data.length; i += 4) {
      seed = seed * 1664525 + 1013904223 >>> 0;
      const bv = seed >>> 24 & 255, d = bv > 128 ? 255 : 0;
      img.data[i] = d;
      img.data[i + 1] = d;
      img.data[i + 2] = d;
      img.data[i + 3] = Math.round((seed >>> 16 & 15) * 0.52);
    }
    gc.putImageData(img, 0, 0);
    return gc.createPattern(g, "repeat");
  })();
  const X = CX;
  const Y = 516;
  const P = Math.PI;
  const S = smoothstep;
  const E = easeOutCubic;
  const L = lerp;
  const Ht = springHit;
  const R = hash1;
  const cos = Math.cos;
  const sin = Math.sin;
  const { at, names } = cfg;
  const txt = uiText;
  const nn = (v) => String(v).padStart(2, "0");
  const pulse = (t, x, up = 0.1, down = 0.19) => S(x - up, x, t) * (1 - S(x, x + down, t));
  const zpos = (x, y, r, a) => [x + r * cos(a), y + r * sin(a)];
  function rect(c, x, y, w, h, r, f, s, l = 1) {
    if (w <= 5e-3 || h <= 5e-3) return;
    roundPath(c, x, y, w, h, Math.max(0, r));
    draw(c, f, s, l);
  }
  function dot(c, x, y, r, f, s, l = 1) {
    if (r <= 5e-3) return;
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    draw(c, f, s, l);
  }
  function oval(c, x, y, w, h, f, s, l = 1, a = 0) {
    if (w <= 5e-3 || h <= 5e-3) return;
    c.beginPath();
    c.ellipse(x, y, w, h, a, 0, TAU);
    draw(c, f, s, l);
  }
  function draw(c, f, s, l = 1) {
    if (f) {
      c.fillStyle = f;
      c.fill();
    }
    if (s && l > 0) {
      c.strokeStyle = s;
      c.lineWidth = l;
      c.stroke();
    }
  }
  function arc(c, x, y, r, a, b, col, l = 3, cap = "round") {
    if (r <= 0 || b <= a || l <= 1e-3) return;
    c.save();
    c.lineCap = cap;
    c.beginPath();
    c.arc(x, y, r, a, b);
    draw(c, null, col, l);
    c.restore();
  }
  function path(c, pts, closed = false) {
    c.beginPath();
    pts.forEach((p, j) => j ? c.lineTo(...p) : c.moveTo(...p));
    if (closed) c.closePath();
  }
  function line(c, pts, col, l = 3, cap = "round") {
    if (l < 1e-3) return;
    c.save();
    c.lineCap = cap;
    c.lineJoin = "round";
    path(c, pts);
    draw(c, null, col, l);
    c.restore();
  }
  function grad(c, x1, y1, x2, y2, ...cols) {
    return linearGrad(c, x1, y1, x2, y2, cols.map((a, i) => typeof a === "string" ? [i / (cols.length - 1), a] : a));
  }
  function con(c, x, y, a, ...cols) {
    const g = c.createConicGradient(a, x, y);
    cols.forEach((f, i) => g.addColorStop(i / (cols.length - 1), f));
    return g;
  }
  function paint(c, f) {
    c.fillStyle = f;
    c.fillRect(0, 0, W, H);
  }
  function spot(c, a, b, x = X, y = Y, r = 1030) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, a);
    g.addColorStop(1, b);
    paint(c, g);
  }
  function grain(c, f = 0.33) {
    c.save();
    c.globalAlpha *= f;
    paint(c, grainPattern);
    c.restore();
  }
  function glow(c, color, blur = 24, dy = 0, dx = 0) {
    const m = Math.min(DPR, Math.hypot(c.getTransform().a, c.getTransform().b));
    c.shadowColor = color;
    c.shadowOffsetY = dy * m;
    c.shadowOffsetX = dx * m;
    c.shadowBlur = blur * m;
  }
  function over(c, a, fn) {
    if (a < 1e-3) return;
    c.save();
    c.globalAlpha *= clamp(a);
    fn();
    c.restore();
  }
  function place(c, x, y, k, a, fn, sy = k) {
    if (Math.abs(k) < 1e-4 || Math.abs(sy) < 1e-4) return;
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(k, sy);
    fn();
    c.restore();
  }
  function star(c, x, y, r, f, a = 0) {
    if (r <= 0.05) return;
    place(c, x, y, r, a, () => {
      c.beginPath();
      c.moveTo(-1, 0);
      c.bezierCurveTo(-0.22, -0.1, -0.14, -0.17, 0, -1);
      c.bezierCurveTo(0.14, -0.17, 0.22, -0.1, 1, 0);
      c.bezierCurveTo(0.22, 0.1, 0.14, 0.17, 0, 1);
      c.bezierCurveTo(-0.14, 0.17, -0.22, 0.1, -1, 0);
      draw(c, f);
    });
  }
  function ring(c, x, y, r, u, f = "#ffffff", width = 6) {
    if (u <= 0 || u >= 1) return;
    over(c, (1 - u) ** 1.6, () => dot(c, x, y, r * E(u), null, f, width * (1 - 0.73 * u)));
  }
  function blast(c, x, y, r, u, colors, n = 19, a0 = 0, span = TAU) {
    if (u < 0 || u >= 1) return;
    for (let j = 0; j < n; j++) {
      const ang = a0 + span * (j + R(j + 235)) / n, d = r * (0.42 + 0.58 * R(j * 17 + 24)), k = clamp(u * (1 + 0.41 * R(j * 22 + 16)));
      const f = colors[j % colors.length];
      const xx = x + d * E(k) * cos(ang), yy = y + d * E(k) * sin(ang) + r * 0.24 * k * k;
      const size = (5 + 17 * R(j * 4.51)) * (1 - k);
      if (j % 3) line(c, [[xx, yy], [xx + size * 2.8 * cos(ang), yy + size * 2.8 * sin(ang)]], f, size * 0.44);
      else star(c, xx, yy, size * 1.57, f, j + k);
    }
  }
  const { sqrt, abs, pow, exp, floor, round, min, max, atan2 } = Math;
  const half = P / 2;
  function local(c, x, y, fn, a = 0, s = 1, sy = s) {
    place(c, x, y, s, a, fn, sy);
  }
  function shade(c, color, blur, dy, fn, dx = 0) {
    c.save();
    glow(c, color, blur, dy, dx);
    fn();
    c.restore();
  }
  const num = (c, s, x, y, r, col, w = 620, align = "center") => txt(c, String(s), x, y, r, col, w, align, FONT_NUM);
  const bump = (s, t, d = 0.64) => Ht(s - t, 17 / d, 5.2 / d);
  const on = (s, t, r = 0.25) => S(t - r, t, s);
  function checkMark(c, x, y, w, col, u = 1, d = 0.14) {
    if (u <= 0) return;
    u = clamp(u);
    place(c, x, y, w, 0, () => {
      let a = [-0.48, 6e-3], b = [-0.143, 0.33], e = [0.49, -0.34], v = min(1, u / 0.343), z = S(0.343, 1, u);
      const pts = [a, [L(a[0], b[0], v), L(a[1], b[1], v)]];
      if (u > 0.343) pts.push([L(b[0], e[0], z), L(b[1], e[1], z)]);
      line(c, pts, col, d);
    });
  }
  function field(c, i, s, mini = false) {
    const [a, b] = cfg.colors[i];
    spot(c, a, b, X + 160 * sin(s * 0.643 + i), Y - 115 + 74 * cos(s * 0.7 + i * 0.522), 1040);
    if (!mini) {
      environment(c, i, s);
      grain(c, 0.165);
    }
  }
  function title(c, i, s, a = 1, dx = 0) {
    if (a < 1e-3 || i < 1 || i > 10) return;
    const dark = cfg.dark.includes(i), col = dark ? "#fafafc" : "#161a22";
    over(c, a, () => {
      const name = names[i - 1], width = name.length * 58 + 135;
      const x = X - width * 0.5 + dx, y = 945 + 12 * (1 - a);
      num(c, nn(i), x + 36, y + 2, 61, col, 680);
      rect(c, x + 101, y - 23, 3, 46, 2, dark ? "#ffffff55" : "#161a224d");
      txt(c, name, x + 135, y, 58, col, 625, "left");
      if (typeof indicator === "function") indicator(c, i, s, dark, col);
      else positions(c, i, s, col);
    });
  }
  function positions(c, i, s, col) {
    let x = X - 143;
    for (let j = 1; j <= 10; j++) {
      const w = j === i ? 50 : 12;
      rect(c, x, 90, w, 12, 6, j === i ? col : col + (j < i ? "66" : "29"));
      x += w + 14;
    }
  }
  function drawArt(c, i, s, mini = false) {
    c.save();
    c.translate(X, Y);
    hero(c, i, s, mini);
    c.restore();
  }
  function indicator(c, i, s, dark, col) {
    const intro = S(-0.173, 0.254, s);
    if (i === 1 && intro < 1e-3) return;
    if (i === 1) c.globalAlpha *= intro;
    const done = S(3, 3.113, s), leave = S(2.86, 3, s), y = 120;
    over(c, 1 - leave, () => {
      txt(c, "加载中", X - 44, y - 21 * leave, 51, col, 560);
      for (let j = 0; j < 3; j++) {
        let h = on(s, j + 1, 0.45), u = pulse(s, j + 0.88, 0.407, 0.27);
        dot(c, X + 58 + j * 29, y + 7 - 14 * u - 21 * leave, 8 + 1.8 * u, col + (h > 0.52 ? "ff" : "45"));
      }
    });
    over(c, done * (i === 10 ? 1 - S(3.27, 3.49, s) : 1), () => {
      const k = 1 + 0.097 * bump(s, 3.03);
      place(c, X, y + 24 * (1 - done), k, 0, () => {
        dot(c, -86, 0, 23, dark ? "#66f6b2" : "#12815e");
        checkMark(c, -86, 0, 22, dark ? "#0f2230" : "#fff");
        txt(c, "已完成", 34, 0, 51, col, 620);
      });
    });
  }
  function environment(c, i, s) {
    if (i === 1) {
      haze(c, 720, 677, 700, 250, [127, 163, 232], 0.16);
    }
    if (i === 2 || i === 6 || i === 10) {
      const t = i === 10 ? S(2.79, 3.74, s) : 0;
      for (let j = 0; j < 74; j++) {
        const x = R(j * 17.672 + 41) * W, y = mod(R(j * 18.167 + 476) * H + 6 * s + 254 * t, H);
        const r = R(j * 31.33 + 1) * 2.43 + 0.67, a = 0.59 + 0.32 * cos(2.6 * s + 13 * j);
        if (i === 10 && j % 6 === 1) star(c, x, y, r * 3 * a, "#e6f7ffb9", 0.59 * s + j);
        else oval(c, x, y, r * 0.62, r * (0.45 + 2.86 * t), i === 2 ? "#d9be9838" : "#97beff75");
      }
      if (i === 6) haze(c, 750, 577, 668, 668, [29, 109, 255], 0.25);
      if (i === 10) haze(c, 732, 860, 642, 554, [103, 91, 244], 0.28);
    }
    if (i === 3) haze(c, X, 651, 727, 224, [255, 190, 117], 0.28);
    if (i === 4) {
      haze(c, 532, 318, 750, 737, [255, 176, 103], 0.125);
    }
    if (i === 5) {
      for (let j = -9; j < 17; j++) line(c, [[j * 138 + s * 9, 0], [j * 138 - 530 + s * 9, H]], "#ffefc422", 2.3);
    }
    if (i === 7) for (let y = 0; y < 23; y++) for (let x = 0; x < 30; x++) dot(c, x * 51 + mod(y, 2) * 23 + s * 3, y * 51, 3.45, "#b583202e");
    if (i === 8) {
      for (let j = 0; j < 29; j++) {
        line(c, [[j * 56, 0], [j * 56, H]], "#90ecce0c", 1.2);
        line(c, [[0, j * 56], [W, j * 56]], "#90ecce0c", 1.2);
      }
    }
    if (i === 9) {
      haze(c, 1040, 293, 656, 581, [255, 246, 193], 0.61);
      haze(c, 281, 812, 680, 617, [188, 189, 246], 0.39);
      for (let j = 0; j < 16; j++) star(c, W * R(270 + j), H * R(j * 32 + 1) + s * 11, 8 + sin(j + 2 * s) * 6, "#fffdfcc6", j * 0.9 + 0.3 * s);
    }
  }
  function lightLoader(c, s, m) {
    const u = 0.018 + 0.982 * (0.18 * on(s, 1, 0.9) + 0.49 * on(s, 2, 0.84) + 0.33 * on(s, 3, 0.79));
    const a = -half, u1 = a + TAU * u, v = S(2.998, 3.267, s), r = 241, j = 1 + 0.033 * bump(s, 3);
    local(c, 0, 0, () => {
      haze(c, 0, 0, 416, 416, [245, 124, 70], 0.09 + 0.11 * v);
      dot(c, 0, 0, 292, grad(c, 0, -280, 0, 280, "#343044", "#1a1926", "#100f17"), "#ffffff24", 3);
      dot(c, 0, 0, r, null, "#0c0d19", 49);
      arc(c, 0, 0, r, a, a + TAU, "#272c3a", 39);
      const g = con(c, 0, 0, a, "#ff633e", "#ffc058", "#fff6b4", "#ffc44a", "#ff6043");
      shade(c, "#ff962eab", m ? 8 : 25, 0, () => arc(c, 0, 0, r, a, u1, g, 36));
      arc(c, 0, 0, r + 11, a, u1, "#fff7ca74", 3);
      for (let k = 0; k < 60; k++) {
        const b = a + TAU * k / 60;
        line(c, [zpos(0, 0, 274, b), zpos(0, 0, k % 5 ? 280 : 288, b)], k / 60 < u ? "#ffd699" : "#575468", k % 5 ? 2.1 : 3.1);
      }
      const [x, y] = zpos(0, 0, r, u1);
      haze(c, x, y, 77, 77, [255, 175, 77], 0.68);
      dot(c, x, y, 14, "#fffafa");
      star(c, x, y, 21 + 6 * sin(s * 7), "#fffdf1", s * 0.62);
      over(c, 1 - S(2.991, 3.077, s), () => num(c, round(u * 100) + "%", 0, 7, 124, "#fffcf8", 670));
      over(c, S(3.075, 3.15, s), () => checkMark(c, 0, 0, 180, "#fff5ce", S(3.072, 3.284, s)));
      if (s > 3) {
        ring(c, 0, 0, 420, (s - 3) / 0.56, "#ffc457", 7);
        if (!m) blast(c, 0, 0, 525, (s - 3) / 0.78, ["#ffaf49", "#fff4c9"], 24);
      }
    }, 0, j);
  }
  function hero(c, i, s, m) {
    lightLoader(c, max(0, s), m);
  }
  function drawLoading(canvas, position, options = {}) {
    const c = canvas.getContext("2d"), i = 2;
    const s = 4 * clamp(Number.isFinite(position) ? position : 0);
    DPR = Math.min(canvas.width / W, canvas.height / H);
    if (DPR <= 0) return;
    c.save();
    try {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, canvas.width, canvas.height);
      c.setTransform(DPR, 0, 0, DPR, (canvas.width - W * DPR) / 2, (canvas.height - H * DPR) / 2);
      if (!options.transparent) field(c, i, s);
      drawArt(c, i, s);
      if (options.labels !== false) title(c, i, s);
    } finally {
      c.restore();
    }
  }
  export default drawLoading;
