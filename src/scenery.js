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
  if (reduced || time < 18) return null;
  // 保留原有海豚和虎鲸时刻，每轮再加一次虎鲸，不叠加动物或提高运动速度。
  const cycleTime = (time - 18) % 68;
  const start = cycleTime >= 56 ? 56 : cycleTime >= 34 ? 34 : 0;
  const elapsed = cycleTime - start;
  const kind = start === 0 ? 'dolphin' : 'orca';
  const duration = kind === 'orca' ? 7 : 6;
  if (elapsed >= duration) return null;
  const phase = elapsed / duration;
  return {
    kind, phase,
    x: Math.max(290, width * 0.54) + Math.min(120, width * 0.1) * phase,
    y: ground - 160 - Math.sin(phase * Math.PI) * 18,
    angle: (phase - 0.5) * 0.55,
    opacity: Math.min(1, phase * 7, (1 - phase) * 7) * 0.19,
  };
}

export function seaSplashes(time, width, ground, reduced = false) {
  if (reduced || time < 18) return [];
  const cycleTime = (time - 18) % 68;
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
      const drops = Array.from({ length: (landing ? 8 : 6) - (dolphin ? 2 : 0) }, (_, i) => ({
        x: x + (i % 2 ? 1 : -1) * (3 + (12 + Math.floor(i / 2) * 4) * phase) * scale,
        y: y - Math.sin(phase * Math.PI) * (9 + i % 3 * 4) * scale + phase * 2,
        radius: (1 + i % 2 * 0.4) * (dolphin ? 0.8 : 1),
      }));
      const lift = Math.sin(phase * Math.PI);
      const wave = { width: (14 + phase * (landing ? 34 : 26)) * scale, height: Math.pow(lift, 0.7) * (landing ? 24 : 18) * scale, opacity: lift * (dolphin ? 0.34 : 0.4) };
      splashes.push({ kind, animal: dolphin ? 'dolphin' : 'orca', x, y, radius: (8 + phase * (landing ? 25 : 18)) * scale, opacity: lift * 0.32, drops, wave });
    }
  }
  return splashes;
}

function drawSeaSplashes(c, splashes) {
  c.save(); c.lineWidth = 1.2; c.lineCap = 'round';
  for (const splash of splashes) {
    const { width: w, height: h, opacity } = splash.wave;
    // 双侧卷起的半透明浪体和白色浪尖，随冲击向外展开、回落。
    for (const direction of [-1, 1]) {
      c.save(); c.translate(splash.x, splash.y); c.scale(direction, 1);
      c.globalAlpha = opacity; c.fillStyle = '#78afc5';
      c.beginPath(); c.moveTo(0, 1);
      c.bezierCurveTo(w * 0.22, -h * 0.2, w * 0.35, -h, w * 0.72, -h);
      c.quadraticCurveTo(w * 1.08, -h * 0.95, w * 0.94, -h * 0.55);
      c.quadraticCurveTo(w * 0.72, -h * 0.82, w * 0.63, -h * 0.48);
      c.quadraticCurveTo(w * 0.72, -h * 0.1, w, 1); c.closePath(); c.fill();
      c.strokeStyle = '#f5ffff'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(w * 0.35, -h * 0.72);
      c.quadraticCurveTo(w * 0.5, -h, w * 0.72, -h);
      c.quadraticCurveTo(w * 1.08, -h * 0.95, w * 0.94, -h * 0.55); c.stroke();
      c.restore();
    }
    c.lineWidth = 1.2;
    c.globalAlpha = splash.opacity; c.strokeStyle = '#729eaf'; c.fillStyle = '#f5ffff';
    c.beginPath(); c.ellipse(splash.x, splash.y, splash.radius, 2.5, 0, 0, Math.PI * 2); c.stroke();
    c.beginPath(); c.ellipse(splash.x, splash.y + 1, splash.radius * 0.65, 1.5, 0, 0, Math.PI); c.stroke();
    for (const drop of splash.drops) {
      c.beginPath(); c.ellipse(drop.x, drop.y, drop.radius, drop.radius * 1.6, -0.3, 0, Math.PI * 2); c.fill(); c.stroke();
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
  c.save(); c.translate(animal.x, animal.y); c.rotate(animal.angle); c.globalAlpha = animal.opacity;
  c.scale(orca ? 1.2 : 1, orca ? 1.2 : 1);
  c.fillStyle = orca ? '#456777' : '#628fa3';
  c.beginPath();
  c.moveTo(-21, 2); c.bezierCurveTo(-9, -13, 15, -13, 23, -3);
  c.quadraticCurveTo(orca ? 29 : 34, orca ? 0 : -2, orca ? 25 : 32, 2);
  c.quadraticCurveTo(13, 11, -10, 7, -21, 2); c.fill();
  // 背鳍、胸鳍与尾鳍均为远景轮廓，不使用类似障碍的实心高对比形状。
  c.beginPath(); c.moveTo(-5, -8); c.quadraticCurveTo(-1, -23, 4, -8); c.fill();
  c.beginPath(); c.moveTo(1, 5); c.quadraticCurveTo(-1, 15, -7, 14); c.lineTo(-4, 3); c.fill();
  c.beginPath(); c.moveTo(-18, 1); c.lineTo(-32, -7); c.quadraticCurveTo(-30, 1, -25, 3); c.quadraticCurveTo(-30, 9, -33, 8); c.lineTo(-22, 4); c.fill();
  if (orca) {
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(16, -3, 4.5, 2.2, -0.2, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(7, 4, 10, 2.2, 0, 0, Math.PI * 2); c.fill();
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
  c.save(); c.beginPath(); c.rect(0, layout.sandTop, width, Math.max(0, layout.height - layout.sandTop)); c.clip();
  const drift = reduced ? 0 : distance * 0.035;
  // 低对比度风纹散落在前景沙面，人物脚边留白，落地点由接触阴影标出。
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
