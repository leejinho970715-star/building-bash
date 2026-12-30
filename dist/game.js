import { intercept, newRound, project, stages, strike, tick, tools } from './rules.mjs';
import { createAudio } from './audio.js';

const get = id => document.getElementById(id);
const arena = get('arena');
const field = get('field');
const ctx = field.getContext('2d');
const audio = createAudio();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const art = [];
const debrisArt = [];
const targets = new Map();
const particles = [];
const panel = get('round-panel');
const guide = get('guide');
let mode = 'intro';
let stageIndex = 0;
let toolIndex = 0;
let state;
let scene;
let muted = false;
let now = 0;
let last = 0;
let shake = 0;
let flash = 0;
let feedbackUntil = 0;
let ready = false;
let pausedByGuide = false;

function updateSelection() {
  document.querySelectorAll('[data-stage]').forEach(button => button.setAttribute('aria-pressed', String(+button.dataset.stage === stageIndex)));
  document.querySelectorAll('[data-tool]').forEach(button => button.setAttribute('aria-pressed', String(+button.dataset.tool === toolIndex)));
  const { power } = tools[toolIndex];
  stages.forEach((stage, i) => {
    get(`hits-${i}`).textContent = `최소 ${Math.ceil(stage.hp / power)}회`;
  });
}

function choices() {
  get('stage-select').innerHTML = stages.map((stage, i) => `<button type="button" class="choice" data-stage="${i}" aria-pressed="false" style="--theme:${stage.color}"><img src="./art/${stage.id}.png" alt=""><strong>${stage.name}</strong><span class="hits" id="hits-${i}"></span></button>`).join('');
  get('tool-select').innerHTML = tools.map((tool, i) => `<button type="button" class="choice" data-tool="${i}" aria-pressed="false"><span class="tool-pic" aria-hidden="true">${tool.icon}</span><strong>${tool.name}</strong><small>${tool.hint}</small></button>`).join('');
  for (const control of ['stage', 'tool']) {
    get(`${control}-select`).addEventListener('click', event => {
      const button = event.target.closest('.choice');
      if (!button) return;
      if (control === 'stage') stageIndex = Number(button.dataset.stage);
      else toolIndex = Number(button.dataset.tool);
      updateSelection();
    });
  }
  updateSelection();
}

function setMode(value) {
  mode = value;
  document.body.dataset.mode = mode;
  get('intro').hidden = mode !== 'intro';
  get('play').hidden = mode === 'intro';
  audio.play(mode === 'playing');
}

function start() {
  if (!ready) return;
  if (panel.open) panel.close();
  audio.unlock();
  audio.fx('ui');
  state = newRound(stages[stageIndex], tools[toolIndex]);
  shake = flash = feedbackUntil = 0;
  particles.length = 0;
  get('feedback').textContent = '';
  get('stage-name').textContent = state.stage.name;
  get('hp').max = state.stage.hp;
  arena.style.setProperty('--stage', state.stage.color);
  updateHud();
  updateTargets();
  setMode('playing');
  get('hit-button').focus({ preventScroll: true });
}

function updateHud() {
  get('score').textContent = String(state.score).padStart(4, '0');
  get('life').textContent = '♥'.repeat(state.life) + '♡'.repeat(5 - state.life);
  get('life').setAttribute('aria-label', `체력 ${state.life} / 5`);
  get('combo').textContent = `×${state.combo}`;
  get('hp').value = state.hp;
  get('hp-text').textContent = `${state.hp} / ${state.stage.hp}`;
  get('catch-button').disabled = !state.debris.length;
}

function announce(text) {
  get('feedback').textContent = text;
  feedbackUntil = now + 790;
}

function burst(x, y, color, count) {
  const total = reduceMotion ? Math.min(5, count) : count;
  for (let i = 0; i < total; i += 1) {
    const angle = Math.random() * 2 * Math.PI;
    const speed = .08 + Math.random() * .55;
    particles.push({ x, y, dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed,
      color, size: 3 + Math.random() * 8, life: .3 + Math.random() * .55 });
  }
}

function hit() {
  if (mode !== 'playing' || !strike(state)) return;
  shake = reduceMotion ? 0 : 1;
  audio.fx('hit');
  burst(.5, .56, state.stage.color, 13);
  announce(state.debris.some(chunk => chunk.age === 0) ? '파편 접근!' : `−${state.tool.power} 내구도`);
  updateHud();
  if (state.mode === 'won') {
    burst(.5, .53, '#ffcc77', 70);
    audio.fx('win');
    finish();
  }
}

function catchChunk(id) {
  if (mode !== 'playing') return;
  const chunk = state.debris.find(piece => piece.id === id);
  if (!chunk) return;
  const before = state.score;
  if (!intercept(state, id)) return;
  const { x, y } = project(chunk);
  audio.fx('catch');
  burst(x, y, '#ffdf84', 18);
  announce(`+${state.score - before} · 콤보 ×${state.combo}`);
  updateHud();
  updateTargets();
}

function catchClosest() {
  const chunk = state?.debris[0];
  if (chunk) catchChunk(chunk.id);
}

function finish() {
  setMode(state.mode);
  updateTargets();
  get('panel-title').textContent = mode === 'won' ? '스테이지 클리어!' : '게임 오버';
  get('panel-stats').textContent = `${state.score.toLocaleString('ko-KR')}점 · 건물 타격 ${state.hits}회 · 파편 ${state.caught}개 쳐냄`;
  get('resume').hidden = true;
  if (mode === 'won') setTimeout(() => { if (mode === 'won' && !panel.open) panel.showModal(); }, reduceMotion ? 0 : 470);
  else panel.showModal();
}

function pause(showPanel = true) {
  if (mode !== 'playing') return;
  setMode('paused');
  if (!showPanel) return;
  get('panel-title').textContent = '일시정지';
  get('panel-stats').textContent = state.stage.name;
  get('resume').hidden = false;
  panel.showModal();
}

function resume() {
  if (mode !== 'paused') return;
  if (panel.open) panel.close();
  setMode('playing');
  get('hit-button').focus({ preventScroll: true });
}

function updateTargets() {
  const active = new Set(state.debris.map(chunk => chunk.id));
  for (const [id, button] of targets) {
    if (active.has(id)) continue;
    button.remove();
    targets.delete(id);
  }
  for (const chunk of state.debris) {
    let button = targets.get(chunk.id);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.className = 'chunk';
      button.tabIndex = -1;
      button.setAttribute('aria-label', '날아오는 파편 쳐내기');
      button.addEventListener('pointerdown', event => {
        if (event.button === 0) catchChunk(chunk.id);
      });
      button.addEventListener('click', () => catchChunk(chunk.id));
      targets.set(chunk.id, button);
      get('debris-targets').append(button);
    }
    const point = project(chunk);
    button.style.left = `${point.x * 100}%`;
    button.style.top = `${point.y * 100}%`;
    button.style.width = button.style.height = `${Math.round(point.size + 12)}px`;
  }
}

function draw() {
  const width = field.clientWidth;
  const height = field.clientHeight;
  if (!width || !height) return;
  if (field.width !== width || field.height !== height) {
    field.width = width;
    field.height = height;
  }
  ctx.clearRect(0, 0, width, height);
  const scale = .89 + state.hp / state.stage.hp * .11;
  const kick = shake * Math.sin(now / 27);
  const rendered = scene?.draw(state, width, height, scale, kick);
  const size = Math.min(width * .77, height * .80) * scale;
  if (!rendered && state.mode !== 'won') {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(art[state.stage.art], (.5 + kick * .013) * width - size / 2, .55 * height - size / 2, size, size);
  }
  if (!rendered) {
    for (const chunk of state.debris) {
      const point = project(chunk); const image = debrisArt[(chunk.id - 1) % debrisArt.length];
      ctx.save();
      ctx.translate(point.x * width, point.y * height);
      ctx.rotate(point.turn);
      ctx.imageSmoothingEnabled = false; if (image) { const w = point.size * 1.45; ctx.drawImage(image, -w / 2, -w / image.width * image.height / 2, w, w / image.width * image.height); } else { ctx.fillStyle = state.stage.color;
      ctx.fillRect(-point.size / 4, -point.size / 4, point.size / 2, point.size / 2); }
      ctx.restore();
    }
  }
  if (state.hp > 0 && state.hp < state.stage.hp) {
    const count = Math.ceil(6 * (1 - state.hp / state.stage.hp));
    const cracks = [[-.14,-.04],[.10,-.09],[-.06,.08],[.13,.14],[-.15,.19],[.015,.20]];
    ctx.lineWidth = 3;
    for (const [dx, dy] of cracks.slice(0, count)) {
      const x = width * (.5 + kick * .013) + dx * size;
      const y = height * .55 + dy * size;
      ctx.beginPath();
      ctx.strokeStyle = '#231931';
      ctx.moveTo(x, y - 10); ctx.lineTo(x - 6, y); ctx.lineTo(x + 4, y + 3); ctx.lineTo(x, y + 13);
      ctx.stroke();
    }
  }
  for (const part of particles) {
    ctx.globalAlpha = Math.min(1, part.life * 2);
    ctx.fillStyle = part.color;
    ctx.fillRect(width * part.x, height * part.y, part.size, part.size);
  }
  ctx.globalAlpha = flash * .4;
  ctx.fillStyle = '#ff7c61';
  ctx.strokeStyle = '#ff7c61';
  ctx.lineWidth = 14;
  ctx.strokeRect(2, 2, width - 4, height - 4);
  ctx.globalAlpha = 1;
}

function frame(timestamp) {
  now = timestamp;
  const dt = Math.min(.07, (now - (last || now)) / 1000);
  last = now;
  if (mode === 'playing') {
    const damage = tick(state, dt);
    if (damage) {
      flash = 1;
      audio.fx('damage');
      announce(`체력 −${damage}`);
      updateHud();
    }
    if (state.mode === 'lost') finish();
    else updateTargets();
  }
  if (state && mode !== 'intro') {
    if (mode !== 'paused') {
      flash = Math.max(0, flash - dt * 3);
      shake = Math.max(0, shake - dt * 5);
      if (feedbackUntil && now >= feedbackUntil) get('feedback').textContent = '';
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const part = particles[i];
        part.x += part.dx * dt;
        part.y += part.dy * dt;
        part.dy += dt * .5;
        part.life -= dt;
        if (part.life <= 0) particles.splice(i, 1);
      }
    }
    draw();
  }
  requestAnimationFrame(frame);
}

function bindControls() {
  get('start').addEventListener('click', start);
  get('retry').addEventListener('click', start);
  get('home').addEventListener('click', () => { panel.close(); setMode('intro'); get('start').focus(); });
  get('resume').addEventListener('click', resume);
  get('pause-button').addEventListener('click', () => pause());
  for (const id of ['model-hit', 'hit-button']) get(id).addEventListener('click', hit);
  get('catch-button').addEventListener('click', catchClosest);
  get('guide-button').addEventListener('click', () => {
    pausedByGuide = mode === 'playing';
    if (pausedByGuide) pause(false);
    guide.showModal();
  });
  guide.addEventListener('close', () => { if (pausedByGuide) resume(); pausedByGuide = false; });
  panel.addEventListener('cancel', event => {
    event.preventDefault();
    if (mode === 'paused') resume();
  });
  get('sound-button').addEventListener('click', () => {
    muted = !muted;
    audio.mute(muted);
    get('sound-button').textContent = muted ? '소리 꺼짐' : '소리 켜짐';
    get('sound-button').setAttribute('aria-pressed', String(muted));
  });
  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    audio.unlock();
    if (mode !== 'playing' && event.target.closest('button:not(:disabled)')) audio.fx('ui');
  }, true);
  document.addEventListener('keydown', event => {
    if (event.isTrusted) audio.unlock();
    if (guide.open || event.ctrlKey || event.altKey || event.metaKey) return;
    if (mode === 'paused' && event.code === 'KeyP' && !event.repeat) { resume(); return; }
    if (mode !== 'playing' || !['Space', 'KeyE', 'KeyP', 'Escape'].includes(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.code === 'Space') hit();
    else if (event.code === 'KeyE') catchClosest();
    else pause();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
}

async function boot() {
  choices();
  bindControls();
  requestAnimationFrame(frame);
  try {
    await Promise.all(stages.map(async (stage, i) => {
      const image = new Image();
      image.src = `./art/${stage.id}.png`;
      await image.decode();
      art[i] = image;
    }));
  await Promise.all(['blue', 'green', 'purple', 'red', 'sky', 'yellow'].map(async (name, i) => { const image = new Image(); image.src = `./art/debris-${name}.png`; await image.decode(); debrisArt[i] = image; })); } catch {
    get('start').textContent = '에셋 불러오기 실패';
    get('boot-error').textContent = '페이지를 새로고침해 주세요.';
    get('boot-error').hidden = false;
    return;
  }
  ready = true;
  get('start').disabled = false;
  get('start').textContent = '게임 시작';
  try {
    const { createScene } = await import('./view.js');
    scene = createScene(field, art);
  } catch { /* The entire game also works with the Canvas 2D renderer. */ }
}

void boot();
