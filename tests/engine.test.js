import test from 'node:test';
import assert from 'node:assert/strict';
import { Runner, playerBox, overlaps, LIGHTHOUSE_DISTANCE } from '../src/engine.js';

const fresh = () => new Runner({ random: () => 0.5, width: 900 });
const step = (g, seconds) => { for (let n = 0; n < Math.round(seconds * 120); n++) g.update(1 / 120); };

test('待机不会计分，开始后自动前进', () => {
  const g = fresh(); step(g, 1); assert.equal(g.distance, 0);
  g.start(); step(g, 1); assert.ok(g.distance > 300); assert.equal(g.state, 'running');
});

test('入口准备持续 3 秒，冻结计分和障碍，随后才开始正式跑酷', () => {
  const g = fresh(); g.start({ entrance: true });
  assert.equal(g.state, 'entering');
  step(g, 2.9);
  assert.ok(g.entranceElapsed > 2.89 && g.entranceElapsed < 2.91);
  assert.equal(g.state, 'entering'); assert.equal(g.score, 0); assert.equal(g.time, 0);
  assert.equal(g.distance, 0); assert.deepEqual(g.obstacles, []); assert.equal(g.player.ducking, false);
  step(g, 0.1); assert.equal(g.state, 'running'); assert.equal(g.score, 0); assert.equal(g.entranceElapsed, 3);
  step(g, 0.2); assert.ok(g.distance > 0); assert.ok(g.time > 0);
});

test('入场期间可跳跃、下蹲和快速落地，跨越三秒边界保持动作', () => {
  const g = fresh(); g.start({ entrance: true });
  assert.equal(g.jump(), true); step(g, 0.2); assert.ok(g.player.y < -40);
  assert.equal(g.jump(), false); g.duck(true); assert.ok(g.player.vy >= 300);
  step(g, 0.3); assert.equal(g.player.y, 0); assert.equal(g.player.ducking, true);
  assert.equal(g.jump(), false); g.duck(false);
  step(g, 2.4); assert.equal(g.jump(), true); step(g, 0.1);
  assert.equal(g.state, 'running'); assert.ok(g.player.y < 0); assert.equal(g.player.holding, true);
  assert.equal(g.score, 0); assert.deepEqual(g.obstacles, []);
});

test('准备中暂停冻结剩余时间，主动继续后完成过渡；重开默认跳过准备', () => {
  const g = fresh(); g.start({ entrance: true }); step(g, 1); g.pause();
  const remaining = g.entranceRemaining;
  const elapsed = g.entranceElapsed;
  assert.equal(g.state, 'paused'); step(g, 4); assert.equal(g.entranceRemaining, remaining);
  assert.equal(g.entranceElapsed, elapsed);
  g.resume(); step(g, 3);
  assert.equal(g.state, 'entering'); assert.equal(g.entranceRemaining, remaining);
  step(g, 2); assert.equal(g.state, 'running');
  g.start(); assert.equal(g.state, 'running'); assert.equal(g.entranceRemaining, 0);
  step(g, 0.1); assert.ok(g.distance > 0);
});

test('入场按实际时间计时，低帧率不拉长三秒过渡，结束帧仍不计分', () => {
  const g = fresh(); g.start({ entrance: true });
  g.update(NaN); g.update(-1); assert.equal(g.entranceRemaining, 3);
  g.update(1.5); assert.equal(g.entranceRemaining, 1.5);
  g.update(2); assert.equal(g.state, 'running'); assert.equal(g.entranceElapsed, 3);
  assert.equal(g.distance, 0); assert.deepEqual(g.obstacles, []);
});
test('按住跳跃比松开跳得更高，空中不能二段跳', () => {
  const held = fresh(), tap = fresh(); held.start(); tap.start();
  assert.equal(held.jump(), true); tap.jump(); tap.releaseJump();
  assert.equal(held.jump(), false);
  step(held, 0.24); step(tap, 0.24); assert.ok(held.player.y < tap.player.y - 15);
  step(held, 0.9); assert.equal(held.player.y, 0);
});

function prepareLanding(options, airborneTime = 0.4) {
  const g = fresh();
  g.start(options);
  g.jump();
  g.releaseJump();
  step(g, airborneTime);
  assert.ok(g.player.y < 0 && g.player.vy > 0);
  return g;
}

test('落地前轻点的第二跳在触地时起跳，只执行一次且保留短跳', () => {
  for (const entrance of [false, true]) {
    // 短跳在第 55 帧触地，第 43 帧按键正好提前 100 毫秒。
    const g = prepareLanding({ entrance }, 43 / 120);
    const height = g.player.y;
    assert.equal(g.jump(), false);
    g.releaseJump();
    assert.equal(g.player.y, height);
    assert.ok(g.player.vy > 0);

    let launchSpeed;
    for (let frame = 0; frame < 12; frame++) {
      if (g.update(1 / 120)) { launchSpeed = g.player.vy; break; }
    }
    assert.equal(g.player.y, 0);
    assert.equal(launchSpeed, -470);
    step(g, 0.6);
    assert.equal(g.player.y, 0);
    assert.equal(g.player.vy, 0);
  }
});

test('落地前按住的第二跳保留长跳，持续按住只跳一次', () => {
  const g = prepareLanding();
  g.jump();
  step(g, 0.12);
  assert.ok(g.player.y < 0 && g.player.vy < 0 && g.player.holding);
  step(g, 0.95);
  assert.equal(g.player.y, 0);
  assert.equal(g.player.vy, 0);
});

test('过早的按键、暂停和下蹲都会清除尚未触发的跳跃', () => {
  const tooSoon = prepareLanding(undefined, 42 / 120);
  tooSoon.jump(); step(tooSoon, 0.15);
  assert.equal(tooSoon.player.vy, 0);

  const paused = prepareLanding(); paused.jump(); paused.pause(); paused.resume();
  step(paused, 3.15);
  assert.equal(paused.player.vy, 0);

  const ducked = prepareLanding(); ducked.jump(); ducked.duck(true); ducked.duck(false);
  step(ducked, 0.15);
  assert.equal(ducked.player.vy, 0);
});

test('下蹲缩小碰撞盒且不能同时起跳', () => {
  const g = fresh(); g.start(); const standing = playerBox(g.player);
  g.duck(true); assert.ok(playerBox(g.player).h < standing.h / 1.5); assert.equal(g.jump(), false);
  g.duck(false); assert.equal(g.jump(), true);
});
test('轻点跳跃也有足够高度越过礁石', () => {
  const g = fresh(); g.start(); g.jump(); g.releaseJump();
  let highest = 0;
  for (let i = 0; i < 60; i++) { g.update(1 / 120); highest = Math.min(highest, g.player.y); }
  assert.ok(highest < -50, `轻点跳跃高度不足：${-highest}`);
});
test('海鸥与站立角色碰撞，下蹲可以通过', () => {
  const bird = { x: 95, y: -78, w: 44, h: 22, kind: 'gull' };
  const a = fresh(); a.start(); a.obstacles = [{ ...bird }]; a.update(1 / 120); assert.equal(a.state, 'over');
  const b = fresh(); b.start(); b.duck(true); b.obstacles = [{ ...bird }]; b.update(1 / 120); assert.equal(b.state, 'running');
});
test('碰撞结束冻结距离，重新开始重置本局', () => {
  const g = fresh(); g.start(); step(g, 0.5);
  g.obstacles = [{ x: 95, y: -40, w: 40, h: 40, kind: 'rock' }]; g.update(1 / 120);
  assert.equal(g.state, 'over'); const distance = g.distance; step(g, 1); assert.equal(g.distance, distance);
  g.start(); assert.equal(g.distance, 0); assert.equal(g.obstacles.length, 0); assert.equal(g.state, 'running');
});
test('暂停恢复前冻结跑道、角色和分数 3 秒，结束后从原位置继续', () => {
  const g = fresh(); g.start(); step(g, 0.5);
  g.obstacles = [{ x: 470, y: -49, w: 43, h: 49 }];
  g.jump(); step(g, 0.03); g.pause();
  const distance = g.distance, time = g.time, score = g.score, player = { ...g.player };
  const obstacleX = g.obstacles[0].x;
  step(g, 1); assert.equal(g.distance, distance); assert.equal(g.jump(), false);
  g.resume();
  assert.equal(g.state, 'resuming');
  assert.equal(g.resumeRemaining, 3);
  step(g, 2.9);
  assert.equal(g.state, 'resuming');
  g.duck(true);
  g.releaseJump();
  assert.equal(g.jump(), false);
  assert.deepEqual(g.player, player);
  assert.equal(g.obstacles[0].x, obstacleX);
  assert.equal(g.distance, distance);
  assert.equal(g.time, time);
  assert.equal(g.score, score);
  step(g, 0.1);
  assert.equal(g.state, 'running');
  assert.equal(g.distance, distance);
  step(g, 0.1); assert.ok(g.distance > distance);
});
test('倒计时被暂停打断后，下一次继续重新等待 3 秒', () => {
  const g = fresh(); g.start(); g.pause(); g.resume();
  g.update(2);
  g.pause(); g.update(10);
  assert.equal(g.state, 'paused');
  g.resume(); g.update(2);
  assert.equal(g.state, 'resuming');
  assert.equal(g.resumeRemaining, 1);
  g.update(2);
  assert.equal(g.state, 'running');
  assert.equal(g.distance, 0);
});
test('速度递增且有上限，生成间隔保留可反应距离', () => {
  const g = fresh(); g.start(); const initial = g.speed;
  for (let n = 0; n < 120 * 150; n++) { g.obstacles = []; g.update(1 / 120); }
  assert.ok(g.speed > initial); assert.ok(g.speed <= 640);
  const spawned = [];
  for (let n = 0; n < 120 * 20; n++) {
    g.obstacles = []; g.update(1 / 120);
    if (g.obstacles.length) spawned.push(g.time);
  }
  assert.ok(spawned.length > 5);
  assert.ok(spawned.slice(1).every((time, i) => time - spawned[i] >= 1.3));
});
test('屏幕变窄时障碍进入可视区，单帧卡顿不会穿越整屏', () => {
  const g = fresh(); g.resize(600); g.start(); g.update(100);
  assert.ok(g.distance < 25); assert.equal(g.width, 600);
});

test('普通路段在 30～90 秒收紧，随后保持间隔下限并留足完整跳跃时间', () => {
  for (const roll of [0, 0.5, 1]) {
    const intervals = [0, 30, 60, 90, 180].map((time) => {
      const g = new Runner({ random: () => roll });
      const start = 330 * time + 1.65 * time ** 2;
      g.nextEncounter = start;
      g.spawn();
      return (g.nextEncounter - start) / Math.min(640, 330 + 3.3 * time);
    });
    assert.ok(Math.abs(intervals[0] - (1.4 + roll * 0.65)) < 1e-9);
    assert.ok(Math.abs(intervals[0] - intervals[1]) < 1e-9);
    assert.ok(intervals[1] > intervals[2] && intervals[2] > intervals[3]);
    assert.ok(Math.abs(intervals[3] - intervals[4]) < 1e-9);
    assert.ok(Math.abs(intervals[3] - (1.15 + roll * 0.55)) < 1e-9);
  }
  const g = fresh(); g.start(); g.jump();
  let airborne = 0;
  do { g.update(1 / 120); airborne += 1 / 120; } while (g.player.y < 0);
  assert.ok(airborne + 0.3 < 1.15, `完整跳跃 ${airborne} 秒需保留动作准备时间`);
});
test('最近障碍按 25%、60%、全权重恢复，连续地面动作后提高海鸥权重', () => {
  function sample(history, tickets) {
    const counts = { rock: 0, log: 0, gull: 0 };
    for (let i = 0; i < tickets; i++) {
      const g = new Runner({ random: () => (i + 0.5) / tickets });
      g.nextEncounter = 4000; g.gullIntroduced = true; g.recent = history;
      g.spawn(); counts[g.obstacles[0].kind]++;
    }
    return counts;
  }
  assert.deepEqual(sample(['gull', 'rock'], 185), { rock: 25, log: 100, gull: 60 });
  assert.deepEqual(sample(['log', 'rock'], 285), { rock: 25, log: 60, gull: 200 });
});

test('128 条海岸路线保留随机性、跨组不三连，灯塔前后都有空沙滩', () => {
  const openings = new Set(), combinations = new Set();
  let doubles = 0;
  for (let seed = 1; seed <= 128; seed++) {
    let state = seed;
    const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
    const g = new Runner({ random });
    const route = [];
    let lastPair = '', singles = 0, firstPairAt;
    for (let i = 0; i < 140; i++) {
      const start = g.nextEncounter;
      g.obstacles = [];
      g.spawn();
      const group = g.obstacles;
      if (group.length === 2) {
        const key = group.map(o => o.kind).join('/');
        assert.ok(route.includes('gull') && singles >= 2);
        assert.ok(key !== lastPair || singles >= 4);
        assert.ok(g.nextEncounter - (group[1].x - 130) >= 330 * 1.8);
        firstPairAt ??= start;
        combinations.add(key); lastPair = key; singles = 0;
      } else singles++;
      for (const o of group) {
        assert.ok(o.x - 130 + o.w + 34 < LIGHTHOUSE_DISTANCE - 600 || o.x - 130 >= LIGHTHOUSE_DISTANCE + 650);
        assert.ok(o.kind !== route.at(-1) || o.kind !== route.at(-2));
        if (o.kind === route.at(-1)) doubles++;
        route.push(o.kind);
      }
    }
    assert.ok(firstPairAt < LIGHTHOUSE_DISTANCE - 600);
    openings.add(route.slice(0, 12).join('/'));
  }
  assert.deepEqual([...combinations].sort(), ['gull/rock', 'log/gull']);
  assert.ok(openings.size > 20 && doubles > 0);
});

test('灯塔在正式开跑 20～25 秒抵达，暂停冻结，重开清除', () => {
  const g = fresh(); g.start({ entrance: true }); step(g, 3);
  // 单独检验里程事件，跳过此局的障碍。
  g.nextEncounter = Infinity;
  step(g, 20); assert.equal(g.reachedLighthouse, false);
  g.pause(); step(g, 8); assert.equal(g.reachedLighthouse, false);
  g.resume(); step(g, 8); assert.equal(g.reachedLighthouse, true);
  g.start(); assert.equal(g.reachedLighthouse, false);
  assert.deepEqual(g.recent, [null, null]); assert.equal(g.lastPair, null);
});

function playPair(start, gapRoll, strategy, offset) {
  const gullFirst = strategy === '蹲后起跳';
  let draws = 0;
  const g = new Runner({ width: 600, random: () => draws++ === 0 ? Number(gullFirst) : gapRoll });
  g.start();
  g.distance = start - 500;
  const capTime = (640 - 330) / 3.3;
  const capDistance = (640 + 330) * capTime / 2;
  g.time = g.distance < capDistance ? (Math.sqrt(330 ** 2 + 6.6 * g.distance) - 330) / 3.3
    : capTime + (g.distance - capDistance) / 640;
  g.nextEncounter = start; g.gullIntroduced = true; g.singlesSincePair = 3;
  g.spawn();
  const [first, second] = g.obstacles;
  assert.deepEqual([first.kind, second.kind], gullFirst ? ['gull', 'rock'] : ['log', 'gull']);
  const speed = Math.min(640, Math.sqrt(330 ** 2 + 6.6 * start));
  const minInterval = gullFirst ? 0.86 : 1;
  assert.ok(Math.abs((second.x - first.x) / speed - (minInterval + (1.4 - minInterval) * gapRoll)) < 1e-9);
  const ground = gullFirst ? second : first;
  let jumpedAt, landedAt, previewed = false;
  while (second.x + second.w >= 95 && g.state === 'running') {
    if (!previewed && (first.x - 130) / g.speed <= 0.24 + offset) {
      assert.ok(second.x + second.w <= 600 || second.x - second.leadGap <= 130 + g.speed * 0.6);
      previewed = true;
      if (gullFirst) g.duck(true);
    }
    if (gullFirst && first.x + first.w < 96 - 0.12 * g.speed) g.duck(false);
    if (jumpedAt === undefined && (ground.x - 130) / g.speed <= 0.24 + offset) {
      if (g.jump()) jumpedAt = g.time;
    }
    if (strategy === '短跳后蹲' && g.time - jumpedAt >= 0.09) g.releaseJump();
    if (strategy === '长跳后快速落地' && first.x + first.w < 96) g.duck(true);
    if (!gullFirst && jumpedAt !== undefined && g.player.y === 0 && g.player.vy === 0) {
      landedAt ??= g.time;
      if (g.time - landedAt >= 0.32) g.duck(true);
    }
    g.update(1 / 120);
  }
  assert.ok(previewed && jumpedAt !== undefined);
  assert.equal(g.state, 'running', `${start} / ${strategy} / ${offset}`);
}

test('初段及极速的长短间距均可自然落地再蹲，也可快速落地或蹲后起跳', () => {
  const strategies = ['短跳后蹲', '长跳自然落地', '长跳后快速落地', '蹲后起跳'];
  for (const start of [5100, 60000]) {
    for (const gapRoll of [0, 0.5, 1]) {
      for (const strategy of strategies) {
        for (const offset of [-0.035, 0.035]) playPair(start, gapRoll, strategy, offset);
      }
    }
  }
});
test('矩形仅边缘相触不判碰撞', () => {
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
});
