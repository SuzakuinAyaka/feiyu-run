import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneryLayout, seaVisitor, drawPalms, seaWaves, skyFlocks, seaSplashes, tideState, shoreBounds, horizonIslands } from '../src/scenery.js';
import { Runner } from '../src/engine.js';
import { Renderer } from '../src/render.js';

test('离岸小岛与沿岸地标同速轮换，长跑途中持续有海岸轮廓', () => {
  for (const width of [600, 1152, 2400]) {
    const spacing = Math.min(550, width * 0.55);
    const start = horizonIslands(width, 0, false, 123);
    const next = horizonIslands(width, 1, false, 123);
    for (const island of start.filter(o => o.x >= 0 && o.x <= width)) {
      const shifted = next.find(o => o.index === island.index);
      assert.ok(Math.abs(island.x - shifted.x - spacing / 60) < 1e-9);
    }
    for (let elapsed = 0; elapsed <= 1000000; elapsed += 3200) {
      const visible = horizonIslands(width, elapsed, false, 123).filter(o => o.x >= 0 && o.x <= width);
      assert.ok(visible.length >= 1);
    }
    assert.deepEqual(horizonIslands(width, 500000, true, 123), start);
    assert.ok(!horizonIslands(width, 1000000, false, 123).some(o => o.index === 0));
  }
});

test('太阳、云层和沿岸地标从远至近绘制，云朵不会盖住灯塔', () => {
  const fills = [];
  const c = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => key in target ? target[key] : () => { if (key === 'fill') fills.push(target.fillStyle); },
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const r = Object.assign(Object.create(Renderer.prototype), { c, width: 1200, height: 720, ground: 520, reduced: false, scenerySeed: 123 });
  r.draw({ state: 'running', time: 0, distance: 0, player: { y: 0, ducking: false }, obstacles: [] });
  const sun = fills.indexOf('#f1dba4'), cloud = fills.indexOf('#fff'), cape = fills.indexOf('#b5cec5');
  assert.ok(sun >= 0 && cloud > sun && cape > cloud, `绘制次序：太阳 ${sun}、云层 ${cloud}、岬角 ${cape}`);
});

test('窄屏在第一次动作前预告屏外障碍，第二个障碍入画就收起票签', () => {
  const c = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => key in target ? target[key] : () => {},
  });
  const r = Object.assign(Object.create(Renderer.prototype), { c, width: 600, height: 720, ground: 520, reduced: true, scenerySeed: 0 });
  const g = new Runner(); g.start(); g.speed = 640;
  const second = { kind: 'gull', w: 48, h: 22, y: -78, leadGap: 640 };
  g.obstacles = [second];
  const previews = [];
  r.drawPairPreview = obstacle => previews.push(obstacle.kind);
  for (const [x, expected] of [[1180, 0], [950, 1], [553, 2], [552, 2]]) {
    second.x = x; r.draw(g); assert.equal(previews.length, expected);
  }
  assert.deepEqual(previews, ['gull', 'gull']);
});

test('沙滩小物位于跑道下方，椰树从沙地表面向上生长', () => {
  for (const [width, height] of [[1200, 720], [600, 1300], [900, 320]]) {
    const ground = height * 0.72;
    const layout = sceneryLayout(width, height, ground);
    assert.ok(layout.beachItems.every((item) => item.y - item.radius >= ground + 48));
    assert.ok(layout.palms.length > 0);
    // 根脚及其覆沙在跑道后方，树冠朝上，整棵树不会被前景沙面切断。
    assert.ok(layout.palms.every((p) => p.y > ground - 18 && p.y + p.h * 0.053 < ground && p.y - p.h < p.y));
  }
});
test('海边四件套使用独立种子分布，含自然海岸配色且同一种子跨帧保持稳定', () => {
  const a = sceneryLayout(1200, 720, 520, 0, false, 123);
  const b = sceneryLayout(1200, 720, 520, 0, false, 456);
  assert.deepEqual(a.beachItems, sceneryLayout(1200, 720, 520, 0, false, 123).beachItems);
  assert.notDeepEqual(a.beachItems, b.beachItems);
  assert.deepEqual(new Set(a.beachItems.map((item) => item.kind)), new Set(['starfish', 'shell', 'conch', 'pebble']));
  assert.ok(a.beachItems.every((item) => item.opacity >= 0.35 && item.opacity <= 0.62));
  assert.ok(new Set(a.beachItems.map((item) => item.color)).size >= 4);
  assert.ok(a.beachItems.every((item) => /^#[0-9a-f]{6}$/.test(item.color) && /^#[0-9a-f]{6}$/.test(item.stroke) && /^#[0-9a-f]{6}$/.test(item.highlight)));
  // 不再出现突兀的紫色小物，且前景沙丘与小物共享统一中慢滚动速度。
  assert.ok(a.beachItems.every((item) => item.color !== '#ad97c1'));
  assert.ok(a.foregroundSpeed > 0.15 && a.foregroundSpeed < 0.35);
  assert.deepEqual(a.beachItems, sceneryLayout(1200, 720, 520, 500, false, 123).beachItems);
  assert.deepEqual(a.palms, b.palms);
});
test('慢呼吸拍岸潮汐始终停在跑道后方，减少动态效果时定格', () => {
  const low = tideState(0, false);
  const high = tideState(1.65, false);
  assert.ok(high.advance > low.advance);
  assert.ok(low.glintOpacity > high.glintOpacity);
  assert.deepEqual(tideState(0, true), tideState(3.2, true));
  for (const [ground, depth] of [[520, 197], [935, 355], [230, 165], [180, 90]]) {
    for (let time = 0; time < 7; time += 0.5) {
      const bounds = shoreBounds(ground, depth, time, false);
      assert.ok(bounds.maxFoamY < ground - 10, `浪尖 ${bounds.maxFoamY} 必须停在跑道 ${ground} 后方`);
      assert.ok(bounds.maxWetSandY < ground - 5, `湿沙边 ${bounds.maxWetSandY} 必须停在跑道 ${ground} 后方`);
    }
  }
});
test('椰树始终以固定透明度绘制，不因玩家或障碍接近消失', () => {
  const draw = (foreground) => {
    const operations = [];
    const context = new Proxy({}, {
      get: (_, key) => (...args) => operations.push([key, ...args]),
      set: (_, key, value) => { operations.push([key, value]); return true; },
    });
    drawPalms(context, { palms: [{ x: 400, y: 520, h: 100 }] }, foreground);
    return operations;
  };
  const baseline = draw([]);
  assert.ok(baseline.length > 0);
  assert.deepEqual(draw([{ x: 400, w: 43 }]), baseline);
  assert.deepEqual(draw([{ x: 30, w: 500 }]), baseline);
});
test('椰树锚定世界坐标，随前进距离向后移动且相邻间距更大', () => {
  const a = sceneryLayout(2800, 720, 520, 0);
  const b = sceneryLayout(2800, 720, 520, 100);
  const tree = a.palms.find((p) => p.x > 200);
  const moved = b.palms.find((p) => p.id === tree.id);
  assert.ok(moved.x < tree.x);
  assert.equal(moved.worldX, tree.worldX);
  assert.ok(Math.abs(tree.x - moved.x - 18) < 1e-8);
  assert.ok(a.palms.slice(1).every((p, i) => p.worldX - a.palms[i].worldX >= 1200));
});
test('椰树离屏后才补入新树，同一世界位置可重现，减少动态效果时固定', () => {
  const a = sceneryLayout(600, 1300, 936, 8000);
  const b = sceneryLayout(600, 1300, 936, 8000);
  assert.deepEqual(a.palms, b.palms);
  assert.deepEqual(sceneryLayout(600, 1300, 936, 8000, true).palms, sceneryLayout(600, 1300, 936, 0, true).palms);
  assert.ok(a.palms.every((p) => p.x >= -180 && p.x <= 780));
});
test('海豚与虎鲸低频出现、缓慢移动且远离玩家与障碍判断带', () => {
  assert.equal(seaVisitor(0, 1200, 520), null);
  assert.equal(seaVisitor(8, 1200, 520), null);
  const dolphin = seaVisitor(13, 1200, 520), orca = seaVisitor(47, 1200, 520);
  assert.equal(dolphin.kind, 'dolphin'); assert.equal(orca.kind, 'orca');
  assert.ok(dolphin.x > 260 && dolphin.y + 18 < 520 - 120);
  assert.ok(Math.abs(seaVisitor(14, 1200, 520).x - dolphin.x) < 25);
  assert.equal(seaVisitor(27, 1200, 520), null);
  assert.equal(seaVisitor(13, 1200, 520, true), null);
});
test('海浪仅位于远海，低幅度移动且减少动态效果时保持静态', () => {
  for (const width of [600, 1200, 2400]) {
    const waves = seaWaves(width, 520, 0);
    assert.ok(waves.length > 4);
    assert.ok(waves.every((wave) => wave.y + wave.amplitude < 520 - 128 && wave.amplitude <= 3));
    assert.notDeepEqual(waves, seaWaves(width, 520, 1));
    assert.deepEqual(seaWaves(width, 520, 10, true), seaWaves(width, 520, 0, true));
  }
});

test('每 68 秒保留一次海豚，虎鲸增加为两次且保持清晰远景透明度与安全距离', () => {
  const starts = [];
  let last = null;
  for (let time = 10; time < 146; time++) {
    const animal = seaVisitor(time, 1200, 520);
    if (animal && animal.kind !== last) starts.push([time, animal.kind]);
    last = animal?.kind ?? null;
    if (animal) {
      assert.ok(animal.opacity <= 0.55 && animal.y + 18 < 520 - 120);
      assert.equal(seaVisitor(time, 1200, 520, true), null);
    }
  }
  assert.ok(seaVisitor(13, 1200, 520).opacity >= 0.45 && seaVisitor(13, 1200, 520).opacity <= 0.55);
  assert.ok(seaVisitor(47.5, 1200, 520).opacity >= 0.45 && seaVisitor(47.5, 1200, 520).opacity <= 0.55);
  assert.deepEqual(starts.filter(([, kind]) => kind === 'dolphin').map(([time]) => time), [10, 78]);
  assert.deepEqual(starts.filter(([, kind]) => kind === 'orca').map(([time]) => time), [44, 66, 112, 134]);
});

test('虎鲸出水与入水各触发一次水花，入水余波在虎鲸消失后继续消散', () => {
  for (const start of [44, 66, 112, 134]) {
    assert.equal(seaSplashes(start - 0.1, 1200, 520).length, 0);
    const launch = seaSplashes(start + 0.4, 1200, 520);
    const landing = seaSplashes(start + 7.1, 1200, 520);
    assert.equal(launch.length, 1); assert.equal(launch[0].kind, 'launch');
    assert.equal(landing.length, 1); assert.equal(landing[0].kind, 'landing');
    assert.ok(landing[0].x > launch[0].x);
    assert.equal(seaVisitor(start + 7.1, 1200, 520), null);
    assert.deepEqual(seaSplashes(start + 3, 1200, 520), []);
    assert.deepEqual(seaSplashes(start + 8.1, 1200, 520), []);
  }

});

test('水花只在远海，随时间扩散且减少动态效果时不绘制', () => {
  for (const width of [600, 1200]) {
    const a = seaSplashes(44.3, width, 520)[0], b = seaSplashes(44.6, width, 520)[0];
    assert.equal(a.x, b.x); assert.ok(b.radius > a.radius);
    for (let time = 44; time < 52.1; time += 0.1) {
      for (const splash of seaSplashes(time, width, 520)) {
        assert.ok(splash.opacity >= 0 && splash.opacity <= 0.41);
        assert.ok(splash.y + 4 < 520 - 128);
        assert.ok(splash.drops.every((drop) => drop.y + drop.radius < 520 - 128));
      }
      assert.deepEqual(seaSplashes(time, width, 520, true), []);
    }
    assert.deepEqual(seaSplashes(44.3, width, 520)[0], a);
  }
});

test('出入水掀起双侧浪峰，入水浪更高，随后向外扩散并落回海面', () => {
  const launch = seaSplashes(44.65, 1200, 520)[0];
  const landing = seaSplashes(51.3, 1200, 520)[0];
  assert.ok(launch.wave.height >= 18 && landing.wave.height >= 24);
  const early = seaSplashes(44.2, 1200, 520)[0], late = seaSplashes(45.2, 1200, 520)[0];
  assert.ok(late.wave.width > early.wave.width);
  assert.ok(late.wave.height < launch.wave.height);
  for (let time = 44; time < 52.1; time += 0.1) {
    for (const splash of seaSplashes(time, 1200, 520)) {
      assert.ok(splash.wave.opacity >= 0 && splash.wave.opacity <= 0.51);
      assert.ok(splash.y + 4 < 520 - 128 && splash.wave.height <= 26);
    }
  }
});

test('海豚也有出入水卷浪，尺寸与水滴少于虎鲸，余波独立消散', () => {
  for (const offset of [0, 68]) {
    for (const [dolphinTime, orcaTime, kind] of [[10.65, 44.65, 'launch'], [16.3, 51.3, 'landing']]) {
      const dolphin = seaSplashes(dolphinTime + offset, 1200, 520)[0];
      const orca = seaSplashes(orcaTime + offset, 1200, 520)[0];
      assert.equal(dolphin.animal, 'dolphin'); assert.equal(dolphin.kind, kind);
      assert.ok(dolphin.wave.height < orca.wave.height * 0.7);
      assert.ok(dolphin.wave.width < orca.wave.width * 0.7);
      assert.ok(dolphin.drops.length < orca.drops.length);
      assert.ok(dolphin.radius < orca.radius);
    }
    assert.equal(seaVisitor(16.3 + offset, 1200, 520), null);
    assert.deepEqual(seaSplashes(13 + offset, 1200, 520), []);
    assert.deepEqual(seaSplashes(17.1 + offset, 1200, 520), []);
    assert.deepEqual(seaSplashes(10.65 + offset, 1200, 520, true), []);
  }
});
test('海鸥群的数量、速度与间隔由独立种子确定，跨帧匀速向左且不渐隐', () => {
  const a = skyFlocks(1200, 520, 20, 123), b = skyFlocks(1200, 520, 21, 123);
  assert.ok(a.length > 0);
  const first = a[0], next = b.find((flock) => flock.id === first.id);
  assert.ok(first.count >= 3 && first.count <= 7);
  assert.ok(Math.abs(first.x - next.x - first.speed) < 1e-8);
  assert.equal(first.opacity, next.opacity);
  assert.ok(first.opacity <= 0.15);
  assert.notDeepEqual(a, skyFlocks(1200, 520, 20, 456));
  assert.deepEqual(a, skyFlocks(1200, 520, 20, 123));
  assert.deepEqual(skyFlocks(1200, 520, 20, 123, true), []);
});
test('海鸥群完全飞出左侧才移除，短横屏空间不足时不挤入前景', () => {
  for (const time of [0, 10, 20, 100, 300]) {
    assert.ok(skyFlocks(600, 936, time, 123).every((flock) => flock.x + flock.trail + 6 >= 0));
  }
  assert.deepEqual(skyFlocks(900, 240, 20, 123), []);
});
test('绘制数据的计算不消耗游戏随机数，不修改物理、计分及障碍', () => {
  const game = new Runner({ random: () => 0.5 }); game.start();
  for (let i = 0; i < 30; i++) game.update(1 / 120);
  const before = JSON.stringify(game);
  sceneryLayout(1200, 720, 520); seaVisitor(game.time, 1200, 520);
  assert.equal(JSON.stringify(game), before);
});

test('跑动脚印、起跳落地沙尘仅在非减少动态时产生，且不修改游戏状态', () => {
  const ops = [];
  const c = new Proxy({ createLinearGradient: () => ({ addColorStop() {} }) }, {
    get: (target, key) => key in target ? target[key] : (...args) => { ops.push([key, ...args]); },
    set: (target, key, value) => { target[key] = value; return true; },
  });
  const r = Object.assign(Object.create(Renderer.prototype), { c, width: 1200, height: 720, ground: 520, reduced: false, scenerySeed: 42 });
  const game = new Runner({ random: () => 0.5 });
  game.start();
  for (let i = 0; i < 18; i++) {
    game.update(1 / 60);
    r.draw(game);
  }
  assert.ok(r.tracks.length > 0 && r.tracks.length <= 5);
  assert.equal(r.dusts.length, 0);
  // 起跳触发起跳沙尘。
  game.jump();
  game.update(1 / 60);
  r.draw(game);
  assert.ok(r.dusts.length > 0);
  // 重开或开启减少动态效果时清空脚印与沙尘。
  r.reduced = true;
  r.draw(game);
  assert.equal(r.tracks.length, 0);
  assert.equal(r.dusts.length, 0);
  // 三种障碍均可安全绘制，海鸥在跑道 ground 附近绘有淡投影。
  ops.length = 0;
  r.reduced = false;
  r.obstacle({ kind: 'rock', x: 300, y: -49, w: 43, h: 49 }, 520, 2);
  r.obstacle({ kind: 'log', x: 420, y: -35, w: 66, h: 35 }, 520, 2);
  const beforeGull = ops.length;
  r.obstacle({ kind: 'gull', x: 560, y: -78, w: 48, h: 22 }, 520, 2);
  assert.ok(ops.slice(beforeGull).some(([op, , y]) => op === 'ellipse' && Math.abs(y - 522.2) < 1));
});
