// 坐标以跑道为 y=0，向上为负；时间以秒计，不依赖浏览器帧率。
export const overlaps = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
export const LIGHTHOUSE_DISTANCE = 8200;
const START_SPEED = 330, ACCELERATION = 3.3, TOP_SPEED = 640;
const RESUME_DELAY = 3;
const PLAYER_X = 96, PLAYER_WIDTH = 34, PLAYER_FRONT = PLAYER_X + PLAYER_WIDTH;
const JUMP_BUFFER_SECONDS = 0.1, JUMP_SPEED = -590, SHORT_JUMP_SPEED = -470;
const LIGHTHOUSE_CLEAR_START = LIGHTHOUSE_DISTANCE - 600;
const LIGHTHOUSE_CLEAR_END = LIGHTHOUSE_DISTANCE + 650;
// 换动作的余量按秒计算；速度越快，两个障碍之间的沙滩越长。
const MAX_PAIR_SECONDS = 1.4;
const shapes = {
  rock: { y: -49, w: 43, h: 49 },
  log: { y: -35, w: 66, h: 35 },
  gull: { y: -78, w: 48, h: 22 },
};
const pairs = [['log', 'gull'], ['gull', 'rock']];

function obstacleWeight(kind, recent) {
  const [older, last] = recent;
  if (kind === last) return older === last ? 0 : 0.25;
  if (kind === older) return 0.6;
  return kind === 'gull' && older && older !== 'gull' && last !== 'gull' ? 2 : 1;
}

function pickWeighted(choices, weights, random) {
  let ticket = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < choices.length; i++) {
    ticket -= weights[i];
    if (weights[i] > 0 && ticket <= 0) return choices[i];
  }
  return choices[weights.findLastIndex(weight => weight > 0)];
}

export function playerBox(player) {
  return { x: PLAYER_X, y: player.y - (player.ducking ? 37 : 78), w: PLAYER_WIDTH, h: player.ducking ? 34 : 74 };
}

export class Runner {
  constructor({ random = Math.random, width = 1200 } = {}) {
    this.random = random;
    this.width = width;
    this.reset();
    this.state = 'ready';
  }

  reset() {
    this.resumeRemaining = 0;
    this.entranceRemaining = 0;
    this.entranceElapsed = 0;
    this.time = 0;
    this.distance = 0;
    this.speed = START_SPEED;
    this.nextEncounter = 1450;
    this.recent = [null, null];
    this.gullIntroduced = false;
    this.lastPair = null;
    this.singlesSincePair = 0;
    this.player = { y: 0, vy: 0, ducking: false, holding: false };
    this.jumpBuffer = null;
    this.obstacles = [];
  }

  start({ entrance = false } = {}) {
    this.reset(); this.entranceRemaining = entrance ? 3 : 0;
    this.state = entrance ? 'entering' : 'running';
  }
  resize(width) { this.width = Math.max(600, width); }
  pause() {
    if (!['running', 'entering', 'resuming'].includes(this.state)) return;
    this.state = 'paused';
    this.resumeRemaining = 0;
    this.jumpBuffer = null;
    this.player.holding = false;
    this.player.ducking = false;
  }
  resume() {
    if (this.state !== 'paused') return;
    this.state = 'resuming';
    this.resumeRemaining = RESUME_DELAY;
  }
  jump() {
    if (!['running', 'entering'].includes(this.state) || this.player.ducking) return false;
    if (this.player.y < 0 || this.player.vy < 0) {
      this.jumpBuffer = { remaining: JUMP_BUFFER_SECONDS, held: true };
      return false;
    }
    this.launchJump(true);
    return true;
  }
  launchJump(held) {
    this.jumpBuffer = null;
    this.player.vy = held ? JUMP_SPEED : SHORT_JUMP_SPEED;
    this.player.holding = held;
  }
  releaseJump() {
    if (!['running', 'entering'].includes(this.state)) return;
    if (this.jumpBuffer) this.jumpBuffer.held = false;
    this.player.holding = false;
    if (this.player.vy < SHORT_JUMP_SPEED) this.player.vy = SHORT_JUMP_SPEED;
  }
  duck(active) {
    if (!['running', 'entering'].includes(this.state)) return;
    this.player.ducking = active;
    if (active) this.jumpBuffer = null;
    if (active && this.player.y < 0) {
      this.player.holding = false;
      this.player.vy = Math.max(300, this.player.vy);
    }
  }

  chooseGroup(start, pressure, speed) {
    const roomForPair = start + speed * MAX_PAIR_SECONDS + shapes.gull.w + PLAYER_WIDTH < LIGHTHOUSE_CLEAR_START || start >= LIGHTHOUSE_CLEAR_END;
    if (this.gullIntroduced && start >= 4900 && roomForPair && this.singlesSincePair >= 2
        && (!this.lastPair || this.random() < 0.21 + 0.34 * pressure)) {
      const weights = pairs.map(pair => {
        if (pair === this.lastPair && this.singlesSincePair < 4) return 0;
        const [first, second] = pair;
        return obstacleWeight(first, this.recent) * obstacleWeight(second, [this.recent[1], first]);
      });
      if (weights.some(weight => weight > 0)) return pickWeighted(pairs, weights, this.random);
    }
    if (!this.gullIntroduced && start >= 2900) return ['gull'];
    const kinds = this.gullIntroduced ? ['rock', 'log', 'gull'] : ['rock', 'log'];
    return [pickWeighted(kinds, kinds.map(kind => obstacleWeight(kind, this.recent)), this.random)];
  }

  spawn() {
    // 按角色将遇到障碍的位置排路段，提前绘制多远只由屏宽决定。
    const start = this.nextEncounter;
    const speed = Math.min(TOP_SPEED, Math.sqrt(START_SPEED ** 2 + 2 * ACCELERATION * start));
    const arrivalTime = (speed - START_SPEED) / ACCELERATION;
    const ramp = Math.max(0, Math.min(1, (arrivalTime - 30) / 60));
    const pressure = ramp * ramp * (3 - 2 * ramp);
    const group = this.chooseGroup(start, pressure, speed);
    let pairGap = 0;
    if (group.length === 2) {
      // 完整长跳约 0.75 秒；木头接海鸥即使自然落地也来得及再按蹲。
      const minSeconds = group[0] === 'log' ? 1.0 : 0.86;
      pairGap = speed * (minSeconds + this.random() * (MAX_PAIR_SECONDS - minSeconds));
      this.lastPair = group;
      this.singlesSincePair = 0;
    } else {
      if (group[0] === 'gull') this.gullIntroduced = true;
      this.singlesSincePair++;
    }
    for (const [i, kind] of group.entries()) {
      const obstacle = { kind, x: PLAYER_FRONT + start + i * pairGap - this.distance, ...shapes[kind] };
      if (i === 1) obstacle.leadGap = pairGap;
      this.obstacles.push(obstacle);
      this.recent = [this.recent[1], kind];
    }
    const recovery = 1.4 - pressure * 0.25 + this.random() * (0.65 - pressure * 0.1);
    this.nextEncounter = start + speed * recovery;
    if (group.length === 2) this.nextEncounter += pairGap + speed * 0.65;
    // 整个障碍（包括其移出角色碰撞盒的距离）均要避开灯塔前后的空沙滩。
    if (this.nextEncounter + shapes.log.w + PLAYER_WIDTH >= LIGHTHOUSE_CLEAR_START && this.nextEncounter < LIGHTHOUSE_CLEAR_END) {
      this.nextEncounter = LIGHTHOUSE_CLEAR_END;
    }
  }

  update(delta) {
    if (!Number.isFinite(delta) || delta <= 0) return false;
    if (this.state === 'resuming') {
      this.resumeRemaining = Math.max(0, this.resumeRemaining - delta);
      if (this.resumeRemaining < 1e-9) {
        this.resumeRemaining = 0;
        this.state = this.entranceRemaining > 0 ? 'entering' : 'running';
      }
      return false;
    }
    // 返回本帧是否触发了缓冲起跳，便于在真正起跳时播放音效。
    let bufferedJump = false;
    if (this.state === 'entering') {
      let remaining = Math.min(delta, this.entranceRemaining, 0.05);
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 120);
        remaining -= dt;
        bufferedJump = this.updatePlayer(dt) || bufferedJump;
      }
      this.entranceRemaining = Math.max(0, this.entranceRemaining - delta);
      if (this.entranceRemaining < 1e-9) { this.entranceRemaining = 0; this.state = 'running'; }
      this.entranceElapsed = 3 - this.entranceRemaining;
      return bufferedJump;
    }
    if (this.state !== 'running') return false;
    let remaining = Math.min(delta, 0.05);
    while (remaining > 0 && this.state === 'running') {
      const dt = Math.min(remaining, 1 / 120);
      remaining -= dt;
      this.time += dt;
      this.speed = Math.min(TOP_SPEED, START_SPEED + this.time * ACCELERATION);
      this.distance += this.speed * dt;
      bufferedJump = this.updatePlayer(dt) || bufferedJump;
      for (const obstacle of this.obstacles) obstacle.x -= this.speed * dt;
      while (PLAYER_FRONT + this.nextEncounter - this.distance <= this.width + 50) this.spawn();
      this.obstacles = this.obstacles.filter((o) => o.x + o.w > -30);
      if (this.obstacles.some((o) => overlaps(playerBox(this.player), o))) this.state = 'over';
    }
    return bufferedJump;
  }

  updatePlayer(dt) {
    const p = this.player;
    if (this.jumpBuffer) {
      this.jumpBuffer.remaining -= dt;
      if (this.jumpBuffer.remaining < -1e-9) this.jumpBuffer = null;
    }
    if (p.y < 0 || p.vy < 0) {
      p.vy += (p.holding && p.vy < 0 ? 1450 : 2050) * dt;
      p.y += p.vy * dt;
      if (p.y >= 0) {
        p.y = 0;
        if (this.jumpBuffer) {
          this.launchJump(this.jumpBuffer.held);
          return true;
        }
        p.vy = 0;
        p.holding = false;
      }
    }
    return false;
  }

  get score() { return Math.floor(this.distance / 12); }
  get reachedLighthouse() { return this.distance >= LIGHTHOUSE_DISTANCE; }
}
