/* Unit tests for Neon Echo Courier pure logic. Run: node --test */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('./logic.js');

/* ---------- delivery state transitions ---------- */

test('new game starts empty-handed with full clock', () => {
  const s = L.createState();
  assert.equal(s.status, 'playing');
  assert.equal(s.carrying, false);
  assert.equal(s.deliveries, 0);
  assert.equal(s.timeLeft, L.START_TIME);
});

test('pickup only works once and only while playing', () => {
  const s = L.createState();
  assert.equal(L.pickUp(s), true);
  assert.equal(s.carrying, true);
  assert.equal(L.pickUp(s), false); // already carrying
});

test('cannot deliver without a package', () => {
  const s = L.createState();
  assert.equal(L.deliver(s), false);
  assert.equal(s.deliveries, 0);
});

test('non-final delivery opens a dialogue and advances the job', () => {
  const s = L.createState();
  L.pickUp(s);
  assert.equal(L.deliver(s), true);
  assert.equal(s.deliveries, 1);
  assert.equal(s.carrying, false);
  assert.equal(s.status, 'dialogue');
  assert.equal(s.currentJob, 1);
});

test('full loop: 3 deliveries with choices in between wins the game', () => {
  const s = L.createState();
  for (let i = 0; i < 2; i++) {
    assert.equal(L.pickUp(s), true);
    assert.equal(L.deliver(s), true);
    assert.equal(s.status, 'dialogue');
    assert.equal(L.applyChoice(s, 'care'), true);
    assert.equal(s.status, 'playing');
  }
  L.pickUp(s);
  L.deliver(s);
  assert.equal(s.deliveries, 3);
  assert.equal(s.status, 'won');
  assert.equal(L.isWon(s), true);
});

/* ---------- dialogue choices ---------- */

test('care choice raises reputation, rush lowers it and buys time', () => {
  const s = L.createState();
  L.pickUp(s); L.deliver(s);
  const t = s.timeLeft;
  assert.equal(L.applyChoice(s, 'rush'), true);
  assert.equal(s.reputation, -1);
  assert.equal(s.timeLeft, t + 10);

  const s2 = L.createState();
  L.pickUp(s2); L.deliver(s2);
  assert.equal(L.applyChoice(s2, 'care'), true);
  assert.equal(s2.reputation, 2);
});

test('choices are rejected outside dialogue and for unknown ids', () => {
  const s = L.createState();
  assert.equal(L.applyChoice(s, 'care'), false);
  L.pickUp(s); L.deliver(s);
  assert.equal(L.applyChoice(s, 'teleport'), false);
  assert.equal(s.status, 'dialogue');
});

/* ---------- dispatcher reactions ---------- */

test('mood tracks reputation bands', () => {
  const s = L.createState();
  assert.equal(L.moodOf(s), 'neutral');
  s.reputation = 2; assert.equal(L.moodOf(s), 'pleased');
  s.reputation = 4; assert.equal(L.moodOf(s), 'proud');
  s.reputation = -2; assert.equal(L.moodOf(s), 'annoyed');
  s.reputation = -5; assert.equal(L.moodOf(s), 'furious');
});

test('collisions cost reputation and change the dispatcher line', () => {
  const s = L.createState();
  const calmLine = L.dispatcherLine(s, 'collision');
  L.registerCollision(s); L.registerCollision(s); L.registerCollision(s);
  assert.equal(s.collisions, 3);
  assert.equal(s.reputation, -3);
  const angryLine = L.dispatcherLine(s, 'collision');
  assert.notEqual(calmLine, angryLine);
  assert.match(angryLine, /demolition derby/);
});

test('delivery lines differ between a proud and a furious dispatcher', () => {
  const happy = L.createState(); happy.reputation = 5;
  const mad = L.createState(); mad.reputation = -5;
  assert.notEqual(
    L.dispatcherLine(happy, 'delivered'),
    L.dispatcherLine(mad, 'delivered')
  );
});

test('dialogue offers exactly the rush and care choices', () => {
  const s = L.createState();
  L.pickUp(s); L.deliver(s);
  const d = L.dialogueFor(s);
  assert.deepEqual(d.choices.map(c => c.id), ['rush', 'care']);
  assert.ok(d.prompt.length > 0);
});

/* ---------- collision detection ---------- */

test('rectsOverlap detects overlap, touching edges and separation', () => {
  const a = { x: 0, y: 0, w: 10, h: 10 };
  assert.equal(L.rectsOverlap(a, { x: 5, y: 5, w: 10, h: 10 }), true);
  assert.equal(L.rectsOverlap(a, { x: 20, y: 0, w: 10, h: 10 }), false);
  assert.equal(L.rectsOverlap(a, { x: 10, y: 0, w: 10, h: 10 }), false); // edges only
  assert.equal(L.rectsOverlap(a, { x: 2, y: 2, w: 3, h: 3 }), true);     // contained
});

test('circleHitsRect for drone vs van', () => {
  const van = { x: 100, y: 100, w: 30, h: 20 };
  assert.equal(L.circleHitsRect({ x: 110, y: 110, r: 12 }, van), true);  // centre inside
  assert.equal(L.circleHitsRect({ x: 95, y: 110, r: 12 }, van), true);   // edge graze
  assert.equal(L.circleHitsRect({ x: 60, y: 60, r: 12 }, van), false);   // far away
});

test('clampToWorld keeps the van inside the map', () => {
  const world = { w: 960, h: 640 };
  const r = L.clampToWorld({ x: -20, y: 700, w: 30, h: 20 }, world);
  assert.equal(r.x, 0);
  assert.equal(r.y, 620);
});

/* ---------- win / lose conditions ---------- */

test('timer expiry with deliveries outstanding loses the shift', () => {
  const s = L.createState();
  L.tick(s, L.START_TIME + 1);
  assert.equal(s.timeLeft, 0);
  assert.equal(s.status, 'lost');
  assert.equal(L.isLost(s), true);
  assert.equal(L.endingFor(s).id, 'shift-lost');
});

test('clock does not run during dialogue', () => {
  const s = L.createState();
  L.pickUp(s); L.deliver(s); // -> dialogue
  const t = s.timeLeft;
  L.tick(s, 30);
  assert.equal(s.timeLeft, t);
  assert.equal(s.status, 'dialogue');
});

test('three different endings are reachable', () => {
  const clean = L.createState();
  clean.deliveries = 3; clean.reputation = 4; clean.collisions = 0;
  assert.equal(L.endingFor(clean).id, 'harbour-legend');

  const chaos = L.createState();
  chaos.deliveries = 3; chaos.collisions = 4; chaos.rushChoices = 2;
  assert.equal(L.endingFor(chaos).id, 'chaos-courier');

  const steady = L.createState();
  steady.deliveries = 3; steady.reputation = 0; steady.collisions = 2;
  assert.equal(L.endingFor(steady).id, 'steady-echo');

  assert.notEqual(L.endingFor(clean).title, L.endingFor(chaos).title);
});
