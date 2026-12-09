import test from 'node:test';
import assert from 'node:assert/strict';
import { readPreferences, savePreference } from '../src/preferences.js';
import { messages, translate } from '../src/i18n.js';
import { runPose } from '../src/animation.js';

test('主题和语言默认明确，不依赖系统设置', () => {
  const { theme, locale } = readPreferences({ getItem: () => null });
  assert.deepEqual({ theme, locale }, { theme: 'dark', locale: 'zh-CN' });
});
test('有效偏好可恢复，非法值和存储异常回退默认值', () => {
  const appearance = (storage) => {
    const { theme, locale } = readPreferences(storage);
    return { theme, locale };
  };
  assert.deepEqual(appearance({ getItem: (key) => key.endsWith('theme') ? 'light' : 'en' }), { theme: 'light', locale: 'en' });
  assert.deepEqual(appearance({ getItem: () => 'system' }), { theme: 'dark', locale: 'zh-CN' });
  assert.deepEqual(appearance({ getItem: () => { throw new Error('blocked'); } }), { theme: 'dark', locale: 'zh-CN' });
});
test('只保存支持的偏好，存储被禁止不导致崩溃', () => {
  const saved = []; const storage = { setItem: (...args) => saved.push(args) };
  assert.equal(savePreference(storage, 'theme', 'light'), true);
  assert.deepEqual(saved, [['feiyu-run.theme', 'light']]);
  assert.equal(savePreference(storage, 'theme', 'system'), false);
  assert.equal(savePreference({ setItem() { throw new Error('blocked'); } }, 'locale', 'en'), false);
});

test('跳蹲按钮默认显示，可保存关闭选择，非法值及存储异常回退显示', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readPreferences(storage).touchButtons, 'on');
  assert.equal(savePreference(storage, 'touchButtons', 'off'), true);
  assert.equal(readPreferences(storage).touchButtons, 'off');
  assert.equal(savePreference(storage, 'touchButtons', 'maybe'), false);
  values.set('feiyu-run.touchButtons', 'invalid'); assert.equal(readPreferences(storage).touchButtons, 'on');
  assert.equal(readPreferences({ getItem() { throw new Error('blocked'); } }).touchButtons, 'on');
  assert.equal(savePreference(undefined, 'touchButtons', 'off'), false);
});
test('移动端默认双手，可分别保存左右手，旧版按钮偏好仍可恢复', () => {
  const values = new Map([['feiyu-run.touchButtons', 'off']]);
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  assert.equal(readPreferences(storage).touchMode, 'two-hands');
  for (const mode of ['left-hand', 'right-hand', 'two-hands']) {
    assert.equal(savePreference(storage, 'touchMode', mode), true);
    assert.equal(readPreferences(storage).touchMode, mode);
    assert.equal(readPreferences(storage).touchButtons, 'off');
  }
});
test('非法移动端模式和存储异常回退为双手模式', () => {
  assert.equal(readPreferences({ getItem: () => 'invalid' }).touchMode, 'two-hands');
  assert.equal(readPreferences({ getItem() { throw new Error('blocked'); } }).touchMode, 'two-hands');
  assert.equal(savePreference({ setItem() { assert.fail('不应保存非法模式'); } }, 'touchMode', 'auto'), false);
});
test('中英文文案键完整一致且插值保留分数', () => {
  assert.deepEqual(Object.keys(messages.en).sort(), Object.keys(messages['zh-CN']).sort());
  for (const locale of ['zh-CN', 'en']) {
    for (const key of Object.keys(messages.en)) assert.ok(translate(locale, key).length);
    assert.ok(translate(locale, 'overNote', { score: 123 }).includes('123'));
  }
  assert.equal(translate('unsupported', 'title'), messages['zh-CN'].title);
  assert.throws(() => translate('en', 'missing'), /missing/);
});
test('触屏入口提示点击屏幕，桌面保留空格提示', () => {
  for (const locale of ['zh-CN', 'en']) {
    assert.doesNotMatch(translate(locale, 'readyTouch'), /空格|Space/);
    assert.match(translate(locale, 'ready'), /空格|Space/);
  }
});
test('完整八帧步态按前进距离连续循环，不影响引擎状态', () => {
  const poses = Array.from({ length: 8 }, (_, i) => runPose(i * 18));
  assert.deepEqual(poses.map((p) => p.frame), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(runPose(144).frame, 0);
  assert.equal(runPose(0).bob, runPose(144).bob);
  assert.ok(poses.some((p) => p.bob !== poses[0].bob));
  assert.ok(poses.every((p) => Number.isFinite(p.bob) && Math.abs(p.bob) <= 3));
});
test('减少动态效果时取消额外身体起伏，仍保留换腿动作', () => {
  assert.equal(runPose(18, true).bob, 0);
  assert.equal(runPose(18, true).lean, 0);
  assert.equal(runPose(18, true).frame, 1);
});
