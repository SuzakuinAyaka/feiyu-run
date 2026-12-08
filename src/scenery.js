const fraction = (value) => { const n = Math.sin(value * 127.1 + 311.7) * 43758.5453; return n - Math.floor(n); };
const beachPalette = [
  ['#d88b78', '#ac6b60'], ['#d9a464', '#a77a49'], ['#c7b16d', '#978652'],
  ['#7faeaa', '#5f8785'], ['#83a8c6', '#63839f'], ['#ad97c1', '#847197'],
  ['#cb95ac', '#a57389'],
];

export function sceneryLayout(width, height, ground, distance = 0, reduced = false, seed = 0) {
  const sand = height - ground;
  const beachItems = sand > 80 ? Array.from({ length: Math.min(18, Math.ceil(width / 100)) }, (_, i) => {
    const random = (salt) => fraction(seed + i * 17 + salt);
    const radius = 6 + random(3) * 4;
    const [color, stroke] = beachPalette[Math.floor(random(41) * beachPalette.length)];
    return {
      kind: (i + Math.floor(random(5) * 2)) % 2 ? 'starfish' : 'shell',
      x: random(7) * width,
      y: ground + 48 + radius + random(11) * Math.max(0, sand - 64 - radius * 2),
      radius, tilt: random(31) * Math.PI * 2, opacity: 0.32 + random(23) * 0.12, color, stroke,
    };
  }) : [];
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
  return { seaTop, quietTop: ground - 120, sandTop: ground + 48, height, beachItems, palms };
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

function palm(c, tree) {
  c.save(); c.translate(tree.x, tree.y); c.scale(tree.id % 2 ? -tree.h : tree.h, tree.h);
  c.lineCap = 'round';
  // 低矮的背光沙坡托住根脚，弯曲的树根在坡缘内逐渐收尖。
  c.fillStyle = '#d9c5a6';
  c.beginPath(); c.moveTo(-0.31, 0.025); c.quadraticCurveTo(-0.09, -0.044, 0.04, -0.02);
  c.quadraticCurveTo(0.14, -0.012, 0.36, 0.033); c.quadraticCurveTo(0.08, 0.053, -0.31, 0.025); c.fill();
  c.fillStyle = '#ac9a7e';
  c.beginPath(); c.moveTo(-0.15, 0.014); c.quadraticCurveTo(-0.048, -0.012, -0.04, -0.11);
  c.quadraticCurveTo(-0.006, -0.59, 0.19, -1); c.lineTo(0.25, -1);
  c.quadraticCurveTo(0.081, -0.55, 0.045, -0.09); c.quadraticCurveTo(0.044, -0.003, 0.15, 0.025);
  c.quadraticCurveTo(0.07, 0.018, 0.025, 0.003); c.lineTo(-0.016, 0.025);
  c.lineTo(-0.035, 0.004); c.closePath(); c.fill();
  c.fillStyle = '#c1ad8e';
  c.beginPath(); c.moveTo(-0.09, 0.002); c.quadraticCurveTo(-0.052, -0.017, -0.033, -0.11);
  c.quadraticCurveTo(-0.002, -0.55, 0.196, -0.98); c.quadraticCurveTo(0.031, -0.53, -0.012, -0.042); c.fill();
  c.fillStyle = '#e5d1af';
  c.beginPath(); c.moveTo(-0.23, 0.038); c.quadraticCurveTo(-0.105, -0.005, -0.059, 0.014);
  c.quadraticCurveTo(0.015, 0.041, 0.091, 0.02); c.lineTo(0.22, 0.041); c.fill();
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
  const paint = c.createLinearGradient(0, top, 0, bottom);
  paint.addColorStop(0, from); paint.addColorStop(1, to);
  c.fillStyle = paint; c.fillRect(0, top, width, bottom - top);
}

// 岬角和灯塔用同一组局部坐标绘制，随地平线缓慢移动。
function headland(c, x, horizon, size) {
  c.save(); c.translate(x, horizon); c.scale(size, size);
  c.fillStyle = '#aecdc5';
  c.beginPath(); c.moveTo(-205, 1); c.quadraticCurveTo(-148, -8, -110, -29);
  c.quadraticCurveTo(-87, -43, -72, -35); c.quadraticCurveTo(-44, -32, -12, -15);
  c.lineTo(34, 1); c.fill();
  c.fillStyle = '#92b7aa';
  c.beginPath(); c.moveTo(-133, 1); c.lineTo(-86, -14); c.lineTo(-66, -14);
  c.quadraticCurveTo(-20, -42, 7, -39); c.quadraticCurveTo(32, -39, 53, -23);
  c.lineTo(94, -17); c.lineTo(135, -5); c.lineTo(164, 1); c.fill();
  c.fillStyle = '#c8c6ad';
  c.beginPath(); c.moveTo(-118, 1); c.lineTo(-41, -15); c.lineTo(-17, -12);
  c.lineTo(15, -23); c.lineTo(53, -18); c.lineTo(70, -10); c.lineTo(107, -9);
  c.lineTo(145, 1); c.fill();
  c.fillStyle = '#93aaa1';
  c.beginPath(); c.moveTo(10, -17); c.lineTo(20, -19); c.lineTo(16, -5);
  c.lineTo(54, -9); c.lineTo(48, 0); c.lineTo(-20, 0); c.fill();
  // 灯塔旁的小屋、坡上的灌木与背光岩面，留在低对比度的远景里。
  c.fillStyle = '#7fa69b';
  for (let i = 0; i < 9; i++) {
    const bx = -71 + i * 6, by = -14 - i * 1.8;
    c.beginPath(); c.ellipse(bx, by, 4 + fraction(i) * 4, 3 + fraction(i + 9) * 2, -0.1, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = '#eadbc1'; c.fillRect(14, -42, 15, 7);
  c.fillStyle = '#bb937b'; c.beginPath(); c.moveTo(12, -42); c.lineTo(16, -47); c.lineTo(26, -47); c.lineTo(31, -42); c.fill();
  c.fillStyle = '#fff4d8';
  c.beginPath(); c.moveTo(-2, -38); c.lineTo(1, -68); c.lineTo(8, -68); c.lineTo(11, -38); c.fill();
  c.fillStyle = '#c98b72'; c.fillRect(0, -57, 9, 6);
  c.fillStyle = '#658985'; c.fillRect(-1, -69, 11, 2); c.fillRect(1, -75, 7, 6);
  c.fillStyle = '#f9e7b3'; c.fillRect(3, -74, 3, 4);
  c.fillStyle = '#b87760'; c.beginPath(); c.moveTo(-2, -75); c.lineTo(4, -80); c.lineTo(11, -75); c.fill();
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

// 从浅水、浪尖到湿沙共用一条潮线；低振幅让角色脚下的平直跑道始终可辨。
function drawShore(c, width, ground, depth, drift) {
  const baseline = ground - Math.min(37, depth * 0.19);
  const bands = [
    [-16, '#b4e2d5'], [-12, '#ddf4e8'], [-9, '#a5d8cc'],
    [0, '#fcf9e9'], [4, '#e4ccab'], [13, '#eddbb9'],
  ];
  for (const [offset, color] of bands) {
    c.fillStyle = color; c.beginPath(); c.moveTo(-16, ground + 1);
    for (let x = -16; x <= width + 16; x += 16) {
      const phase = x + drift + offset * 2;
      c.lineTo(x, baseline + offset + 4 * Math.sin(phase / 66) + 2 * Math.sin(phase / 23));
    }
    c.lineTo(width + 16, ground + 1); c.closePath(); c.fill();
  }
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
  const period = Math.max(920, width * 1.45);
  const capeX = width * 0.76 - (drift * 0.018 % period);
  const capeSize = Math.min(1.2, horizon / 120, width / 680);
  headland(c, capeX, horizon, capeSize);
  if (capeX + period - 210 * capeSize < width) headland(c, capeX + period, horizon, capeSize);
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
  drawShore(c, width, ground, depth, drift * 0.09);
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

export function drawSand(c, layout, width, distance, reduced) {
  const ground = layout.sandTop - 48;
  wash(c, width, ground, layout.height, '#eddbb9', '#fcf1d8');

  // 贴合跑道的柔和踩实沙带：上下边缘完全虚化，无硬线却能自然读出地面高度。
  const trackTop = ground - 5;
  const trackHeight = 29;
  const trackPaint = c.createLinearGradient(0, trackTop, 0, trackTop + trackHeight);
  trackPaint.addColorStop(0, 'rgba(205, 177, 134, 0)');
  trackPaint.addColorStop(0.24, 'rgba(198, 169, 126, 0.34)');
  trackPaint.addColorStop(0.58, 'rgba(209, 182, 140, 0.22)');
  trackPaint.addColorStop(0.84, 'rgba(255, 249, 232, 0.24)');
  trackPaint.addColorStop(1, 'rgba(255, 249, 232, 0)');
  c.fillStyle = trackPaint;
  c.fillRect(0, trackTop, width, trackHeight);

  // 与跑道同速向后流动的细沙纹与微亮沙粒，强化奔跑速度与地面纵深。
  const grainStride = 68;
  const grainOffset = reduced ? 0 : distance;
  for (let i = Math.floor(grainOffset / grainStride) - 1; i <= Math.ceil((grainOffset + width) / grainStride); i++) {
    const v1 = fraction(i * 13 + 5), v2 = fraction(i * 19 + 11);
    const gx = i * grainStride - grainOffset + v1 * 42;
    const gy = ground + 0.5 + v2 * 11.5;
    const len = 8 + v1 * 15;
    c.fillStyle = 'rgba(176, 147, 104, 0.28)';
    c.beginPath();
    c.ellipse(gx, gy, len * 0.5, 0.85 + v2 * 0.45, 0, 0, Math.PI * 2);
    c.fill();
    if (v1 > 0.38) {
      c.fillStyle = 'rgba(255, 250, 236, 0.48)';
      c.beginPath();
      c.ellipse(gx + len * 0.32, gy + 2.4, 2.2 + v2 * 3.5, 0.7, 0, 0, Math.PI * 2);
      c.fill();
    }
  }

  c.save(); c.beginPath(); c.rect(0, layout.sandTop, width, Math.max(0, layout.height - layout.sandTop)); c.clip();
  const drift = reduced ? 0 : distance * 0.035;
  // 低对比度风纹散落在前景沙面，人物脚边留白，落地点由踩实沙带与接触阴影标出。
  const stride = 230, offset = reduced ? 0 : distance * 0.24;
  c.fillStyle = '#dfcba7';
  for (let i = Math.floor(offset / stride) - 1; i <= Math.ceil((offset + width) / stride); i++) {
    const variety = fraction(i + 9), x = i * stride - offset + variety * 68;
    const y = layout.sandTop + (layout.height - layout.sandTop) * (0.09 + variety * 0.62);
    const length = 19 + variety * 23;
    c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + length * 0.5, y - 3, x + length, y + 1);
    c.quadraticCurveTo(x + length * 0.45, y - 1, x, y); c.fill();
  }
  for (const item of layout.beachItems) {
    const x = ((item.x - drift) % (width + 30) + width + 30) % (width + 30) - 15;
    c.save(); c.translate(x, item.y); c.rotate(item.tilt); c.scale(item.radius, item.radius);
    c.globalAlpha = item.opacity; c.lineWidth = 0.07;
    c.fillStyle = item.color; c.strokeStyle = item.stroke;
    if (item.kind === 'starfish') {
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.42 : 0.96;
        if (i === 0) c.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
        else c.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
      }
      c.closePath(); c.fill();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + i * Math.PI * 2 / 5;
        c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * 0.65, Math.sin(a) * 0.65); c.stroke();
      }
    } else {
      c.beginPath();
      c.moveTo(-0.16, 0.65); c.lineTo(-0.83, -0.15);
      for (let i = 0; i < 5; i++) {
        const a = Math.PI + i * Math.PI / 5, b = Math.PI + (i + 1) * Math.PI / 5;
        c.quadraticCurveTo(Math.cos((a+b)/2) * 1.03, Math.sin((a+b)/2) * 0.9 - 0.15, Math.cos(b) * 0.83, Math.sin(b) * 0.72 - 0.15);
      }
      c.lineTo(0.16, 0.65); c.closePath(); c.fill();
      for (const a of [Math.PI * 1.2, Math.PI * 1.4, Math.PI * 1.6, Math.PI * 1.8]) {
        c.beginPath(); c.moveTo(0, 0.55); c.quadraticCurveTo(Math.cos(a) * 0.35, -0.1, Math.cos(a) * 0.7, Math.sin(a) * 0.6 - 0.15); c.stroke();
      }
    }
    c.restore();
  }
  c.restore();
}
