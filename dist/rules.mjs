export const stages = [
  { id: 'office', name: '나를 괴롭히는 직장', art: 0, hp: 46, color: '#73f4d8', cadence: 5, flight: 2.15 },
  { id: 'school', name: '스트레스 받는 학교', art: 1, hp: 64, color: '#ffdf7d', cadence: 4, flight: 1.95 },
  { id: 'house', name: '원수의 집', art: 2, hp: 82, color: '#f5a7ff', cadence: 3, flight: 1.76 },
];

export const tools = [
  { name: '픽셀 망치', icon: '✦', power: 2, delay: .23, bonus: 110, hint: '균형 잡힌 타격' },
  { name: '충격 장갑', icon: '▣', power: 1, delay: .12, bonus: 160, hint: '빠른 연타 · 파편 보너스' },
  { name: '아케이드 해머', icon: '▰', power: 3, delay: .38, bonus: 85, hint: '묵직한 타격' },
];

export function newRound(stage, tool, level = 1, carry = {}) {
  const scaled = { ...stage,
    hp: Math.round(stage.hp * (1 + (level - 1) * .35)),
    cadence: Math.max(2, stage.cadence - (level - 1)),
    flight: Math.max(.95, stage.flight - .24 - (level - 1) * .18),
    burst: level >= 3 ? 3 : 2,
    cap: Math.min(10, 6 + (level - 1) * 2) };
  return { stage: scaled, tool, level, hp: scaled.hp,
    life: Math.min(5, carry.life ?? 5), score: carry.score ?? 0,
    hits: 0, caught: 0, combo: 0,
    time: 0, available: 0, nextId: 0, debris: [], mode: 'playing' };
}

export function strike(state, random = Math.random) {
  if (state.mode !== 'playing' || state.time < state.available) return false;
  const damage = Math.min(state.hp, state.tool.power);
  state.hp -= damage;
  state.hits += 1;
  state.score += damage * 15;
  state.available = state.time + state.tool.delay;
  const cadence = Math.max(2, state.stage.cadence - Number(state.hp < state.stage.hp / 2));
  if (state.hp === 0) {
    state.score += state.life * 250;
    state.debris.length = 0;
    state.mode = 'won';
  } else if (state.hits % cadence === 0 && state.debris.length < state.stage.cap) {
    const count = Math.min(state.stage.burst, state.stage.cap - state.debris.length);
    for (let i = 0; i < count; i += 1) {
      const x = .15 + random() * .7;
      state.debris.push({
        id: ++state.nextId, age: 0, duration: state.stage.flight,
        x, y: .55 + random() * .26, turn: (random() < .5 ? -1 : 1),
      });
    }
  }
  return true;
}

export function intercept(state, id) {
  if (state.mode !== 'playing') return false;
  const index = state.debris.findIndex(chunk => chunk.id === id);
  if (index < 0) return false;
  state.debris.splice(index, 1);
  state.caught += 1;
  state.combo += 1;
  state.score += state.tool.bonus + Math.min(8, state.combo - 1) * 30;
  return true;
}

export function tick(state, dt) {
  if (state.mode !== 'playing') return 0;
  state.time += dt;
  let damage = 0;
  for (const chunk of state.debris) {
    chunk.age += dt;
    if (chunk.age >= chunk.duration) damage += 1;
  }
  if (!damage) return 0;
  state.life = Math.max(0, state.life - damage);
  state.combo = 0;
  state.debris = state.debris.filter(chunk => chunk.age < chunk.duration);
  if (!state.life) {
    state.mode = 'lost';
    state.debris.length = 0;
  }
  return damage;
}

export function project(chunk) {
  const p = Math.min(1, chunk.age / chunk.duration);
  return {
    x: .5 + (chunk.x - .5) * (.15 + .85 * p),
    y: .42 + (chunk.y - .42) * p ** 1.4 - Math.sin(p * Math.PI) * .14,
    z: -255 + 570 * p, turn: p * chunk.turn * 5,
    size: 20 + 44 * p,
  };
}
