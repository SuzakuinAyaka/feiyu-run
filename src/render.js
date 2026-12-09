import { runPose } from './animation.js';
import { drawSea, drawSand, drawPalms } from './scenery.js';

const frames = [
  { x: 22, y: 40, w: 495, h: 510 },
  { x: 540, y: 40, w: 480, h: 510 },
  { x: 1030, y: 40, w: 490, h: 510 },
  { x: 26, y: 558, w: 490, h: 452 },
  { x: 523, y: 650, w: 510, h: 360 },
  { x: 1090, y: 610, w: 435, h: 405 },
];
// 按实际透明轮廓取帧，统一缩放倍率并对齐脚底，避免生成图的留白差异造成跳动。
const runFrames = [
  { x: 19, y: 85, w: 351, h: 410 },
  { x: 417, y: 83, w: 331, h: 410 },
  { x: 776, y: 82, w: 338, h: 413 },
  { x: 1152, y: 83, w: 340, h: 408 },
  { x: 22, y: 565, w: 349, h: 405 },
  { x: 406, y: 560, w: 342, h: 414 },
  { x: 777, y: 562, w: 342, h: 412 },
  { x: 1154, y: 561, w: 360, h: 394 },
];

export function drawPixelAvatar(canvas, theme = 'dark') {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 48, 56);
  // 入口专用的小像素形象；进入游戏才使用完整动漫角色。
  const pixels = [
    '         aaa        ',
    '        a   a       ',
    '      wwwwwwww      ',
    '     wwhhhhhhww     ',
    '    hhhhhhhhhhh     ',
    '    hhhhhhhhhhhh    ',
    '   hhhsshhsshhhh    ',
    '   hhskssskshhhh    ',
    '   hhssssssshhhh    ',
    '   hhhssmsshhhh     ',
    '   hhhwwwwwhhh      ',
    '  ahhdbwwbdhhh a    ',
    ' aahhdwwwwdhh aaa   ',
    ' aahddwwwwddhaa a   ',
    '  aaddwwwwddaaaa    ',
    '   addwwwwdda       ',
    '    dddddddd        ',
    '    wwwwwwww        ',
    '     ss  ss         ',
    '     kk  kk         ',
  ];
  const colors = theme === 'light'
    ? { a: '#626970', w: '#b8bdc2', h: '#5f6368', s: '#a4a8ad', k: '#30343a', m: '#4b5056', d: '#656b72', b: '#3f444b' }
    : { a: '#777d86', w: '#d3d6da', h: '#999ea6', s: '#c0c3c8', k: '#383b40', m: '#72767e', d: '#767c85', b: '#535962' };
  pixels.forEach((row, y) => [...row].forEach((p, x) => {
    if (colors[p]) { c.fillStyle = colors[p]; c.fillRect(2 + x * 2, 8 + y * 2, 2, 2); }
  }));
}

export class Renderer {
  constructor(canvas, sprite, runSprite) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d', { alpha: false });
    this.sprite = sprite;
    this.runSprite = runSprite;
    this.obstacleSprites = null;
    this.resetScenery();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
  }
  resetScenery() {
    // 独立背景种子；不调用游戏障碍使用的 Math.random，跨帧保持不变。
    const value = globalThis.crypto?.getRandomValues
      ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0]
      : Date.now();
    this.scenerySeed = value % 1000000;
    this.resetEffects();
  }
  resetEffects() {
    this.tracks = [];
    this.dusts = [];
    this.lastDistance = 0;
    this.lastFootDistance = -999;
    this.footSide = 0;
    this.wasAirborne = false;
    this.lastVisualTime = 0;
  }
  resize() {
    const w = innerWidth, h = innerHeight;
    this.width = Math.max(600, w / 1.25);
    this.scale = w / this.width;
    this.height = h / this.scale;
    this.ground = this.height * (h < 500 ? 0.77 : 0.72);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.pixelScale = dpr * this.scale;
    this.obstacleSprites = null;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.c.setTransform(this.pixelScale, 0, 0, this.pixelScale, 0, 0);
    this.c.imageSmoothingEnabled = true;
  }

  getStaticObstacleSprite(kind) {
    if (typeof document === 'undefined' || !this.pixelScale) return null;
    this.obstacleSprites ??= new Map();
    if (this.obstacleSprites.has(kind)) return this.obstacleSprites.get(kind);
    // 礁石与浮木外形完全静态，按当前渲染倍率预光栅化一次（含贴地顺光阴影），每帧直接 drawImage。
    const isLog = kind === 'log';
    const w = isLog ? 66 : 43;
    const h = isLog ? 35 : 49;
    const padLeft = 10, padRight = 16, padTop = 6, padBottom = 10;
    const logicalW = w + padLeft + padRight;
    const logicalH = h + padTop + padBottom;
    const scale = this.pixelScale;
    const off = document.createElement('canvas');
    off.width = Math.ceil(logicalW * scale);
    off.height = Math.ceil(logicalH * scale);
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    this.drawObstacleVector(ctx, { kind, x: padLeft, y: -h, w, h }, padTop + h, 0);
    const entry = { canvas: off, offsetX: -padLeft, offsetY: -padTop, width: logicalW, height: logicalH };
    this.obstacleSprites.set(kind, entry);
    return entry;
  }

  cloud(x, y, size) {
    const c = this.c;
    c.save(); c.translate(x, y); c.scale(size, size);
    c.fillStyle = '#fff';
    c.globalAlpha = 0.82;
    c.beginPath(); c.moveTo(-1.4, 0.13); c.quadraticCurveTo(-1.29, 0.01, -0.95, 0);
    c.quadraticCurveTo(-0.93, -0.22, -0.64, -0.19); c.bezierCurveTo(-0.5, -0.65, 0.02, -0.63, 0.15, -0.25);
    c.quadraticCurveTo(0.48, -0.41, 0.67, -0.09); c.quadraticCurveTo(1.03, -0.1, 1.2, 0.09);
    c.quadraticCurveTo(0.4, 0.19, -1.4, 0.13); c.fill();
    c.fillStyle = '#cbe1da'; c.globalAlpha = 0.5;
    c.beginPath(); c.moveTo(-1.19, 0.12); c.quadraticCurveTo(-0.91, 0.04, -0.52, 0.07);
    c.quadraticCurveTo(-0.22, -0.05, 0.24, 0.05); c.lineTo(0.89, 0.13); c.fill();
    c.restore();
  }

  updateEffects(game, distance, ground) {
    if (!this.tracks) this.resetEffects();
    if (this.reduced) {
      this.tracks.length = 0;
      this.dusts.length = 0;
      return;
    }
    const p = game.player;
    const visualTime = (game.time || 0) + (game.entranceElapsed || 0);
    const airborne = p.y < 0;
    // 重开或返回入口时距离回退，清空上一局的残留脚印与沙尘。
    if (distance < this.lastDistance - 1) {
      this.tracks.length = 0;
      this.dusts.length = 0;
      this.lastFootDistance = distance;
      this.lastDistance = distance;
      this.wasAirborne = airborne;
      this.lastVisualTime = visualTime;
      return;
    }
    const active = game.state === 'entering' || game.state === 'running';
    const dt = active ? Math.max(0, Math.min(0.05, visualTime - this.lastVisualTime)) : 0;
    const speed = game.speed || 330;

    if (active) {
      // 跑动时在大肥鱼身后留下一小串很快淡出的浅脚印，悄悄标出跑道高度。
      if (!airborne && distance - this.lastFootDistance >= 24) {
        this.tracks.push({ worldX: distance + 105, dy: this.footSide ? 2.4 : -0.6 });
        this.footSide ^= 1;
        this.lastFootDistance = distance;
      }
      // 起跳与落地瞬间在脚边扬起轻盈浅沙尘（纯确定性偏移，不消耗游戏随机数）。
      if (!this.wasAirborne && airborne) {
        const takeoff = [
          [-6, -1, -46, -54, 2.5, 0.34],
          [-2, 0, -28, -42, 2.1, 0.30],
          [3, 1, -18, -60, 1.8, 0.32],
          [-9, 1, -60, -32, 2.0, 0.28],
          [6, 0, 12, -38, 1.7, 0.26],
        ];
        for (const [ox, oy, vx, vy, r, life] of takeoff) {
          this.dusts.push({ x: 106 + ox, y: ground + oy, vx, vy, r, age: 0, life });
        }
      } else if (this.wasAirborne && !airborne) {
        const landing = [
          [-10, 1, -64, -36, 2.6, 0.36],
          [-4, 2, -38, -48, 2.2, 0.34],
          [4, 2, 22, -44, 2.1, 0.32],
          [11, 1, 46, -34, 2.4, 0.34],
          [-14, 2, -78, -22, 1.8, 0.28],
          [15, 2, 56, -20, 1.7, 0.28],
        ];
        for (const [ox, oy, vx, vy, r, life] of landing) {
          this.dusts.push({ x: 108 + ox, y: ground + oy, vx, vy, r, age: 0, life });
        }
      }
      if (dt > 0) {
        for (let i = this.dusts.length - 1; i >= 0; i--) {
          const d = this.dusts[i];
          d.age += dt;
          if (d.age >= d.life) { this.dusts.splice(i, 1); continue; }
          d.x += (d.vx - speed * 0.42) * dt;
          d.y += d.vy * dt;
          d.vy += 155 * dt;
        }
      }
      while (this.tracks.length && 105 - (this.tracks[0].worldX - distance) > 96) this.tracks.shift();
    }

    this.lastDistance = distance;
    this.wasAirborne = airborne;
    this.lastVisualTime = visualTime;
  }

  drawTracks(ground, distance) {
    if (!this.tracks?.length || this.reduced) return;
    const c = this.c;
    c.save();
    // 仅在角色脚后短短距离内留下一两枚轻柔月牙沙窝，迅速随细沙抹平，避免拉成长条虚线感。
    for (const track of this.tracks) {
      const sx = track.worldX - distance;
      const behind = 105 - sx;
      if (behind < 6 || behind > 96) continue;
      const fade = Math.max(0, 1 - behind / 96);
      const alpha = fade * fade * fade;
      const y = ground + 2.4 + track.dy;
      c.fillStyle = `rgba(154, 118, 70, ${(0.22 * alpha).toFixed(3)})`;
      c.beginPath();
      c.moveTo(sx - 4.2, y + 0.2);
      c.quadraticCurveTo(sx - 0.6, y - 1.5, sx + 3.8, y + 0.1);
      c.quadraticCurveTo(sx + 0.2, y + 1.4, sx - 4.2, y + 0.2);
      c.closePath();
      c.fill();
      c.fillStyle = `rgba(255, 249, 232, ${(0.34 * alpha).toFixed(3)})`;
      c.beginPath();
      c.moveTo(sx - 3.2, y + 1.1);
      c.quadraticCurveTo(sx + 0.4, y + 2.2, sx + 3.6, y + 0.8);
      c.quadraticCurveTo(sx + 0.2, y + 1.3, sx - 3.2, y + 1.1);
      c.closePath();
      c.fill();
    }
    c.restore();
  }

  drawDusts() {
    if (!this.dusts?.length || this.reduced) return;
    const c = this.c;
    c.save();
    for (const d of this.dusts) {
      const progress = Math.min(1, d.age / d.life);
      const alpha = (1 - progress) * (1 - progress) * 0.74;
      const radius = d.r * (0.9 + progress * 0.8);
      c.globalAlpha = alpha;
      c.fillStyle = '#f7e6c4';
      c.beginPath(); c.arc(d.x, d.y, radius, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(172, 134, 84, 0.48)';
      c.lineWidth = 0.75;
      c.stroke();
    }
    c.restore();
  }

  draw(game) {
    const c = this.c, w = this.width, h = this.height, ground = this.ground;
    // 入场跑动只用于绘制，接续到正式跑酷；不计入得分或推进障碍生成时间。
    const distance = game.distance + (game.entranceElapsed || 0) * 330;
    // 远景太阳先绘制，随后云层覆盖它的重叠部分。
    const scenery = drawSea(c, w, h, ground, distance, game.time, this.reduced, this.scenerySeed);
    const drift = this.reduced ? 0 : distance * 0.045;
    [0.22, 0.61, 0.91].forEach((f, i) => {
      const span = w + 260;
      const x = ((w * f + 125 - drift * (0.7 + i * 0.2)) % span + span) % span - 125;
      this.cloud(x, scenery.seaTop * [0.64, 0.28, 0.46][i], Math.min(42 + i * 9, scenery.seaTop * 0.24));
    });
    // 椰树扎根在跑道后方的干沙上，角色和障碍最后绘制。
    drawPalms(c, scenery);
    drawSand(c, scenery, w, distance, this.reduced);
    this.updateEffects(game, distance, ground);
    this.drawTracks(ground, distance);
    for (const obstacle of game.obstacles) {
      this.obstacle(obstacle, ground, game.time);
      if (obstacle.leadGap && obstacle.x + obstacle.w > w && obstacle.x - obstacle.leadGap <= 130 + game.speed * 0.6) {
        this.drawPairPreview(obstacle, ground);
      }
    }
    const p = game.player;
    const shadow = Math.max(0.35, 1 + p.y / 160);
    // 统一左上光源的顺光双层接触阴影：外圈柔和扩散、内圈紧贴脚底。
    const shadowX = 109 + (1 - shadow) * 6;
    c.fillStyle = `rgba(114, 92, 60, ${(0.2 * shadow).toFixed(3)})`;
    c.beginPath(); c.ellipse(shadowX, ground + 2.6, 29 * shadow, 4.5 * shadow, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = `rgba(82, 65, 42, ${(0.27 * shadow * shadow).toFixed(3)})`;
    c.beginPath(); c.ellipse(shadowX - 1.5, ground + 2.2, 18.5 * shadow, 2.6 * shadow, 0, 0, Math.PI * 2); c.fill();
    const index = game.state === 'over' ? 5 : p.y < 0 ? 3 : p.ducking ? 4 : -1;
    const pose = runPose(distance, this.reduced);
    const frame = index >= 0 ? frames[index] : runFrames[pose.frame];
    const height = index < 0 ? frame.h / 4.1 : index === 4 ? 58 : index === 5 ? 78 : 102;
    const width = frame.w / frame.h * height;
    // 碰撞只覆盖前方身体，飘动头发与尾巴不造成惩罚。
    c.save();
    c.translate(116, ground + p.y + 2 + (index < 0 ? pose.bob : 0));
    if (index < 0) c.rotate(pose.lean);
    c.drawImage(index < 0 ? this.runSprite : this.sprite, frame.x, frame.y, frame.w, frame.h, 132 - width - 116, -height, width, height);
    c.restore();
    this.drawDusts();
  }

  // 第二个障碍尚未完整入画时，在右缘用小票签预告，保持跑道上的物体距离可直接判断。
  drawPairPreview(o, ground) {
    const c = this.c;
    c.save();
    const zoom = Math.max(1, 0.85 / this.scale);
    c.translate(this.width - 66 * zoom, ground - 112 - 35 * zoom);
    c.scale(zoom, zoom);
    c.fillStyle = '#fff5dd'; c.strokeStyle = '#426577'; c.lineWidth = 1.8;
    c.beginPath(); c.moveTo(1, 1); c.lineTo(46, 1); c.lineTo(57, 18);
    c.lineTo(46, 35); c.lineTo(1, 35); c.closePath(); c.fill(); c.stroke();
    c.translate(8, (36 - 0.66 * o.h) / 2); c.scale(0.66, 0.66);
    this.drawObstacleVector(c, { ...o, x: 0, y: -o.h }, o.h, 0);
    c.restore();
  }

  obstacle(o, ground, time) {
    if (o.kind !== 'gull') {
      const sprite = this.getStaticObstacleSprite(o.kind);
      if (sprite) {
        this.c.drawImage(sprite.canvas, o.x + sprite.offsetX, ground + o.y + sprite.offsetY, sprite.width, sprite.height);
        return;
      }
    }
    this.drawObstacleVector(this.c, o, ground, time);
  }

  drawObstacleVector(c, o, ground, time) {
    const x = o.x, y = ground + o.y;
    const flap = Math.sin(time * 11.5);
    if (o.kind === 'gull') {
      // 海鸥正下方沙地的淡淡椭圆投影，帮助直观判断飞行位置与时机。
      c.fillStyle = 'rgba(114, 92, 60, 0.13)';
      c.beginPath(); c.ellipse(x + 27, ground + 2.2, 17.5 - flap * 2.2, 2.7, 0, 0, Math.PI * 2); c.fill();
    } else {
      // 地面障碍顺光双层贴地阴影（左上受光、右下拖影），内层紧咬物体底缘杜绝悬空感。
      const cx = x + o.w * 0.5;
      const isLog = o.kind === 'log';
      c.fillStyle = 'rgba(116, 90, 56, 0.24)';
      c.beginPath(); c.ellipse(cx + 4.8, ground + (isLog ? 1.4 : 1.7), o.w * 0.54, isLog ? 4.0 : 4.2, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(76, 56, 32, 0.36)';
      c.beginPath(); c.ellipse(cx + 1.4, ground + (isLog ? 0.2 : 0.6), o.w * 0.48, isLog ? 2.6 : 2.5, 0, 0, Math.PI * 2); c.fill();
    }
    c.save(); c.translate(x, y); c.lineJoin = 'round'; c.lineCap = 'round';
    if (o.kind === 'rock') {
      // 海边多面体礁石：左上受光、右下背光，岩脚稳稳落入沙面并配左下小伴生岩。
      c.fillStyle = '#5a7e91';
      c.beginPath();
      c.moveTo(2, 49.4); c.lineTo(4.5, 23); c.lineTo(13, 8.5); c.lineTo(20.5, 1.5);
      c.lineTo(31.5, 9.5); c.lineTo(39, 25); c.lineTo(41.5, 49.4);
      c.quadraticCurveTo(22, 50.1, 2, 49.4); c.closePath();
      c.fill();
      // 右下背光深面。
      c.fillStyle = '#416274';
      c.beginPath();
      c.moveTo(20.5, 1.5); c.lineTo(31.5, 9.5); c.lineTo(39, 25); c.lineTo(41.5, 49.4);
      c.lineTo(23.5, 49.7); c.lineTo(25, 28); c.lineTo(20.5, 16); c.closePath();
      c.fill();
      // 左上受光切面与顶棱亮面。
      c.fillStyle = '#8db0c0';
      c.beginPath();
      c.moveTo(2, 49.4); c.lineTo(4.5, 23); c.lineTo(13, 8.5); c.lineTo(20.5, 1.5);
      c.lineTo(20.5, 16); c.lineTo(15, 29); c.lineTo(17, 49.6); c.closePath();
      c.fill();
      c.fillStyle = '#b4cdd7';
      c.beginPath();
      c.moveTo(13, 8.5); c.lineTo(20.5, 1.5); c.lineTo(25.5, 9.5); c.lineTo(18.5, 14.5); c.closePath();
      c.fill();
      // 石面细裂缝。
      c.strokeStyle = 'rgba(44, 68, 82, 0.55)'; c.lineWidth = 1.1;
      c.beginPath();
      c.moveTo(20.5, 16); c.lineTo(25, 28); c.lineTo(22.5, 39);
      c.moveTo(14.5, 26); c.lineTo(10, 34);
      c.stroke();
      // 主岩极细柔和勾边。
      c.strokeStyle = '#365262'; c.lineWidth = 1.35;
      c.beginPath();
      c.moveTo(2, 49.4); c.lineTo(4.5, 23); c.lineTo(13, 8.5); c.lineTo(20.5, 1.5);
      c.lineTo(31.5, 9.5); c.lineTo(39, 25); c.lineTo(41.5, 49.4);
      c.quadraticCurveTo(22, 50.1, 2, 49.4); c.closePath();
      c.stroke();
      // 左下伴生小礁石。
      c.fillStyle = '#688c9e';
      c.beginPath();
      c.moveTo(-1, 49.3); c.lineTo(1.5, 38.8); c.lineTo(7, 35.8); c.lineTo(12.5, 41.2); c.lineTo(13.5, 49.5);
      c.quadraticCurveTo(6.2, 49.9, -1, 49.3); c.closePath();
      c.fill();
      c.fillStyle = '#9bbbc9';
      c.beginPath();
      c.moveTo(-1, 49.3); c.lineTo(1.5, 38.8); c.lineTo(7, 35.8); c.lineTo(6.5, 49.6); c.closePath();
      c.fill();
      c.strokeStyle = '#365262'; c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(-1, 49.3); c.lineTo(1.5, 38.8); c.lineTo(7, 35.8); c.lineTo(12.5, 41.2); c.lineTo(13.5, 49.5);
      c.quadraticCurveTo(6.2, 49.9, -1, 49.3); c.closePath();
      c.stroke();
      // 紧贴岩底的压沙闭塞暗缝 + 仅在左右脚角融于光影的轻柔聚沙，绝不切断接触阴影。
      c.strokeStyle = 'rgba(66, 48, 28, 0.44)'; c.lineWidth = 1.8;
      c.beginPath();
      c.moveTo(-0.5, 49.6); c.quadraticCurveTo(20.5, 50.5, 41.4, 49.6);
      c.stroke();
      c.fillStyle = '#ebd3a6';
      c.beginPath();
      c.moveTo(-3.4, 50.4); c.quadraticCurveTo(0.8, 48.0, 7.2, 49.7);
      c.quadraticCurveTo(2.2, 50.7, -3.4, 50.4); c.fill();
      c.fillStyle = '#cfa977';
      c.beginPath();
      c.moveTo(35.2, 49.8); c.quadraticCurveTo(40.6, 48.1, 44.2, 50.4);
      c.quadraticCurveTo(40.0, 51.0, 35.2, 49.8); c.fill();
    } else if (o.kind === 'log') {
      // 顶部自然小断枝（完全位于碰撞盒顶部范围之内）。
      c.fillStyle = '#8b654d';
      c.beginPath();
      c.moveTo(19, 8.2); c.lineTo(22.5, 3.0); c.lineTo(27.5, 4.0); c.lineTo(26, 8.2); c.closePath();
      c.fill();
      c.fillStyle = '#e0bc8f';
      c.beginPath(); c.ellipse(25, 3.5, 2.7, 1.2, 0.2, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#533b2d'; c.lineWidth = 1.2;
      c.beginPath(); c.moveTo(19, 8.2); c.lineTo(22.5, 3.0); c.lineTo(27.5, 4.0); c.lineTo(26, 8.2); c.stroke();

      // 圆柱木身：底缘扎实落至 y=34.5 紧贴沙滩，右侧截面完整落在 x=64（<=66）绝不截断。
      c.fillStyle = '#9c745a';
      c.beginPath();
      c.moveTo(55.5, 6.8);
      c.lineTo(10.5, 6.8);
      c.bezierCurveTo(3.2, 6.8, 1.5, 13.0, 1.5, 20.6);
      c.bezierCurveTo(1.5, 28.2, 3.2, 34.5, 10.5, 34.5);
      c.lineTo(55.5, 34.5);
      c.closePath();
      c.fill();

      // 顶部受光浅木皮与底部背光深木皮。
      c.fillStyle = '#be987b';
      c.beginPath();
      c.moveTo(55.5, 6.8);
      c.lineTo(10.5, 6.8);
      c.bezierCurveTo(4.8, 6.8, 3, 10.4, 2.4, 14.3);
      c.quadraticCurveTo(28, 13.3, 52, 14.5);
      c.lineTo(55.5, 6.8);
      c.closePath();
      c.fill();

      c.fillStyle = '#7a5945';
      c.beginPath();
      c.moveTo(55.5, 34.5);
      c.lineTo(10.5, 34.5);
      c.bezierCurveTo(4.8, 34.5, 3, 30.7, 2.4, 26.9);
      c.quadraticCurveTo(28, 27.7, 52, 26.5);
      c.lineTo(55.5, 34.5);
      c.closePath();
      c.fill();

      // 树皮纹路与小木节疤痕。
      c.strokeStyle = '#624535'; c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(8, 14.1); c.quadraticCurveTo(21, 12.3, 34, 14.4); c.quadraticCurveTo(41, 15.4, 46, 14.3);
      c.moveTo(6.5, 24.7); c.quadraticCurveTo(17, 26.3, 28, 24.3); c.quadraticCurveTo(36, 22.9, 44.5, 24.9);
      c.moveTo(14, 29.9); c.quadraticCurveTo(26, 30.9, 39, 29.5);
      c.stroke();
      c.fillStyle = '#6c4d3b';
      c.beginPath(); c.ellipse(26, 19.6, 4.4, 2.3, -0.06, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#b48d6f'; c.lineWidth = 0.9;
      c.beginPath(); c.ellipse(26, 19.6, 2.3, 1.1, -0.06, 0, Math.PI * 2); c.stroke();

      // 木身极细柔和勾边。
      c.strokeStyle = '#533b2d'; c.lineWidth = 1.35;
      c.beginPath();
      c.moveTo(55.5, 6.8); c.lineTo(10.5, 6.8);
      c.bezierCurveTo(3.2, 6.8, 1.5, 13.0, 1.5, 20.6);
      c.bezierCurveTo(1.5, 28.2, 3.2, 34.5, 10.5, 34.5);
      c.lineTo(55.5, 34.5);
      c.stroke();

      // 右侧完整露出的年轮断面（中心 x=55.5，底缘紧接 y=34.5）。
      c.fillStyle = '#73533f';
      c.beginPath(); c.ellipse(55.5, 20.65, 8.5, 13.85, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#e2bf92';
      c.beginPath(); c.ellipse(55.5, 20.65, 7.1, 12.0, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#eed5b0';
      c.beginPath(); c.ellipse(55.2, 20.35, 4.6, 8.0, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#b38a5f'; c.lineWidth = 1.05;
      c.beginPath(); c.ellipse(55.3, 20.55, 5.4, 9.3, 0, 0.3, Math.PI * 1.85); c.stroke();
      c.beginPath(); c.ellipse(55.2, 20.45, 2.6, 4.5, 0, -0.5, Math.PI * 1.45); c.stroke();
      // 中心细干裂纹。
      c.strokeStyle = '#7c5942'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(55.2, 20.55); c.lineTo(58.4, 27.2); c.stroke();
      c.strokeStyle = '#533b2d'; c.lineWidth = 1.35;
      c.beginPath(); c.ellipse(55.5, 20.65, 8.5, 13.85, 0, 0, Math.PI * 2); c.stroke();

      // 紧贴木底的压沙闭塞暗缝 + 仅在两端圆角融于光影的轻柔聚沙，消除亮缝悬空感。
      c.strokeStyle = 'rgba(66, 47, 27, 0.48)'; c.lineWidth = 2.0;
      c.beginPath();
      c.moveTo(8.5, 34.7); c.quadraticCurveTo(33, 35.4, 56.5, 34.7);
      c.stroke();
      c.fillStyle = '#ebd3a6';
      c.beginPath();
      c.moveTo(1.2, 35.2); c.quadraticCurveTo(5.6, 33.1, 12.2, 34.9);
      c.quadraticCurveTo(6.4, 35.8, 1.2, 35.2); c.fill();
      c.fillStyle = '#d2b282';
      c.beginPath();
      c.moveTo(53.4, 34.9); c.quadraticCurveTo(59.4, 33.3, 64.2, 35.3);
      c.quadraticCurveTo(59.2, 36.0, 53.4, 34.9); c.fill();
    } else {
      // 精致扁平插画海鸥：嘴朝左迎面飞来，白肚灰背黑翼尖，自然舒展扇翅。
      const bob = -flap * 1.5;
      const farTipY = -2.2 - flap * 8.2;
      const nearTipY = -0.5 - flap * 10.2;
      c.translate(0, bob);

      // 远侧后翼。
      c.fillStyle = '#9bb6c4';
      c.beginPath();
      c.moveTo(21, 10.5);
      c.quadraticCurveTo(26.5, 2.2 - flap * 5.0, 36.5, farTipY);
      c.quadraticCurveTo(32.5, farTipY + 5.4, 27.5, 11.8);
      c.closePath();
      c.fill();
      c.fillStyle = '#3a5261';
      c.beginPath();
      c.moveTo(31.8, farTipY + 3.4);
      c.quadraticCurveTo(34.5, farTipY + 0.8, 36.5, farTipY);
      c.quadraticCurveTo(34.6, farTipY + 4.4, 31.4, farTipY + 5.6);
      c.closePath();
      c.fill();
      c.strokeStyle = '#3d5768'; c.lineWidth = 1.15;
      c.beginPath();
      c.moveTo(21, 10.5); c.quadraticCurveTo(26.5, 2.2 - flap * 5.0, 36.5, farTipY);
      c.quadraticCurveTo(32.5, farTipY + 5.4, 27.5, 11.8);
      c.stroke();

      // 尾羽与饱满流线机身（头朝左，尾朝右）。
      c.fillStyle = '#fcfdff';
      c.beginPath();
      c.moveTo(9.5, 11.2);
      c.bezierCurveTo(10.5, 6.8, 16.5, 6.2, 22, 8.6);
      c.bezierCurveTo(29, 9.2, 37, 10.2, 46.5, 11.8);
      c.lineTo(43.5, 15.8);
      c.bezierCurveTo(36, 16.6, 26, 18.8, 17, 17.6);
      c.bezierCurveTo(11.5, 16.8, 8.6, 14.2, 9.5, 11.2);
      c.closePath();
      c.fill();

      // 机身下部海面柔和反光阴影与灰蓝背羽。
      c.fillStyle = '#d3e4ec';
      c.beginPath();
      c.moveTo(11.2, 14.8);
      c.bezierCurveTo(17.5, 17.8, 28, 17.8, 39.5, 15.4);
      c.quadraticCurveTo(27.5, 15.6, 15.5, 14.5);
      c.closePath();
      c.fill();
      c.fillStyle = '#8faebc';
      c.beginPath();
      c.moveTo(17.5, 8.2);
      c.bezierCurveTo(25.5, 8.4, 33.5, 9.8, 40.5, 11.6);
      c.quadraticCurveTo(31.5, 12.8, 21.5, 11.8);
      c.closePath();
      c.fill();
      c.strokeStyle = '#3d5768'; c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(9.5, 11.2);
      c.bezierCurveTo(10.5, 6.8, 16.5, 6.2, 22, 8.6);
      c.bezierCurveTo(29, 9.2, 37, 10.2, 46.5, 11.8);
      c.lineTo(43.5, 15.8);
      c.bezierCurveTo(36, 16.6, 26, 18.8, 17, 17.6);
      c.bezierCurveTo(11.5, 16.8, 8.6, 14.2, 9.5, 11.2);
      c.stroke();

      // 朝左的橙黄尖喙。
      c.fillStyle = '#eba43b';
      c.beginPath();
      c.moveTo(10, 10.6); c.quadraticCurveTo(5.2, 11.2, 1.4, 13.1); c.lineTo(9.8, 13.6); c.closePath();
      c.fill();
      c.fillStyle = '#cf8324';
      c.beginPath();
      c.moveTo(1.4, 13.1); c.lineTo(9.8, 13.6); c.lineTo(9.4, 14.7); c.quadraticCurveTo(4.8, 14.2, 1.4, 13.1);
      c.fill();
      c.strokeStyle = '#754c1a'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(10, 10.6); c.quadraticCurveTo(5.2, 11.2, 1.4, 13.1); c.quadraticCurveTo(4.8, 14.2, 9.4, 14.7); c.stroke();

      // 清亮小圆眼与眼神光。
      c.fillStyle = '#1f3948';
      c.beginPath(); c.arc(13.2, 10.6, 1.45, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#f8fdff';
      c.beginPath(); c.arc(12.7, 10.1, 0.5, 0, Math.PI * 2); c.fill();

      // 近侧前翼（流畅弓起或下掠，配标志性深海炭灰翼尖）。
      c.fillStyle = '#bdd4df';
      c.beginPath();
      c.moveTo(19, 12.4);
      c.bezierCurveTo(24.5, 4.8 - flap * 6.2, 34, nearTipY + 1.4, 45.5, nearTipY);
      c.bezierCurveTo(38.5, nearTipY + 7.2, 31.5, 12.8 - flap * 2.5, 23.5, 14.8);
      c.closePath();
      c.fill();
      c.fillStyle = '#324856';
      c.beginPath();
      c.moveTo(37.2, nearTipY + 2.6);
      c.quadraticCurveTo(41.5, nearTipY + 0.5, 45.5, nearTipY);
      c.quadraticCurveTo(41.8, nearTipY + 5.2, 35.8, nearTipY + 6.4);
      c.closePath();
      c.fill();
      c.strokeStyle = '#3d5768'; c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(19, 12.4);
      c.bezierCurveTo(24.5, 4.8 - flap * 6.2, 34, nearTipY + 1.4, 45.5, nearTipY);
      c.bezierCurveTo(38.5, nearTipY + 7.2, 31.5, 12.8 - flap * 2.5, 23.5, 14.8);
      c.stroke();
    }
    c.restore();
  }
}
