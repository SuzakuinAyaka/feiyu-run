const fraction = (value) => { const n = Math.sin(value * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
// 阳光海岸自然色盘：去掉偏跳脱的紫色，统一为珊瑚、奶油贝、海雾蓝绿、柔粉与暖砂色。
const beachPalette = [
  ['#df8c72', '#b36652', '#f3b7a1'],
  ['#dfa868', '#b07d44', '#f4cfa0'],
  ['#f2e2c6', '#b89f7c', '#fff6e4'],
  ['#7eb0a8', '#56857f', '#add2cb'],
  ['#7ca8c0', '#567f98', '#aacbe0'],
  ['#de9da8', '#b0717d', '#f2c4cc'],
  ['#c99774', '#96694c', '#e4bea2'],
];
const pebblePalette = [
  ['#9ba9a8', '#6f7e7f', '#c7d3d1'],
  ['#cbb698', '#988367', '#e7d8c0'],
  ['#b89b88', '#886e5e', '#d9c2b2'],
  ['#8ca3ab', '#627982', '#b8cad0'],
];
const FOREGROUND_SPEED = 0.22;
const sandPatternCache = new WeakMap();
const gradientCache = new WeakMap();
const palmSpriteCache = new Map();
let sandGrainCanvas = null;
let cachedBeachKey = '';
let cachedBeachItems = null;
let cachedBeachStrip = null;

function getRenderScale(c) {
  if (typeof document === 'undefined' || typeof c?.getTransform !== 'function') return 0;
  const m = c.getTransform();
  return Math.max(0.5, Math.min(4, Math.hypot(m.a, m.b)));
}

function getLinearGradient(c, key, y0, y1, stops) {
  let map = gradientCache.get(c);
  if (!map) { map = new Map(); gradientCache.set(c, map); }
  const fullKey = `${key}|${y0.toFixed(1)}|${y1.toFixed(1)}`;
  let grad = map.get(fullKey);
  if (!grad) {
    if (map.size > 48) map.clear();
    grad = c.createLinearGradient(0, y0, 0, y1);
    for (const [offset, color] of stops) grad.addColorStop(offset, color);
    map.set(fullKey, grad);
  }
  return grad;
}

function getSandGrainPattern(c) {
  if (typeof document === 'undefined' || typeof c?.createPattern !== 'function') return null;
  if (sandPatternCache.has(c)) return sandPatternCache.get(c);
  if (!sandGrainCanvas) {
    const tile = document.createElement('canvas');
    tile.width = 160;
    tile.height = 160;
    const g = tile.getContext('2d');
    if (g) {
      // 纯确定性离屏细沙粒瓦片（不消耗 Math.random），提供轻盈绘本水彩纸砂感。
      for (let i = 0; i < 240; i++) {
        const x = fraction(i * 19 + 3) * 160;
        const y = fraction(i * 31 + 7) * 160;
        const r = 0.55 + fraction(i * 43 + 11) * 0.85;
        const alpha = 0.055 + fraction(i * 59 + 13) * 0.065;
        g.fillStyle = `rgba(164, 126, 76, ${alpha.toFixed(3)})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 165; i++) {
        const x = fraction(i * 23 + 101) * 160;
        const y = fraction(i * 37 + 109) * 160;
        const r = 0.5 + fraction(i * 53 + 113) * 0.75;
        const alpha = 0.11 + fraction(i * 61 + 127) * 0.11;
        g.fillStyle = `rgba(255, 250, 232, ${alpha.toFixed(3)})`;
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
      for (let i = 0; i < 22; i++) {
        const x = fraction(i * 29 + 211) * 140;
        const y = fraction(i * 47 + 223) * 160;
        const len = 8 + fraction(i * 71 + 229) * 14;
        g.fillStyle = 'rgba(176, 138, 88, 0.055)';
        g.beginPath(); g.ellipse(x + len * 0.5, y, len * 0.5, 0.65, 0, 0, Math.PI * 2); g.fill();
      }
    }
    sandGrainCanvas = tile;
  }
  const pattern = c.createPattern(sandGrainCanvas, 'repeat');
  sandPatternCache.set(c, pattern);
  return pattern;
}

export function tideState(time = 0, reduced = false) {
  // 约 6.6 秒一周期的慢呼吸拍岸潮汐；减少动态效果时定格在舒展中间态。
  const phase = reduced ? 0.35 : (Math.sin(time * (Math.PI * 2 / 6.6)) * 0.5 + 0.5);
  return {
    phase,
    advance: phase * 7.2,
    glintOpacity: 0.14 + (1 - phase) * 0.22,
  };
}

export function sceneryLayout(width, height, ground, distance = 0, reduced = false, seed = 0) {
  const sand = height - ground;
  const beachKey = `${width}|${height}|${ground}|${seed}`;
  let beachItems;
  if (beachKey === cachedBeachKey && cachedBeachItems) {
    beachItems = cachedBeachItems;
  } else {
    const kinds = ['starfish', 'shell', 'conch', 'pebble'];
    const count = sand > 80 ? Math.min(20, Math.max(8, Math.ceil(width / 82))) : 0;
    beachItems = Array.from({ length: count }, (_, i) => {
      const random = (salt) => fraction(seed + i * 17 + salt);
      // 四个为一组内做确定性打乱，既随种子变化，又能确保海岸四件套均衡错落不扎堆。
      const block = Math.floor(i / 4);
      const shift = Math.floor(fraction(seed + block * 29 + 5) * 4);
      const kind = kinds[(i + shift) % 4];
      const pebble = kind === 'pebble';
      const conch = kind === 'conch';
      const radius = pebble ? 5.2 + random(3) * 3.0 : conch ? 7.2 + random(3) * 3.4 : 7.4 + random(3) * 4.2;
      const palette = pebble ? pebblePalette : beachPalette;
      const [color, stroke, highlight] = palette[Math.floor(random(41) * palette.length)];
      // 按列均匀散布再微扰，避免前景扎堆成团或把底部按钮区挤满。
      const slotX = ((i + 0.22 + random(7) * 0.56) / count) * width;
      const usableY = Math.max(0, sand - 72 - radius * 2);
      const yRatio = 0.08 + random(11) * 0.84;
      const y = ground + 48 + radius + yRatio * usableY;
      const bottomSoften = yRatio > 0.72 ? 0.82 : 1;
      return {
        kind,
        x: slotX,
        y,
        radius,
        tilt: random(31) * Math.PI * 2,
        opacity: Number(((0.48 + random(23) * 0.12) * bottomSoften).toFixed(3)),
        color,
        stroke,
        highlight,
      };
    });
    cachedBeachKey = beachKey;
    cachedBeachItems = beachItems;
  }
  // 固定世界位置，相隔 1250 单位；只用行进距离投影，不在视口内循环瞬移。
  const offset = reduced ? 0 : distance * 0.18;
  const palms = [];
  const first = Math.ceil((offset - 180 - 580) / 1250);
  const last = Math.floor((offset + width + 180 - 580) / 1250);
  for (let id = first; id <= last; id++) {
    const worldX = 580 + id * 1250;
    palms.push({ id, worldX, x: worldX - offset, y: ground - 9, h: Math.min(110, ground * 0.22) * (0.9 + fraction(id + 43) * 0.15) });
  }
  const seaTop = Math.max(ground * 0.28, Math.min(ground - 195, ground * 0.62));
  return {
    seaTop,
    quietTop: ground - 120,
    sandTop: ground + 48,
    height,
    foregroundSpeed: FOREGROUND_SPEED,
    beachItems,
    palms,
  };
}

export function seaVisitor(time, width, ground, reduced = false) {
  if (reduced || time < 10) return null;
  // 首次亮相提前至约 10 秒，每 68 秒保留 1 次海豚与 2 次虎鲸，保持远海慢速不干扰前景。
  const cycleTime = (time - 10) % 68;
  const start = cycleTime >= 56 ? 56 : cycleTime >= 34 ? 34 : 0;
  const elapsed = cycleTime - start;
  const kind = start === 0 ? 'dolphin' : 'orca';
  const duration = kind === 'orca' ? 7 : 6;
  if (elapsed >= duration) return null;
  const phase = elapsed / duration;
  const arc = Math.sin(phase * Math.PI);
  return {
    kind, phase, bend: arc,
    x: Math.max(290, width * 0.54) + Math.min(120, width * 0.1) * phase,
    y: ground - 160 - arc * 22,
    angle: (phase - 0.5) * 0.62,
    opacity: Math.min(1, phase * 7, (1 - phase) * 7) * (kind === 'orca' ? 0.54 : 0.48),
  };
}

export function seaSplashes(time, width, ground, reduced = false) {
  if (reduced || time < 10) return [];
  const cycleTime = (time - 10) % 68;
  const drift = Math.min(120, width * 0.1);
  const splashes = [];
  for (const start of [0, 34, 56]) {
    const dolphin = start === 0, scale = dolphin ? 0.62 : 1;
    for (const kind of ['launch', 'landing']) {
      const landing = kind === 'landing';
      const elapsed = cycleTime - start - (landing ? dolphin ? 5.55 : 6.55 : 0);
      const duration = landing ? 1.5 : 1.3;
      if (elapsed < 0 || elapsed >= duration) continue;
      const phase = elapsed / duration;
      // 水花锚定出入水点，不跟着空中的动物移动；余波独立于动物的显示时长。
      const x = Math.max(290, width * 0.54) + (landing ? drift : 0), y = ground - 156;
      const drops = Array.from({ length: (landing ? 8 : 6) - (dolphin ? 2 : 0) }, (_, i) => {
        const dir = i % 2 ? 1 : -1;
        return {
          x: x + dir * (4 + (13 + Math.floor(i / 2) * 4.5) * phase) * scale,
          y: y - Math.sin(phase * Math.PI) * (10 + i % 3 * 4.5) * scale + phase * 2.2,
          radius: (1.05 + i % 2 * 0.42) * (dolphin ? 0.8 : 1),
          tilt: dir * (0.25 + (i % 3) * 0.14),
        };
      });
      const lift = Math.sin(phase * Math.PI);
      const wave = {
        width: (15 + phase * (landing ? 36 : 28)) * scale,
        height: Math.pow(lift, 0.7) * (landing ? 25 : 19) * scale,
        opacity: lift * (dolphin ? 0.42 : 0.5),
      };
      splashes.push({
        kind, animal: dolphin ? 'dolphin' : 'orca', x, y,
        radius: (8.5 + phase * (landing ? 26 : 19)) * scale,
        opacity: lift * 0.4, drops, wave,
      });
    }
  }
  return splashes;
}

function drawSeaSplashes(c, splashes) {
  c.save(); c.lineCap = 'round';
  for (const splash of splashes) {
    const w = splash.wave.width * 1.15, h = splash.wave.height, opacity = splash.wave.opacity;
    // 双侧卷起的两层半透明浪体和细腻白沫浪尖，随冲击向外展开并回落。
    for (const direction of [-1, 1]) {
      c.save(); c.translate(splash.x, splash.y); c.scale(direction, 1);
      c.globalAlpha = opacity; c.fillStyle = '#68a6bd';
      c.beginPath(); c.moveTo(0, 1);
      c.bezierCurveTo(w * 0.2, -h * 0.22, w * 0.34, -h * 1.02, w * 0.72, -h);
      c.quadraticCurveTo(w * 1.08, -h * 0.94, w * 0.94, -h * 0.54);
      c.quadraticCurveTo(w * 0.72, -h * 0.8, w * 0.62, -h * 0.46);
      c.quadraticCurveTo(w * 0.72, -h * 0.08, w, 1); c.closePath(); c.fill();
      c.globalAlpha = opacity * 0.72; c.fillStyle = '#a3d5e1';
      c.beginPath(); c.moveTo(w * 0.06, 1);
      c.bezierCurveTo(w * 0.22, -h * 0.16, w * 0.36, -h * 0.68, w * 0.62, -h * 0.64);
      c.quadraticCurveTo(w * 0.84, -h * 0.56, w * 0.76, -h * 0.24);
      c.quadraticCurveTo(w * 0.64, -h * 0.08, w * 0.82, 1); c.closePath(); c.fill();
      c.globalAlpha = Math.min(0.85, opacity * 1.35);
      c.strokeStyle = '#f6ffff'; c.lineWidth = 2.1;
      c.beginPath(); c.moveTo(w * 0.32, -h * 0.7);
      c.quadraticCurveTo(w * 0.49, -h * 1.02, w * 0.73, -h);
      c.quadraticCurveTo(w * 1.06, -h * 0.93, w * 0.93, -h * 0.54); c.stroke();
      c.fillStyle = '#f6ffff';
      c.beginPath(); c.arc(w * 0.96, -h * 0.68, 1.35, 0, Math.PI * 2);
      c.arc(w * 0.82, -h * 0.88, 1.05, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    c.lineWidth = 1.25;
    c.globalAlpha = splash.opacity; c.strokeStyle = '#689aad';
    c.beginPath(); c.ellipse(splash.x, splash.y, splash.radius, 2.7, 0, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = '#f5ffff'; c.lineWidth = 1.1;
    c.beginPath(); c.ellipse(splash.x, splash.y + 0.8, splash.radius * 0.68, 1.6, 0, 0, Math.PI); c.stroke();
    c.fillStyle = '#f7ffff'; c.strokeStyle = '#6fa2b3'; c.lineWidth = 0.85;
    for (const drop of splash.drops) {
      c.beginPath(); c.ellipse(drop.x, drop.y, drop.radius, drop.radius * 1.55, drop.tilt ?? -0.3, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
  c.restore();
}

// 叶片的位置取自主脉的二次曲线；羽片中段最长，两端收尖。
function palmFrond(c, reach, tip, arch, color) {
  const mid = reach * 0.51;
  c.fillStyle = color;
  c.beginPath(); c.moveTo(0, 0);
  c.quadraticCurveTo(mid, arch - 0.08, reach, tip);
  for (let i = 11; i > 0; i--) {
    const t = i / 12, blend = 2 * (1 - t) * t;
    const x = blend * mid + t * t * reach, y = blend * arch + t * t * tip;
    const spread = Math.sin(t * Math.PI) * Math.min(0.19, Math.abs(reach) * 0.3);
    c.lineTo(x + reach * 0.12, y + spread);
    c.quadraticCurveTo(x + reach * 0.05, y + spread * 0.68, x, y + spread * 0.26);
  }
  c.closePath(); c.fill();
  c.strokeStyle = '#899e8c'; c.lineWidth = 0.007;
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(mid, arch, reach, tip); c.stroke();
}

function getPalmSprite(leanDir, h, scale) {
  const hKey = Math.round(h * 2) / 2;
  const sKey = Math.round(scale * 4) / 4;
  const key = `${leanDir}|${hKey}|${sKey}`;
  if (palmSpriteCache.has(key)) return palmSpriteCache.get(key);
  if (palmSpriteCache.size > 16) palmSpriteCache.clear();
  // 树冠和右侧树影的局部包围盒（单位：h）。
  const left = 1.05 * hKey, right = 1.05 * hKey, top = 1.48 * hKey, bottom = 0.12 * hKey;
  const logicalW = left + right, logicalH = top + bottom;
  const off = document.createElement('canvas');
  off.width = Math.ceil(logicalW * sKey);
  off.height = Math.ceil(logicalH * sKey);
  const g = off.getContext('2d');
  if (!g) return null;
  g.setTransform(sKey, 0, 0, sKey, 0, 0);
  drawPalmVector(g, { id: leanDir < 0 ? 1 : 0, x: left, y: top, h: hKey });
  const sprite = { canvas: off, left, top, width: logicalW, height: logicalH };
  palmSpriteCache.set(key, sprite);
  return sprite;
}

function palm(c, tree) {
  const scale = getRenderScale(c);
  if (scale) {
    const sprite = getPalmSprite(tree.id % 2 ? -1 : 1, tree.h, scale);
    if (sprite) {
      c.drawImage(sprite.canvas, tree.x - sprite.left, tree.y - sprite.top, sprite.width, sprite.height);
      return;
    }
  }
  drawPalmVector(c, tree);
}

function drawPalmVector(c, tree) {
  const leanDir = tree.id % 2 ? -1 : 1;
  // 先在未翻转坐标系绘制统一左上光源的右下顺光树影，落在后排干沙，不侵入跑道判断带。
  c.save();
  c.translate(tree.x, tree.y);
  c.scale(tree.h, tree.h);
  c.fillStyle = 'rgba(148, 114, 72, 0.14)';
  c.beginPath();
  c.moveTo(-0.06, 0.012);
  c.quadraticCurveTo(0.28, 0.008, 0.72, 0.028);
  c.quadraticCurveTo(0.92, 0.044, 0.74, 0.056);
  c.quadraticCurveTo(0.32, 0.052, -0.08, 0.026);
  c.closePath();
  c.fill();
  // 树冠在沙面上投出的淡淡散落叶影斑。
  c.fillStyle = 'rgba(138, 106, 68, 0.11)';
  c.beginPath();
  c.ellipse(0.68, 0.036, 0.25, 0.022, 0.03, 0, Math.PI * 2);
  c.ellipse(0.84, 0.044, 0.13, 0.014, -0.05, 0, Math.PI * 2);
  c.fill();
  c.restore();

  c.save(); c.translate(tree.x, tree.y); c.scale(leanDir * tree.h, tree.h);
  c.lineCap = 'round';
  // 贴合新蜜金干沙的低矮沙坡托住根脚，受光柔和、过渡自然。
  c.fillStyle = '#dfc396';
  c.beginPath(); c.moveTo(-0.34, 0.028); c.quadraticCurveTo(-0.09, -0.046, 0.05, -0.022);
  c.quadraticCurveTo(0.16, -0.012, 0.39, 0.034); c.quadraticCurveTo(0.08, 0.052, -0.34, 0.028); c.fill();
  c.fillStyle = '#ac987b';
  c.beginPath(); c.moveTo(-0.15, 0.014); c.quadraticCurveTo(-0.048, -0.012, -0.04, -0.11);
  c.quadraticCurveTo(-0.006, -0.59, 0.19, -1); c.lineTo(0.25, -1);
  c.quadraticCurveTo(0.081, -0.55, 0.045, -0.09); c.quadraticCurveTo(0.044, -0.003, 0.15, 0.025);
  c.quadraticCurveTo(0.07, 0.018, 0.025, 0.003); c.lineTo(-0.016, 0.025);
  c.lineTo(-0.035, 0.004); c.closePath(); c.fill();
  c.fillStyle = '#c4ae8e';
  c.beginPath(); c.moveTo(-0.09, 0.002); c.quadraticCurveTo(-0.052, -0.017, -0.033, -0.11);
  c.quadraticCurveTo(-0.002, -0.55, 0.196, -0.98); c.quadraticCurveTo(0.031, -0.53, -0.012, -0.042); c.fill();
  c.fillStyle = '#f2deb8';
  c.beginPath(); c.moveTo(-0.25, 0.038); c.quadraticCurveTo(-0.105, -0.005, -0.059, 0.014);
  c.quadraticCurveTo(0.015, 0.041, 0.091, 0.02); c.lineTo(0.24, 0.041); c.fill();
  c.strokeStyle = '#a59074'; c.lineWidth = 0.009;
  for (let i = 1; i < 11; i++) {
    const t = i / 12, x = 0.032 * t + 0.19 * t * t, half = 0.035 - 0.013 * t;
    c.beginPath(); c.moveTo(x - half, -t);
    c.quadraticCurveTo(x, -t + 0.02, x + half, -t + 0.006); c.stroke();
  }
  c.translate(0.22, -1);
  palmFrond(c, -0.34, -0.25, -0.36, '#82998a');
  palmFrond(c, 0.27, -0.29, -0.37, '#899e8c');
  palmFrond(c, -0.66, 0.09, -0.35, '#789285');
  palmFrond(c, 0.69, 0.16, -0.32, '#809688');
  palmFrond(c, -0.49, 0.32, -0.17, '#718b80');
  palmFrond(c, 0.45, 0.32, -0.11, '#778e80');
  for (const [x, y, color] of [[-0.044, 0.035, '#ad9c77'], [0.013, 0.064, '#938c6c'], [0.052, 0.024, '#b8aa81']]) {
    c.fillStyle = color; c.beginPath(); c.ellipse(x, y, 0.031, 0.041, 0.25, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

export function drawPalms(c, layout) {
  for (const tree of layout.palms) palm(c, tree);
}

function visitor(c, animal) {
  const orca = animal.kind === 'orca';
  const bend = animal.bend ?? Math.sin((animal.phase ?? 0.5) * Math.PI);
  const arch = bend * (orca ? 3.2 : 3.8);
  const dropFade = Math.sin((animal.phase ?? 0.5) * Math.PI);
  c.save();
  c.translate(animal.x, animal.y);
  c.rotate(animal.angle);
  c.globalAlpha = animal.opacity;
  c.scale(orca ? 1.28 : 1.12, orca ? 1.28 : 1.12);
  c.lineJoin = 'round';
  c.lineCap = 'round';

  if (orca) {
    // 远侧胸鳍：露出小半轮廓增强前后层次。
    c.fillStyle = '#1e3e4e';
    c.beginPath();
    c.moveTo(10, 5.2);
    c.quadraticCurveTo(13.5, 11.5, 8.2, 12.2);
    c.quadraticCurveTo(5.8, 11.2, 6.2, 6);
    c.closePath();
    c.fill();

    // 虎鲸主躯体：圆润额隆、拱起背部与优雅收细的尾柄。
    c.fillStyle = '#244a5d';
    c.beginPath();
    c.moveTo(-23, 2.8 + arch * 0.55);
    c.bezierCurveTo(-14, -7.2 - arch * 0.6, -2, -11.8 - arch, 12, -9.8 - arch * 0.45);
    c.bezierCurveTo(21.5, -8.3 - arch * 0.15, 27.5, -4.4 + arch * 0.2, 27.5, -0.4 + arch * 0.45);
    c.bezierCurveTo(27.2, 2.5 + arch * 0.5, 22, 5.2 + arch * 0.25, 14, 7.2);
    c.bezierCurveTo(3, 9.6 - arch * 0.2, -10.5, 7.6 + arch * 0.15, -23, 4.6 + arch * 0.55);
    c.closePath();
    c.fill();

    // 月牙双叶尾鳍（带中央尾叶缺刻）。
    c.fillStyle = '#204253';
    c.beginPath();
    c.moveTo(-21, 2.6 + arch * 0.5);
    c.bezierCurveTo(-27, -1.8 + arch * 0.6, -32.5, -6.8 + arch * 0.9, -35.5, -7.8 + arch);
    c.quadraticCurveTo(-32.2, -0.6 + arch * 0.85, -28.6, 3.2 + arch * 0.75);
    c.quadraticCurveTo(-31.8, 7.2 + arch * 0.85, -33.6, 12.2 + arch);
    c.bezierCurveTo(-29.2, 10.6 + arch * 0.85, -25.4, 7.2 + arch * 0.65, -21, 4.8 + arch * 0.55);
    c.closePath();
    c.fill();

    // 高耸微后弯的背鳍与背后柔和鞍斑。
    c.fillStyle = '#1f4152';
    c.beginPath();
    c.moveTo(-7.2, -9.4 - arch * 0.85);
    c.bezierCurveTo(-5.8, -16.8 - arch, -3.5, -23.8 - arch, -0.4, -24.2 - arch);
    c.bezierCurveTo(-1.2, -18.2 - arch * 0.95, 0.2, -13.2 - arch * 0.85, 2.4, -9.8 - arch * 0.8);
    c.closePath();
    c.fill();

    c.fillStyle = '#89b4c4';
    c.beginPath();
    c.moveTo(-13.8, -5.8 - arch * 0.62);
    c.quadraticCurveTo(-9.6, -9.2 - arch * 0.78, -4.4, -8.4 - arch * 0.72);
    c.quadraticCurveTo(-8.0, -4.8 - arch * 0.48, -13.8, -5.8 - arch * 0.62);
    c.fill();

    // 背脊日光反光带，增强圆润体态。
    c.fillStyle = '#4c8096';
    c.beginPath();
    c.moveTo(-14, -5.6 - arch * 0.6);
    c.bezierCurveTo(-4, -10.8 - arch * 0.92, 9.5, -9.4 - arch * 0.45, 21.5, -5.4 + arch * 0.1);
    c.bezierCurveTo(10.5, -7.4 - arch * 0.35, -3, -8.2 - arch * 0.78, -14, -5.6 - arch * 0.6);
    c.fill();

    // 标志性白色下颌、腹部与后上挑侧腹斑。
    c.fillStyle = '#eef8fb';
    c.beginPath();
    c.moveTo(25.2, 1.8 + arch * 0.42);
    c.bezierCurveTo(20.5, 4.9 + arch * 0.2, 11, 7.6, 1.5, 8.1 - arch * 0.12);
    c.bezierCurveTo(-5.2, 8.3, -11.2, 6.7 + arch * 0.15, -15.6, 5.2 + arch * 0.35);
    c.bezierCurveTo(-11.8, 3.6 + arch * 0.18, -7.8, 1.2 - arch * 0.05, -4.8, 2.2);
    c.bezierCurveTo(-6.4, 3.9, -4.4, 5.3, 1.2, 5.2);
    c.bezierCurveTo(9.2, 5.0, 17.5, 3.2 + arch * 0.2, 23.2, 0.8 + arch * 0.38);
    c.closePath();
    c.fill();

    // 标志性白色斜向眼斑与淡淡微笑嘴线。
    c.fillStyle = '#f4fbfe';
    c.beginPath();
    c.ellipse(17.6, -4.1 - arch * 0.1, 4.3, 1.9, -0.22, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#183442';
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(27.1, 0.3 + arch * 0.45);
    c.quadraticCurveTo(23.2, 1.2 + arch * 0.35, 19.6, 0.1 + arch * 0.2);
    c.stroke();

    // 近侧标志性大圆桨状胸鳍。
    c.fillStyle = '#1f4152';
    c.beginPath();
    c.moveTo(7.8, 4.2);
    c.bezierCurveTo(6.8, 10.6, 2.8, 16.4, -2.2, 15.6);
    c.bezierCurveTo(-5.4, 14.9, -4.6, 10.2, 0.6, 5.2);
    c.closePath();
    c.fill();
    c.strokeStyle = '#48798e';
    c.lineWidth = 0.8;
    c.beginPath();
    c.moveTo(5.6, 5.6);
    c.quadraticCurveTo(3.4, 11.4, -0.6, 13.6);
    c.stroke();
  } else {
    // 远侧小胸鳍。
    c.fillStyle = '#3b6d83';
    c.beginPath();
    c.moveTo(9.2, 4.2);
    c.quadraticCurveTo(10.8, 9.2, 6.2, 10.6);
    c.quadraticCurveTo(5.2, 7.6, 6.2, 4.6);
    c.closePath();
    c.fill();

    // 海豚修长流线躯干与细长吻部。
    c.fillStyle = '#457b92';
    c.beginPath();
    c.moveTo(-23, 3.2 + arch * 0.6);
    c.bezierCurveTo(-13, -6.5 - arch * 0.65, -1, -10.8 - arch, 12.5, -8.4 - arch * 0.4);
    c.bezierCurveTo(19, -7.2 - arch * 0.1, 22.8, -4.6 + arch * 0.15, 25.4, -2.4 + arch * 0.3);
    c.quadraticCurveTo(31, -1.8 + arch * 0.45, 33.4, 0.2 + arch * 0.55);
    c.quadraticCurveTo(30.4, 2.4 + arch * 0.5, 24.4, 2.6 + arch * 0.35);
    c.bezierCurveTo(16.5, 6.8 + arch * 0.05, 4.5, 8.2 - arch * 0.18, -9.5, 6.4 + arch * 0.18);
    c.quadraticCurveTo(-17, 5.5 + arch * 0.4, -23, 4.8 + arch * 0.6);
    c.closePath();
    c.fill();

    // 纤细月牙尾鳍。
    c.fillStyle = '#3d7188';
    c.beginPath();
    c.moveTo(-21.2, 3.1 + arch * 0.55);
    c.bezierCurveTo(-26.5, -0.8 + arch * 0.65, -31.2, -5.2 + arch * 0.9, -33.6, -6.2 + arch);
    c.quadraticCurveTo(-30.5, 0.2 + arch * 0.85, -27.4, 3.8 + arch * 0.78);
    c.quadraticCurveTo(-30.2, 7.4 + arch * 0.88, -31.8, 11.4 + arch);
    c.bezierCurveTo(-27.8, 9.8 + arch * 0.85, -24.4, 6.6 + arch * 0.68, -21.2, 4.8 + arch * 0.6);
    c.closePath();
    c.fill();

    // 后掠镰刀形背鳍。
    c.fillStyle = '#3c6f86';
    c.beginPath();
    c.moveTo(-6.2, -8.4 - arch * 0.88);
    c.bezierCurveTo(-4.8, -14.8 - arch, -8.4, -18.8 - arch, -10.8, -19.2 - arch);
    c.bezierCurveTo(-6.2, -16.8 - arch * 0.96, -1.8, -12.6 - arch * 0.85, 1.4, -8.8 - arch * 0.8);
    c.closePath();
    c.fill();

    // 侧身柔和海雾过渡带与背脊天光高光。
    c.fillStyle = '#79b2c5';
    c.beginPath();
    c.moveTo(-14.5, -3.4 - arch * 0.48);
    c.bezierCurveTo(-3.5, -9.2 - arch * 0.88, 10, -7.8 - arch * 0.38, 21.5, -4.4 + arch * 0.12);
    c.bezierCurveTo(10.5, -5.8 - arch * 0.28, -3, -6.2 - arch * 0.68, -14.5, -3.4 - arch * 0.48);
    c.fill();

    // 浅奶白/浅雾白下颌与腹部反光带。
    c.fillStyle = '#eaf7fa';
    c.beginPath();
    c.moveTo(31.2, 1.1 + arch * 0.5);
    c.quadraticCurveTo(27, 2.3 + arch * 0.38, 23.6, 2.3 + arch * 0.3);
    c.bezierCurveTo(16.2, 6.4 + arch * 0.05, 4.8, 7.7 - arch * 0.18, -9.5, 5.9 + arch * 0.16);
    c.quadraticCurveTo(-15.5, 5.1 + arch * 0.35, -18.5, 4.4 + arch * 0.45);
    c.bezierCurveTo(-11.8, 3.6 + arch * 0.18, 1.5, 4.4 - arch * 0.15, 14.2, 2.6 + arch * 0.08);
    c.quadraticCurveTo(22.2, 1.3 + arch * 0.28, 31.2, 1.1 + arch * 0.5);
    c.closePath();
    c.fill();

    // 纤细后掠近侧胸鳍。
    c.fillStyle = '#3c7087';
    c.beginPath();
    c.moveTo(7.4, 3.5);
    c.bezierCurveTo(5.6, 8.8, 1.8, 13.4, -2.4, 13.2);
    c.bezierCurveTo(-1.2, 9.6, 0.8, 6.2, 2.6, 4.2);
    c.closePath();
    c.fill();

    // 小眼睛与微笑吻部线条。
    c.fillStyle = '#1d3c4a';
    c.beginPath();
    c.arc(20.6, -1.8 + arch * 0.18, 1.05, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#2d576a';
    c.lineWidth = 0.75;
    c.beginPath();
    c.moveTo(32.5, 0.5 + arch * 0.52);
    c.quadraticCurveTo(27.2, 1.3 + arch * 0.38, 23.2, -0.3 + arch * 0.24);
    c.stroke();
  }

  // 跃起空中随身体甩落的细碎水珠。
  if (dropFade > 0.25) {
    c.fillStyle = '#f4ffff';
    c.globalAlpha = animal.opacity * Math.min(1, (dropFade - 0.25) * 1.4);
    const beads = orca
      ? [[-28, -11, 1.3], [-16, 12, 1.1], [4, 17, 1.0], [18, 9, 0.9]]
      : [[-25, -8, 1.1], [-12, 10, 0.95], [12, 9, 0.85]];
    for (const [bx, by, br] of beads) {
      c.beginPath();
      c.arc(bx - animal.phase * 4, by + bend * 2.5, br, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.restore();
}

export function seaWaves(width, ground, time = 0, reduced = false) {
  const t = reduced ? 0 : time;
  return Array.from({ length: (Math.ceil(width / 180) + 1) * 2 }, (_, i) => ({
    x: ((Math.floor(i / 2) * 180 + (i % 2) * 67 - t * 2) % (width + 160) + width + 160) % (width + 160) - 70,
    y: ground - 195 + 18 + i % 2 * 32 + fraction(i + 53) * 4,
    width: 35 + fraction(i + 67) * 34,
    amplitude: 1.5 + fraction(i + 71) * 1.5,
    phase: i * 0.8 - t * 0.45,
  }));
}

export function skyFlocks(width, ground, time, seed = 0, reduced = false) {
  const sky = Math.max(0, Math.min(ground - 195, ground * 0.62));
  if (reduced || sky < 90) return [];
  const flocks = [];
  let start = 7 + fraction(seed + 101) * 5;
  for (let id = 0; start <= time; id++) {
    const random = (salt) => fraction(seed + id * 37 + salt);
    const count = 3 + Math.floor(random(107) * 5);
    const speed = 14 + random(113) * 12;
    const trail = Math.ceil((count - 1) / 2) * 18;
    const x = width + 12 - (time - start) * speed;
    if (x + trail + 6 >= 0) {
      flocks.push({ id, count, speed, trail, x, y: Math.max(62, sky * (0.18 + random(127) * 0.06)), opacity: 0.13 });
    }
    start += 24 + random(139) * 28;
  }
  return flocks;
}

function drawSkyFlocks(c, width, ground, time, seed, reduced) {
  c.save(); c.strokeStyle = '#71909e'; c.lineWidth = 1.1; c.lineCap = 'round';
  for (const flock of skyFlocks(width, ground, time, seed, reduced)) {
    c.globalAlpha = flock.opacity;
    for (let i = 0; i < flock.count; i++) {
      const rank = Math.ceil(i / 2);
      const x = flock.x + rank * 18, y = flock.y + rank * (i % 2 ? -7 : 7);
      // 两笔弧线组成的小海鸥；形状、透明度与本群速度始终固定。
      c.beginPath(); c.moveTo(x - 4.5, y - 1.5); c.quadraticCurveTo(x - 2, y - 3, x, y);
      c.quadraticCurveTo(x + 2, y - 3, x + 4.5, y - 1.5); c.stroke();
    }
  }
  c.restore();
}

function wash(c, width, top, bottom, from, to) {
  c.fillStyle = getLinearGradient(c, `w:${from}:${to}`, top, bottom, [[0, from], [1, to]]);
  c.fillRect(0, top, width, bottom - top);
}

// 以固定世界位置排布岛屿，只在出入视口时增减；0 号岬角上是唯一的灯塔。
export function horizonIslands(width, distance, reduced, seed = 0) {
  const spacing = Math.min(550, width * 0.55);
  const origin = width * 0.76 - (reduced ? 0 : distance * 0.0025);
  const islands = [];
  for (let i = Math.floor(-origin / spacing) - 1; i <= Math.ceil((width - origin) / spacing) + 1; i++) {
    const variation = fraction(seed + i * 17);
    const x = origin + i * spacing + (i === 0 ? 0 : (variation - 0.5) * spacing * 0.18);
    if (x < -250 || x > width + 250) continue;
    islands.push({ index: i, x, span: spacing * (0.43 + variation * 0.27), height: 14 + fraction(seed + i * 29) * 19 });
  }
  return islands;
}

function distantIsland(c, island, horizon, scale) {
  const { index, x, span, height } = island;
  c.save(); c.translate(x, horizon); c.scale(span, height * scale);
  const ridge = fraction(index * 7) - 0.5;
  c.fillStyle = '#aec8c2';
  c.beginPath(); c.moveTo(-0.5, 0.03);
  c.bezierCurveTo(-0.36, -0.09, -0.3, -0.56, ridge * 0.5 - 0.13, -0.57);
  c.bezierCurveTo(ridge * 0.5, -0.58, ridge * 0.5, -1.05, ridge * 0.5 + 0.12, -0.85);
  c.quadraticCurveTo(0.34, -0.26, 0.5, 0.03); c.closePath(); c.fill();
  c.fillStyle = '#97b8b2';
  c.beginPath(); c.moveTo(-0.27, 0.03); c.quadraticCurveTo(-0.07, -0.65, 0.04, -0.4);
  c.quadraticCurveTo(0.16, -0.24, 0.36, 0.03); c.closePath(); c.fill(); c.restore();
}

// 岬角和灯塔用同一组局部坐标绘制，随地平线缓慢移动。
function headland(c, x, horizon, size) {
  c.save(); c.translate(x, horizon); c.scale(size, size);
  // 海雾里的远脊、向阳的草坡和下方的岩岸依次叠绘。
  c.fillStyle = '#b5cec5';
  c.beginPath(); c.moveTo(-208, 1); c.bezierCurveTo(-173, -6, -151, -22, -124, -30);
  c.quadraticCurveTo(-108, -34, -91, -30); c.quadraticCurveTo(-64, -28, -43, -15);
  c.lineTo(16, 1); c.fill();
  c.fillStyle = '#9bb7a5';
  c.beginPath(); c.moveTo(-147, 1); c.bezierCurveTo(-109, -7, -92, -21, -68, -22);
  c.bezierCurveTo(-38, -24, -24, -41, 2, -41); c.quadraticCurveTo(31, -42, 54, -29);
  c.quadraticCurveTo(72, -20, 95, -16); c.lineTo(152, 1); c.fill();
  c.fillStyle = '#adc1a7';
  c.beginPath(); c.moveTo(-90, -12); c.quadraticCurveTo(-47, -29, -10, -37);
  c.quadraticCurveTo(18, -43, 43, -31); c.quadraticCurveTo(19, -33, -14, -23);
  c.quadraticCurveTo(-48, -18, -90, -12); c.fill();
  // 小路沿坡折返，在靠近灯塔处逐渐收窄。
  c.fillStyle = '#d7cfad';
  c.beginPath(); c.moveTo(-58, -10); c.bezierCurveTo(-31, -22, 22, -23, 30, -30);
  c.quadraticCurveTo(34, -33, 8, -39); c.quadraticCurveTo(42, -34, 33, -29);
  c.bezierCurveTo(23, -22, -17, -20, -50, -9); c.fill();
  c.fillStyle = '#c9c4a9';
  c.beginPath(); c.moveTo(-119, 1); c.lineTo(-93, -4); c.lineTo(-74, -5); c.lineTo(-60, -12);
  c.lineTo(-41, -11); c.lineTo(-29, -16); c.lineTo(-7, -17); c.lineTo(6, -24);
  c.lineTo(28, -22); c.lineTo(38, -16); c.lineTo(56, -16); c.lineTo(73, -10);
  c.lineTo(112, -7); c.lineTo(130, -3); c.lineTo(164, 1); c.fill();
  c.fillStyle = '#98a99c';
  c.beginPath(); c.moveTo(-63, 1); c.lineTo(-43, -8); c.lineTo(-34, -8); c.lineTo(-38, -2);
  c.lineTo(-18, -6); c.lineTo(-24, 1); c.moveTo(-8, 1); c.lineTo(7, -20); c.lineTo(15, -21);
  c.lineTo(10, -8); c.lineTo(22, -11); c.lineTo(17, 1); c.moveTo(34, 1);
  c.lineTo(41, -12); c.lineTo(53, -13); c.lineTo(47, -4); c.lineTo(64, -5); c.lineTo(61, 1); c.fill();
  c.strokeStyle = '#dad5bb'; c.lineWidth = 1.1;
  c.beginPath(); c.moveTo(-35, -7); c.lineTo(-13, -12); c.moveTo(18, -17); c.lineTo(27, -16);
  c.moveTo(67, -7); c.lineTo(84, -5); c.stroke();
  c.strokeStyle = '#b7b7a1'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(-81, -3); c.quadraticCurveTo(-70, -4.5, -61, -7);
  c.moveTo(-30, -10); c.lineTo(-20, -13); c.lineTo(-15, -13);
  c.moveTo(21, -12); c.lineTo(30, -14); c.moveTo(77, -3); c.lineTo(92, -4.6); c.stroke();
  c.strokeStyle = '#e2e5d3';
  c.beginPath(); c.moveTo(-131, -0.5); c.quadraticCurveTo(-115, -2, -103, -1.5);
  c.moveTo(17, -0.6); c.lineTo(32, -1.2); c.moveTo(97, -1); c.lineTo(125, -0.6); c.stroke();
  // 背风侧的树冠沿坡聚集，轮廓之间露出草地。
  c.fillStyle = '#829f90';
  for (const [bx, by, radius] of [[-63,-19,3],[-58,-20,4],[-51,-21,3],[-36,-27,4],[-31,-29,4],[-24,-31,3],[42,-26,3]]) {
    c.beginPath(); c.ellipse(bx, by, radius * 1.4, radius, -0.22, 0, Math.PI * 2); c.fill();
  }
  // 看守屋、塔身阴面和灯室栏杆共用海岸的暖灰与砖红色。
  c.fillStyle = '#e9d8b8'; c.fillRect(15, -44, 16, 7); c.fillStyle = '#bdab92'; c.fillRect(27, -44, 4, 7);
  c.fillStyle = '#b37c63'; c.beginPath(); c.moveTo(13, -43); c.lineTo(18, -49); c.lineTo(28, -49); c.lineTo(33, -43); c.fill();
  c.fillStyle = '#7b8e86'; c.fillRect(19, -41.8, 2, 2.6); c.fillRect(24, -41.8, 2, 4.8);
  c.fillStyle = '#fbebcb';
  c.beginPath(); c.moveTo(-3, -39); c.lineTo(0, -72); c.lineTo(8, -72); c.lineTo(12, -39); c.fill();
  c.fillStyle = '#cf8e74'; c.beginPath(); c.moveTo(-1.5, -55); c.lineTo(-1, -61); c.lineTo(9.3, -61); c.lineTo(10.1, -55); c.fill();
  c.fillStyle = 'rgba(100,112,101,.23)'; c.beginPath(); c.moveTo(5.5, -72); c.lineTo(8, -72);
  c.lineTo(12, -39); c.lineTo(6.5, -39); c.fill();
  c.fillStyle = '#738b83'; c.fillRect(1.8, -66, 1.6, 2.6); c.fillRect(2.2, -48, 1.6, 2.7);
  c.fillRect(2, -43, 3, 4); c.fillRect(-2.5, -72, 13, 1.8);
  c.strokeStyle = '#788f88'; c.lineWidth = 0.8;
  c.strokeRect(-2.3, -75, 12.5, 3.1);
  c.beginPath(); c.moveTo(0.8, -75); c.lineTo(0.8, -72); c.moveTo(7.4, -75); c.lineTo(7.4, -72); c.stroke();
  c.fillStyle = '#637f7c'; c.fillRect(-0.1, -80, 8.5, 7.5);
  c.fillStyle = '#ffe4a7'; c.fillRect(1.1, -79, 2.5, 4.8); c.fillStyle = '#d6d9b6'; c.fillRect(4.6, -79, 2.2, 4.8);
  c.fillStyle = '#b77560'; c.beginPath(); c.moveTo(-2, -80); c.quadraticCurveTo(0, -83, 4.1, -85);
  c.quadraticCurveTo(8.2, -83, 10.3, -80); c.fill();
  c.strokeStyle = '#76877d'; c.beginPath(); c.moveTo(4.1, -85); c.lineTo(4.1, -87); c.stroke();
  c.restore();
}

function sailboat(c, x, y, size) {
  c.save(); c.translate(x, y); c.scale(size, size);
  c.fillStyle = 'rgba(77,143,150,.38)'; c.beginPath(); c.ellipse(0, 3, 16, 1.5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#f9edce'; c.beginPath(); c.moveTo(1, -29); c.lineTo(1, -5); c.lineTo(-13, -4); c.fill();
  c.fillStyle = '#d3a88b'; c.beginPath(); c.moveTo(4, -22); c.quadraticCurveTo(13, -14, 14, -6); c.lineTo(4, -5); c.fill();
  c.fillStyle = '#7b9793'; c.fillRect(2, -30, 1, 29);
  c.beginPath(); c.moveTo(-15, -2); c.lineTo(16, -3); c.lineTo(10, 1); c.lineTo(-10, 1); c.fill(); c.restore();
}

export function shoreBounds(ground, depth, time = 0, reduced = false) {
  const baseline = ground - Math.min(39, depth * 0.2);
  const scale = Math.min(1, (ground - baseline) / 36);
  const tide = tideState(time, reduced);
  // 最靠近跑道的湿沙外沿与涨潮最高浪尖，始终保留干沙缓冲，不漫入椰树根和跑道。
  const maxFoamY = baseline + (2.5 + tide.advance + 5.8) * scale;
  const maxWetSandY = baseline + (17.5 + 3.6) * scale;
  return { baseline, scale, maxFoamY, maxWetSandY };
}

// 慢呼吸双层碎沫拍岸潮汐：浅滩水、退潮反光湿沙与柔白浪沫随约 6.6 秒节律轻拍沙滩。
function drawShore(c, width, ground, depth, drift, time = 0, reduced = false) {
  const { baseline, scale } = shoreBounds(ground, depth, time, reduced);
  const tide = tideState(time, reduced);
  const t = reduced ? 0 : time;
  const step = 16;

  // 辅助函数：沿海岸生成带分段错落浪涌的自然柔曲线。
  const sampleWave = (x, offset, swellFactor, amp = 1) => {
    const phase = x + drift + offset * 2.1;
    const coastWave = (3.4 * Math.sin(phase / 74) + 1.7 * Math.sin(phase / 29)) * amp;
    const localSwell = swellFactor
      ? (tide.advance + Math.sin(x * 0.0052 - t * 0.68) * 1.9) * swellFactor
      : 0;
    return baseline + (offset + coastWave + localSwell) * scale;
  };

  // 1. 远近两层浅滩薄荷碧水，柔和接入海面。
  for (const [offset, color, swellFactor] of [
    [-16, '#a5dcd3', 0.25],
    [-11.5, '#c5ece2', 0.4],
    [-8.5, '#9ed7cd', 0.5],
  ]) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-step, ground + 2);
    for (let x = -step; x <= width + step; x += step) {
      c.lineTo(x, sampleWave(x, offset, swellFactor, 0.85));
    }
    c.lineTo(width + step, ground + 2);
    c.closePath();
    c.fill();
  }

  // 2. 深暖焦糖湿沙区：用连续柔渐变晕染过渡到浅蜜干沙，彻底消除生硬色带阶梯。
  c.fillStyle = getLinearGradient(c, 'wet', baseline - 2 * scale, baseline + 22 * scale, [
    [0, '#c69f6e'],
    [0.42, '#d5b384'],
    [0.76, '#e7cca0'],
    [1, '#f3e1bd'],
  ]);
  c.beginPath();
  c.moveTo(-step, ground + 2);
  for (let x = -step; x <= width + step; x += step) {
    c.lineTo(x, sampleWave(x, 1.5, 0.1, 0.78));
  }
  c.lineTo(width + step, ground + 2);
  c.closePath();
  c.fill();

  // 干沙前沿顺着最大潮痕温柔衔接，保证湿沙边缘呈现柔和的水彩晕边而非直线裁切。
  c.fillStyle = '#f3e1bd';
  c.beginPath();
  c.moveTo(-step, ground + 2);
  for (let x = -step; x <= width + step; x += step) {
    c.lineTo(x, sampleWave(x, 18.2, 0, 0.56));
  }
  c.lineTo(width + step, ground + 2);
  c.closePath();
  c.fill();
  c.save();
  c.fillStyle = 'rgba(243, 225, 189, 0.52)';
  c.beginPath();
  c.moveTo(-step, ground + 2);
  for (let x = -step; x <= width + step; x += step) {
    c.lineTo(x, sampleWave(x, 15.2, 0.03, 0.62));
  }
  c.lineTo(width + step, ground + 2);
  c.closePath();
  c.fill();
  c.restore();

  // 3. 退潮后湿沙表面的淡淡天空反光水膜（潮水退回时更清晰）。
  c.save();
  c.fillStyle = `rgba(220, 245, 248, ${tide.glintOpacity.toFixed(3)})`;
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const y = sampleWave(x, 2.2, 0.92, 0.9);
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  for (let x = width + step; x >= -step; x -= step) {
    c.lineTo(x, sampleWave(x, 12.6, 0.14, 0.72));
  }
  c.closePath();
  c.fill();
  c.restore();

  // 4. 上一波滞后回退的薄水膜与细淡白沫丝，形成双层潮汐质感。
  const lagPhase = reduced ? 0.65 : (Math.sin(t * (Math.PI * 2 / 6.6) - 1.35) * 0.5 + 0.5);
  const lagAdvance = lagPhase * 5.4;
  c.save();
  c.strokeStyle = `rgba(252, 250, 240, ${(0.34 + lagPhase * 0.22).toFixed(3)})`;
  c.lineWidth = Math.max(1.2, 1.8 * scale);
  c.lineCap = 'round';
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const phase = x + drift * 0.92 + 19;
    const y = baseline + (4.2 + lagAdvance + 2.8 * Math.sin(phase / 68) + 1.2 * Math.sin(phase / 27)) * scale;
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();
  c.restore();

  // 5. 主拍岸浅水舌（海侧顺着浅滩波线无缝衔接）与双层蕾丝白沫浪尖。
  c.fillStyle = getLinearGradient(c, 'wash', baseline - 11 * scale, baseline + 10 * scale, [
    [0, '#9ed7cd'],
    [0.65, '#bae8df'],
    [1, '#d9f4eb'],
  ]);
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const y = sampleWave(x, -9.5, 0.45, 0.85);
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  for (let x = width + step; x >= -step; x -= step) {
    c.lineTo(x, sampleWave(x, 1.2, 1, 0.95));
  }
  c.closePath();
  c.fill();

  // 浪舌前缘极淡的贴沙水影，让柔白浪沫有薄水厚度。
  c.save();
  c.strokeStyle = 'rgba(136, 102, 62, 0.22)';
  c.lineWidth = Math.max(1.6, 2.4 * scale);
  c.lineCap = 'round';
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const y = sampleWave(x, 2.4, 1, 0.95);
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();

  // 粗细柔和起伏的奶油白主泡沫带。
  c.fillStyle = '#fcfaf0';
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const y = sampleWave(x, 1.6, 1, 0.95);
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  for (let x = width + step; x >= -step; x -= step) {
    const foamThick = 2.6 + 1.45 * Math.sin((x + drift) / 39);
    const y = sampleWave(x, 1.6 - foamThick, 1, 0.95);
    c.lineTo(x, y);
  }
  c.closePath();
  c.fill();

  // 浪尖脆亮细白高光线 + 沿浪缘点缀的零星细碎泡沫圆点。
  c.strokeStyle = 'rgba(255, 255, 252, 0.92)';
  c.lineWidth = Math.max(1.1, 1.45 * scale);
  c.beginPath();
  for (let x = -step; x <= width + step; x += step) {
    const y = sampleWave(x, 1.5, 1, 0.95);
    if (x === -step) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.stroke();

  const bubbleStride = 54;
  const bubbleOffset = drift * 0.96;
  c.fillStyle = 'rgba(255, 254, 248, 0.78)';
  for (let i = Math.floor(bubbleOffset / bubbleStride) - 1; i <= Math.ceil((bubbleOffset + width) / bubbleStride); i++) {
    const v1 = fraction(i * 17 + 7), v2 = fraction(i * 23 + 13);
    const bx = i * bubbleStride - bubbleOffset + v1 * 34;
    const by = sampleWave(bx, 1.8 - v2 * 3.4, 1, 0.95);
    const r = (0.85 + v1 * 1.15) * scale;
    c.beginPath(); c.arc(bx, by, r, 0, Math.PI * 2); c.fill();
    if (v2 > 0.46) {
      c.beginPath(); c.arc(bx + 4.5 * scale, by - 1.2 * scale, r * 0.62, 0, Math.PI * 2); c.fill();
    }
  }
  c.restore();
}

export function drawSea(c, width, height, ground, distance, time, reduced, seed = 0) {
  const layout = sceneryLayout(width, height, ground, distance, reduced, seed);
  const horizon = layout.seaTop, depth = ground - horizon;
  const drift = reduced ? 0 : distance;
  wash(c, width, 0, horizon, '#a1d5e5', '#f9efcf');
  const sunX = width * 0.27, sunY = horizon * 0.48, radius = Math.min(35, horizon * 0.19);
  c.fillStyle = '#f1dba4'; c.globalAlpha = 0.38;
  c.beginPath(); c.arc(sunX, sunY, radius * 1.28, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
  c.fillStyle = '#fff4c8'; c.beginPath(); c.arc(sunX, sunY, radius, 0, Math.PI * 2); c.fill();
  drawSkyFlocks(c, width, ground, time, seed, reduced);
  const capeSize = Math.min(1.2, horizon / 120, width / 680);
  for (const island of horizonIslands(width, distance, reduced, seed)) {
    if (island.index === 0) headland(c, island.x, horizon, capeSize);
    else distantIsland(c, island, horizon, capeSize);
  }
  wash(c, width, horizon, ground, '#74b8c4', '#c4e9d8');
  c.fillStyle = '#dfefe0'; c.fillRect(0, horizon, width, 1.4);
  // 横向高光在远处密、近处疏，日光下的水面保留一条暖色倒影。
  for (let row = 0; row < 10; row++) {
    const t = (row + 0.5) / 10;
    const y = horizon + depth * (0.02 + t * t * 0.69);
    const spacing = 65 + t * 115;
    const scroll = drift * (0.01 + t * 0.018) + row * 83;
    c.beginPath();
    for (let cell = Math.floor(scroll / spacing) - 1; cell <= Math.ceil((width + scroll) / spacing); cell++) {
      const variety = fraction(row * 19 + cell);
      const x = cell * spacing - scroll + variety * spacing * 0.47;
      const level = y + (variety - 0.5) * t * 15, length = (0.08 + variety * 0.36) * spacing;
      c.moveTo(x, level); c.quadraticCurveTo(x + length * 0.38, level - t * 2.6, x + length, level);
      c.quadraticCurveTo(x + length * 0.48, level + t * 1.4, x, level);
    }
    c.fillStyle = row % 3 ? 'rgba(242,255,233,.58)' : 'rgba(62,152,163,.26)'; c.fill();
    const glint = 5 + t * 21;
    const x = sunX + Math.sin(row * 13 + drift * 0.0006) * (6 + t * 34);
    c.fillStyle = '#f6efc6'; c.fillRect(x - glint, y + 2, glint * 2, 1.2);
  }
  const boatSpan = width + 50;
  const boatX = ((width * 0.48 + 25 - drift * 0.025) % boatSpan + boatSpan) % boatSpan - 25;
  sailboat(c, boatX, horizon + depth * 0.13, Math.min(1, depth / 210));
  drawShore(c, width, ground, depth, drift * 0.09, time, reduced);
  c.save();
  // 海洋动物和波纹不进入跑道上方 120 单位；椰树在障碍物下方的背景层单独绘制。
  c.beginPath(); c.rect(0, layout.seaTop - 30, width, ground - 128 - (layout.seaTop - 30)); c.clip();
  c.strokeStyle = '#f5ffff'; c.lineWidth = 1.2; c.lineCap = 'round'; c.globalAlpha = 0.43;
  for (const wave of seaWaves(width, ground, time, reduced)) {
    c.beginPath();
    for (let step = 0; step <= 16; step++) {
      const progress = step / 16;
      const x = wave.x + wave.width * progress;
      const y = wave.y + Math.sin(progress * Math.PI * 2 + wave.phase) * wave.amplitude;
      if (step === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
  const animal = seaVisitor(time, width, ground, reduced);
  if (animal) visitor(c, animal);
  drawSeaSplashes(c, seaSplashes(time, width, ground, reduced));
  c.restore();
  return layout;
}

function drawBeachItem(c, item, x, buryColor) {
  const r = item.radius;
  c.save();
  c.translate(x, item.y);
  c.globalAlpha = item.opacity;

  // 1. 统一左上阳光的右下柔和贴沙投影（在未旋转坐标系中绘制，确保全屏光源一致）。
  c.fillStyle = 'rgba(128, 92, 50, 0.28)';
  c.beginPath();
  c.ellipse(r * 0.22, r * 0.28, r * (item.kind === 'pebble' ? 0.92 : 0.84), r * 0.42, 0.08, 0, Math.PI * 2);
  c.fill();

  // 2. 旋转绘制绘本细节主体与受光高光面。
  c.save();
  c.rotate(item.tilt);
  c.scale(r, r);
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = 0.08;
  c.fillStyle = item.color;
  c.strokeStyle = item.stroke;

  if (item.kind === 'starfish') {
    // 圆润饱满五腕绘本海星，告别尖硬几何星形。
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const tipA = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      const leftA = tipA - Math.PI / 5;
      const rightA = tipA + Math.PI / 5;
      const innerR = 0.43;
      const tipR = 1.02;
      const lx = Math.cos(leftA) * innerR, ly = Math.sin(leftA) * innerR;
      const tx = Math.cos(tipA) * tipR, ty = Math.sin(tipA) * tipR;
      const rx = Math.cos(rightA) * innerR, ry = Math.sin(rightA) * innerR;
      if (i === 0) c.moveTo(lx, ly);
      c.quadraticCurveTo(tx, ty, rx, ry);
    }
    c.closePath();
    c.fill();
    c.stroke();
    // 中心受光小凸起与五条短腕点纹。
    c.fillStyle = item.highlight || '#fff4e0';
    c.beginPath(); c.arc(-0.08, -0.08, 0.2, 0, Math.PI * 2); c.fill();
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      c.beginPath();
      c.moveTo(Math.cos(a) * 0.24, Math.sin(a) * 0.24);
      c.lineTo(Math.cos(a) * 0.62, Math.sin(a) * 0.62);
      c.stroke();
    }
  } else if (item.kind === 'shell') {
    // 优雅波浪扇贝：饱满扇瓣 + 底部小耳翼 + 受光亮面 + 细腻肋纹。
    c.beginPath();
    c.moveTo(-0.22, 0.66);
    c.lineTo(-0.34, 0.56);
    c.lineTo(-0.22, 0.42);
    c.lineTo(-0.86, -0.14);
    for (let i = 0; i < 5; i++) {
      const a = Math.PI + (i * Math.PI) / 5;
      const b = Math.PI + ((i + 1) * Math.PI) / 5;
      c.quadraticCurveTo(
        Math.cos((a + b) / 2) * 1.05,
        Math.sin((a + b) / 2) * 0.92 - 0.14,
        Math.cos(b) * 0.86,
        Math.sin(b) * 0.74 - 0.14,
      );
    }
    c.lineTo(0.22, 0.42);
    c.lineTo(0.34, 0.56);
    c.lineTo(0.22, 0.66);
    c.closePath();
    c.fill();
    // 扇面受光柔亮层。
    c.fillStyle = item.highlight || '#fff6e6';
    c.globalAlpha = item.opacity * 0.62;
    c.beginPath();
    c.moveTo(-0.1, 0.44);
    c.quadraticCurveTo(-0.56, -0.16, -0.26, -0.78);
    c.quadraticCurveTo(0.06, -0.82, 0.16, -0.42);
    c.closePath();
    c.fill();
    c.globalAlpha = item.opacity;
    c.stroke();
    for (const a of [Math.PI * 1.2, Math.PI * 1.4, Math.PI * 1.6, Math.PI * 1.8]) {
      c.beginPath();
      c.moveTo(0, 0.54);
      c.quadraticCurveTo(Math.cos(a) * 0.34, -0.1, Math.cos(a) * 0.72, Math.sin(a) * 0.6 - 0.14);
      c.stroke();
    }
  } else if (item.kind === 'conch') {
    // 螺旋小海螺：右侧圆润主螺室 + 左侧逐层收尖的螺塔。
    c.beginPath();
    c.moveTo(-0.96, 0.04);
    c.bezierCurveTo(-0.62, -0.34, -0.18, -0.64, 0.34, -0.58);
    c.bezierCurveTo(0.84, -0.52, 1.02, -0.14, 0.86, 0.24);
    c.bezierCurveTo(0.68, 0.62, 0.12, 0.68, -0.34, 0.42);
    c.quadraticCurveTo(-0.68, 0.24, -0.96, 0.04);
    c.closePath();
    c.fill();
    // 上缘暖阳高光弧。
    c.fillStyle = item.highlight || '#fff5e2';
    c.globalAlpha = item.opacity * 0.72;
    c.beginPath();
    c.ellipse(0.18, -0.22, 0.42, 0.16, -0.16, 0, Math.PI * 2);
    c.fill();
    // 螺口微暗内窝与螺塔纹路。
    c.globalAlpha = item.opacity * 0.52;
    c.fillStyle = item.stroke;
    c.beginPath();
    c.ellipse(0.42, 0.22, 0.28, 0.16, -0.26, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = item.opacity;
    c.stroke();
    c.beginPath();
    c.moveTo(-0.56, -0.18); c.quadraticCurveTo(-0.46, 0.08, -0.52, 0.3);
    c.moveTo(-0.22, -0.4); c.quadraticCurveTo(-0.08, -0.02, -0.18, 0.44);
    c.moveTo(0.16, -0.52); c.quadraticCurveTo(0.28, -0.12, 0.14, 0.46);
    c.stroke();
  } else {
    // 圆润小鹅卵石：自然微扁光滑卵形 + 左上受光亮面。
    c.beginPath();
    c.moveTo(-0.92, 0.08);
    c.bezierCurveTo(-0.94, -0.46, -0.34, -0.74, 0.24, -0.68);
    c.bezierCurveTo(0.78, -0.62, 0.98, -0.18, 0.9, 0.24);
    c.bezierCurveTo(0.82, 0.66, 0.22, 0.74, -0.36, 0.64);
    c.bezierCurveTo(-0.78, 0.56, -0.9, 0.34, -0.92, 0.08);
    c.closePath();
    c.fill();
    c.fillStyle = item.highlight || '#f4ede0';
    c.globalAlpha = item.opacity * 0.68;
    c.beginPath();
    c.ellipse(-0.18, -0.22, 0.42, 0.2, -0.24, 0, Math.PI * 2);
    c.fill();
    c.globalAlpha = item.opacity;
    c.stroke();
  }
  c.restore();

  // 3. 底缘柔和半埋沙弧，营造轻陷进细沙里的触感，消除贴纸感。
  c.globalAlpha = Math.min(0.88, item.opacity * 1.45);
  c.fillStyle = buryColor;
  c.beginPath();
  c.moveTo(-r * 0.96, r * 0.52);
  c.quadraticCurveTo(-r * 0.18, r * 0.22, r * 0.94, r * 0.54);
  c.quadraticCurveTo(r * 0.12, r * 0.88, -r * 0.96, r * 0.52);
  c.closePath();
  c.fill();
  c.restore();
}

function getBeachItemsStrip(items, width, ground, sandTop, sandSpan, fgHeight, scale) {
  const sKey = Math.round(scale * 4) / 4;
  const itemSpan = width + 48;
  const key = `${cachedBeachKey}|${width}|${sandTop}|${fgHeight}|${sKey}`;
  if (cachedBeachStrip?.key === key && cachedBeachStrip.items === items) return cachedBeachStrip;
  const off = document.createElement('canvas');
  off.width = Math.ceil(itemSpan * sKey);
  off.height = Math.ceil(fgHeight * sKey);
  const g = off.getContext('2d');
  if (!g) return null;
  g.setTransform(sKey, 0, 0, sKey, 0, -sandTop * sKey);
  for (const item of items) {
    const depthRatio = Math.max(0, Math.min(1, (item.y - ground) / sandSpan));
    const buryColor = depthRatio > 0.65 ? '#e2c492' : '#ecd4a6';
    const baseX = ((item.x % itemSpan) + itemSpan) % itemSpan;
    drawBeachItem(g, item, baseX, buryColor);
    if (baseX < 28) drawBeachItem(g, item, baseX + itemSpan, buryColor);
    else if (baseX > itemSpan - 28) drawBeachItem(g, item, baseX - itemSpan, buryColor);
  }
  cachedBeachStrip = { key, items, canvas: off, span: itemSpan, height: fgHeight };
  return cachedBeachStrip;
}

export function drawSand(c, layout, width, distance, reduced) {
  const ground = layout.sandTop - 48;
  const sandSpan = Math.max(1, layout.height - ground);

  // 1. 温润浅蜜金沙多层自然渐变：跑道带清爽明亮，越靠近前景底部微沉柔和，自然托起奶油明信片卡片。
  c.fillStyle = getLinearGradient(c, 'sand', ground - 2, layout.height, [
    [0, '#f3e1bd'],
    [0.2, '#f0dbb5'],
    [0.58, '#ead0a2'],
    [1, '#dfc08d'],
  ]);
  c.fillRect(0, ground - 2, width, sandSpan + 2);

  const fgOffset = reduced ? 0 : distance * FOREGROUND_SPEED;

  // 2. 极轻的绘本细沙颗粒纹理（离屏瓦片一次生成，跟随前景缓移，通过精确起止坐标避免整屏 clip）。
  const grain = getSandGrainPattern(c);
  if (grain) {
    c.save();
    const shiftX = -((fgOffset % 160 + 160) % 160);
    c.translate(shiftX, ground - 2);
    c.fillStyle = grain;
    c.fillRect(-shiftX, 0, width, sandSpan + 2);
    c.restore();
  }

  // 3. 跑道受光干沙自然肌理：告别横带和机械虚线，改用极轻散落的日光沙面微光与零星自然砂粒，只传递轻盈速度感。
  const trackOffset = reduced ? 0 : distance;
  const microStride = 128;
  for (let i = Math.floor(trackOffset / microStride) - 1; i <= Math.ceil((trackOffset + width) / microStride); i++) {
    const v1 = fraction(i * 17 + 5), v2 = fraction(i * 23 + 11), v3 = fraction(i * 37 + 19);
    const gx = i * microStride - trackOffset + v1 * 84;
    const gy = ground - 1 + v2 * 39;
    // 极轻的日光沙面泛光与散落细砂粒，错落分布在不同纵深，绝不形成人工横线。
    if (v3 > 0.44) {
      const w = 18 + v1 * 28;
      c.fillStyle = 'rgba(255, 250, 234, 0.2)';
      c.beginPath();
      c.ellipse(gx, gy, w * 0.5, 1.5 + v2 * 1.1, -0.02 + v3 * 0.04, 0, Math.PI * 2);
      c.fill();
    }
    if (v1 > 0.5) {
      c.fillStyle = 'rgba(176, 138, 88, 0.22)';
      c.beginPath();
      c.arc(gx + 16 * (v2 - 0.5), gy + 5.5, 0.9 + v3 * 0.6, 0, Math.PI * 2);
      c.fill();
    }
    if (v2 > 0.64) {
      c.fillStyle = 'rgba(255, 250, 235, 0.36)';
      c.beginPath();
      c.arc(gx - 12 * v1, gy + 2.4, 0.75 + v1 * 0.5, 0, Math.PI * 2);
      c.fill();
    }
  }

  // 4. 前景沙地（严格留在跑道下方 48 单位之外）：水彩羽化沙丘光影与同速半埋海岸四件套。
  const fgHeight = Math.max(0, layout.height - layout.sandTop);
  if (fgHeight <= 0) return;
  c.save();
  c.beginPath();
  c.rect(0, layout.sandTop, width, fgHeight);
  c.clip();

  // 水彩柔边大尺度沙丘光影：峰值柔和错开且两端完全羽化，明暗如软沙坡般自然融合、无生硬棱线。
  const dunes = [
    { yFrac: 0.28, amp: Math.min(11, fgHeight * 0.065), span: Math.min(58, fgHeight * 0.38), freq: 205, phase: 0.5, darkAlpha: 0.11, lightAlpha: 0.18 },
    { yFrac: 0.72, amp: Math.min(13, fgHeight * 0.075), span: Math.min(64, fgHeight * 0.42), freq: 245, phase: 2.4, darkAlpha: 0.12, lightAlpha: 0.16 },
  ];
  for (const d of dunes) {
    const cy = layout.sandTop + fgHeight * d.yFrac;
    const ridgeY = (x) => cy + Math.sin((x + fgOffset) / d.freq + d.phase) * d.amp
      + Math.sin((x + fgOffset) / (d.freq * 0.49) + d.phase * 1.6) * (d.amp * 0.32);

    // 沙坡向阳柔光：上下均羽化至透明，在坡中段轻柔明亮，不在脊线处生硬截断。
    c.fillStyle = getLinearGradient(c, `dl:${d.lightAlpha}`, cy - d.span, cy + d.amp * 1.1, [
      [0, 'rgba(255, 250, 234, 0)'],
      [0.62, `rgba(255, 250, 234, ${d.lightAlpha.toFixed(3)})`],
      [1, 'rgba(255, 250, 234, 0)'],
    ]);
    c.beginPath();
    c.moveTo(-20, cy - d.span);
    for (let x = -20; x <= width + 20; x += 24) c.lineTo(x, ridgeY(x) + 4);
    c.lineTo(width + 20, cy - d.span);
    c.closePath();
    c.fill();

    // 沙坡背光暖影：从脊线柔滑渐强再完全融入底沙，消除明暗折线。
    c.fillStyle = getLinearGradient(c, `ds:${d.darkAlpha}`, cy - d.amp * 0.6, cy + d.span * 1.2, [
      [0, 'rgba(174, 132, 78, 0)'],
      [0.28, `rgba(174, 132, 78, ${d.darkAlpha.toFixed(3)})`],
      [0.66, `rgba(174, 132, 78, ${(d.darkAlpha * 0.42).toFixed(3)})`],
      [1, 'rgba(174, 132, 78, 0)'],
    ]);
    c.beginPath();
    for (let x = -20; x <= width + 20; x += 24) {
      const y = ridgeY(x) - 3;
      if (x === -20) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.lineTo(width + 20, cy + d.span * 1.2);
    c.lineTo(-20, cy + d.span * 1.2);
    c.closePath();
    c.fill();
  }

  // 稀疏柔和的双笔细风纹，与沙丘及海边小物完全同速舒缓移动。
  const rippleStride = 240;
  for (let i = Math.floor(fgOffset / rippleStride) - 1; i <= Math.ceil((fgOffset + width) / rippleStride); i++) {
    const v1 = fraction(i * 11 + 9), v2 = fraction(i * 17 + 21);
    const x = i * rippleStride - fgOffset + v1 * 64;
    const y = layout.sandTop + fgHeight * (0.14 + v2 * 0.68);
    const length = 30 + v1 * 34;
    c.fillStyle = 'rgba(172, 134, 82, 0.19)';
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + length * 0.5, y - 3.2, x + length, y + 1.1);
    c.quadraticCurveTo(x + length * 0.48, y - 0.8, x, y);
    c.fill();
    c.fillStyle = 'rgba(255, 249, 232, 0.34)';
    c.beginPath();
    c.moveTo(x + 2, y + 1.4);
    c.quadraticCurveTo(x + length * 0.5, y - 1.3, x + length - 2, y + 2.2);
    c.quadraticCurveTo(x + length * 0.48, y + 0.3, x + 2, y + 1.4);
    c.fill();
  }

  // 半埋海岸四件套（与沙丘和风纹严格同速 fgOffset 滚动，浏览器环境走离屏长条缓存减少每帧矢量重绘）。
  const itemSpan = width + 48;
  const scale = getRenderScale(c);
  const strip = scale && layout.beachItems.length
    ? getBeachItemsStrip(layout.beachItems, width, ground, layout.sandTop, sandSpan, fgHeight, scale)
    : null;
  if (strip) {
    const shift = ((fgOffset % itemSpan) + itemSpan) % itemSpan;
    const x1 = -shift - 24;
    c.drawImage(strip.canvas, x1, layout.sandTop, strip.span, strip.height);
    if (x1 + strip.span < width) {
      c.drawImage(strip.canvas, x1 + strip.span, layout.sandTop, strip.span, strip.height);
    }
  } else {
    for (const item of layout.beachItems) {
      const x = ((item.x - fgOffset) % itemSpan + itemSpan) % itemSpan - 24;
      const depthRatio = Math.max(0, Math.min(1, (item.y - ground) / sandSpan));
      const buryColor = depthRatio > 0.65 ? '#e2c492' : '#ecd4a6';
      drawBeachItem(c, item, x, buryColor);
    }
  }
  c.restore();
}
