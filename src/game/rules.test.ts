import assert from 'node:assert/strict';
import test from 'node:test';
import {
  armorFace,
  clampHealth,
  creditGems,
  debitGems,
  driveSpeed,
  labelBlockedByHud,
  matchWinner,
  resolveHitDamage,
  tankPart,
  upgradeFirepower,
} from './rules.ts';

test('health never goes below zero or above max', () => {
  assert.equal(clampHealth(-20, 100), 0);
  assert.equal(clampHealth(140, 100), 100);
  assert.equal(clampHealth(40, 100), 40);
  assert.equal(clampHealth(Number.NaN, 100), 0);
});

test('gems reject negative, zero, and non-finite credits', () => {
  assert.equal(creditGems(245, -50), 245);
  assert.equal(creditGems(245, 0), 245);
  assert.equal(creditGems(245, Number.NaN), 245);
  assert.equal(creditGems(245, 10.9), 255);
});

test('spending gems cannot overdraw', () => {
  assert.equal(debitGems(50, 80), null);
  assert.equal(debitGems(50, -1), null);
  assert.equal(debitGems(100, 40), 60);
});

test('upgrade spends once and stops at the cap', () => {
  const first = upgradeFirepower(2, 100, 245);
  assert.deepEqual(first, { gems: 145, level: 3, cost: 140 });
  assert.equal(upgradeFirepower(2, 100, 50), null);
  assert.equal(upgradeFirepower(10, 100, 9999), null);
});

test('match winner follows the higher team score', () => {
  assert.equal(matchWinner(3, 1), 'blue');
  assert.equal(matchWinner(1, 4), 'red');
  assert.equal(matchWinner(2, 2), 'draw');
});

test('reverse is slower than forward and boost does not apply backwards', () => {
  assert.equal(driveSpeed(1, 10, false), 10);
  assert.equal(driveSpeed(-1, 10, false), -6);
  assert.equal(driveSpeed(1, 10, true), 15.5);
  assert.equal(driveSpeed(-1, 10, true), -6);
  assert.equal(driveSpeed(0.5, 8, false), 4);
});

test('armor facing follows the shell travel relative to the hull', () => {
  assert.equal(armorFace(0, 1, 0, -1), 'front');
  assert.equal(armorFace(0, 1, 0, 1), 'rear');
  assert.equal(armorFace(0, 1, 1, 0), 'side');
  assert.equal(armorFace(0, 1, 1, -0.2), 'side');
  assert.equal(armorFace(0, 1, -0.2, -0.98), 'front');
  assert.equal(armorFace(0, 1, 0.2, 0.98), 'rear');
});

test('hit part depends on where the shell meets the tank', () => {
  assert.equal(tankPart(0, 0.8, 0.2), 'hull');
  assert.equal(tankPart(0, 1.6, 0), 'turret');
  assert.equal(tankPart(1.1, 0.3, 0), 'track');
  assert.equal(tankPart(0.1, 1.5, 1.4), 'gun');
});

test('each hit removes a fixed share of maximum health by face', () => {
  assert.equal(resolveHitDamage(120, 0, 'hull', 'front'), 24);
  assert.equal(resolveHitDamage(120, 0, 'turret', 'side'), 60);
  assert.equal(resolveHitDamage(120, 0, 'hull', 'rear'), 96);
  assert.equal(resolveHitDamage(100, 0, 'gun', 'front'), 20);
  assert.equal(resolveHitDamage(100, 0, 'track', 'side'), 50);
  assert.equal(resolveHitDamage(100, 0, 'hull', 'rear'), 80);
  assert.equal(resolveHitDamage(0, 0, 'hull', 'rear'), 0);
});

test('world labels hide when they fall inside HUD bands', () => {
  assert.equal(labelBlockedByHud(40, 400, 0.5, 1920, 1080), true);
  assert.equal(labelBlockedByHud(1800, 400, 0.5, 1920, 1080), true);
  assert.equal(labelBlockedByHud(960, 40, 0.5, 1920, 1080), true);
  assert.equal(labelBlockedByHud(960, 540, 0.5, 1920, 1080), false);
  assert.equal(labelBlockedByHud(960, 540, -0.2, 1920, 1080), true);
});
