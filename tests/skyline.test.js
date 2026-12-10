import test from 'node:test';
import assert from 'node:assert/strict';
import { coastlineLayout, drawCoastalLandmarks } from '../src/skyline.js';
import { Runner } from '../src/engine.js';

test('从灯塔岬角出发，每 60 秒有下一处海岸从右侧进入', () => {
  for (const [width, horizon] of [[600, 560], [675, 67], [1152, 320], [2400, 460]]) {
    const at = (seconds) => coastlineLayout(width, horizon, seconds, false, 31).landmarks;
    assert.deepEqual(at(0).map(place => place.kind), ['lighthouse']);
    const arrivals = [];
    let lastIndex = 0, lastArrival = 0;
    for (let time = 0.25; time <= 500; time += 0.25) {
      const places = at(time);
      for (const place of places.filter(place => place.index > lastIndex)) {
        assert.ok(place.left > width * 0.98 && place.left < width, '新地标应从右缘入画');
        assert.ok(time - lastArrival >= 58 && time - lastArrival <= 62);
        arrivals.push(place.kind);
        lastIndex = place.index;
        lastArrival = time;
      }
    }
    assert.deepEqual(arrivals.slice(0, 8), ['town', 'harbor', 'bay', 'lighthouse', 'town', 'harbor', 'bay', 'lighthouse']);
  }
});

test('地标连续移动，下一圈的小城和渔港各有新组合，重画与减少动态时的构图稳定', () => {
  const at = (time, reduced = false) => coastlineLayout(600, 560, time, reduced, 31).landmarks;
  for (const [time, kind] of [[66, 'town'], [126, 'harbor']]) {
    const frame = at(time);
    const place = frame.find(item => item.kind === kind);
    const next = at(time + 0.1).find(item => item.index === place.index);
    assert.equal(next.variant, place.variant);
    assert.ok(next.left < place.left && place.left - next.left < 3);
    const nextLap = at(time + 240).find(item => item.kind === kind);
    assert.notEqual(nextLap.variant, place.variant);
    assert.ok(Math.abs(nextLap.left - place.left) < 1e-8);
    assert.deepEqual(at(time), frame);
    assert.deepEqual(at(time, true), at(0));
  }
  assert.ok(at(100000).length > 0);
});

test('小城和渔港在第二圈有不同的轮廓，回到同一时刻能重画相同轮廓', () => {
  function outline(time, kind) {
    const coast = coastlineLayout(600, 300, time, false, -31);
    const place = coast.landmarks.find(item => item.kind === kind);
    const strokes = [];
    const c = new Proxy({}, { get: (_, operation) => (...args) => strokes.push([operation, ...args]) });
    // 在同一原点记录绘图指令，只比较屋顶和渔船本身的形状。
    drawCoastalLandmarks(c, 100, { scale: 1, landmarks: [{ ...place, x: 0, left: 0 }] }, 0);
    return strokes;
  }
  for (const [time, kind] of [[70, 'town'], [130, 'harbor']]) {
    const first = outline(time, kind);
    assert.notDeepEqual(outline(time + 240, kind), first);
    assert.deepEqual(outline(time, kind), first);
  }
});

test('初次出发与直接重开都能在盖邮戳时看到开场灯塔', () => {
  for (const entrance of [true, false]) {
    const game = new Runner();
    game.start({ entrance });
    game.nextEncounter = Infinity;
    for (let i = 0; i < 30 * 30 && !game.reachedLighthouse; i++) game.update(1 / 30);
    assert.ok(game.reachedLighthouse);
    // 矮横屏的塔顶与左上角记分牌同高，另检验塔身位于牌子右侧。
    for (const [width, horizon, safeLeft] of [[600, 560, 0], [1152, 320, 0], [2400, 460, 0],
      [675, 67, 164], [600, 113, 252]]) {
      const { landmarks } = coastlineLayout(width, horizon, game.time + game.entranceElapsed);
      const cape = landmarks.find(place => place.index === 0);
      assert.ok(cape && cape.x > safeLeft && cape.x < width, `盖章时塔身应在可见海岸上（${width} × ${horizon}）`);
    }
  }
});
