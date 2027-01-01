import assert from 'node:assert/strict';
import test from 'node:test';
import { stages, tools, newRound, strike, tick, intercept, project } from '../dist/rules.mjs';

test('every theme and tool clears after its displayed number of successful strikes', () => {
  for (const stage of stages) {
    for (const tool of tools) {
      const state = newRound(stage, tool);
      assert.ok(strike(state));
      assert.equal(strike(state), false);
      while (state.mode === 'playing') {
        for (const chunk of [...state.debris]) intercept(state, chunk.id);
        tick(state, tool.delay + .01);
        assert.ok(strike(state));
      }
      assert.equal(state.mode, 'won');
      assert.equal(state.hits, Math.ceil(stage.hp / tool.power));
      assert.equal(state.life, 5);
      assert.equal(state.hp, 0);
      assert.ok(state.score > stage.hp * 15);
    }
  }
});

test('debris grows toward the player, can score only once, and missed pieces end the round', () => {
  const state = newRound(stages[2], tools[1]);
  const launch = () => {
    while (!state.debris.length) {
      strike(state, () => .75);
      tick(state, state.tool.delay + .01);
    }
    for (const extra of state.debris.slice(1)) intercept(state, extra.id);
    return state.debris[0];
  };
  const chunk = launch();
  const beginning = project(chunk);
  tick(state, .6);
  assert.ok(project(chunk).z > beginning.z && project(chunk).size > beginning.size);
  const score = state.score;
  assert.equal(intercept(state, chunk.id), true);
  assert.equal(intercept(state, chunk.id), false);
  assert.equal(state.score, score + state.tool.bonus);
  intercept(state, launch().id);
  assert.equal(state.combo, 4);
  assert.equal(state.caught, 4);
  for (let i = 0; i < 5; i += 1) {
    const missed = launch();
    assert.equal(tick(state, missed.duration), 1);
    assert.equal(state.combo, 0);
  }
  assert.equal(state.mode, 'lost');
  assert.equal(state.life, 0);
  assert.equal(state.debris.length, 0);
});
