import assert from 'node:assert/strict';
import test from 'node:test';
import { IdiomTetrisEngine } from '../src/games/IdiomTetrisEngine';
import { getShareableCurrentUser, getTopFourLeaderboard } from '../src/lib/brazilianGamesLeaderboard';
import { getBrazilianGamesWeekStart } from '../src/lib/brazilianGamesTime';
import type { WeeklyGameLeaderboard } from '../src/lib/brazilianGamesApi';

test('weekly ranking changes at Sunday midnight in São Paulo', () => {
  assert.equal(getBrazilianGamesWeekStart(new Date('2026-12-27T02:59:59Z')), '2026-12-20');
  assert.equal(getBrazilianGamesWeekStart(new Date('2026-12-27T03:00:00Z')), '2026-12-27');
});

test('shows only the top four and the points needed to pass fourth place', () => {
  const leaderboard: WeeklyGameLeaderboard = {
    weekStart: '2026-12-27',
    entries: [90, 80, 70, 60, 50].map((points, index) => ({
      name: `Aluno ${index + 1}`, points, rank: index + 1, isCurrentUser: index === 4
    })),
    currentUser: { rank: 5, points: 50, pointsToTopTen: 0 }
  };
  const result = getTopFourLeaderboard(leaderboard);
  assert.equal(result.entries.length, 4);
  assert.equal(result.leaderPoints, 90);
  assert.equal(result.pointsToFourth, 11);
});

test('tied scores below fourth need one point and fewer players need no gap', () => {
  const leaderboard: WeeklyGameLeaderboard = {
    weekStart: '2026-12-27',
    entries: [90, 80, 70, 60].map((points, index) => ({
      name: `Aluno ${index + 1}`, points, rank: index + 1, isCurrentUser: false
    })),
    currentUser: { rank: 5, points: 60, pointsToTopTen: 0 }
  };
  assert.equal(getTopFourLeaderboard(leaderboard).pointsToFourth, 1);
  assert.equal(getTopFourLeaderboard({ ...leaderboard, entries: leaderboard.entries.slice(0, 3) }).pointsToFourth, null);
});

test('empty ranking has no leader or fourth-place gap', () => {
  const result = getTopFourLeaderboard({ weekStart: '2026-12-27', entries: [], currentUser: null });
  assert.deepEqual(result.entries, []);
  assert.equal(result.leaderPoints, undefined);
  assert.equal(result.pointsToFourth, null);
});

test('only the current top three can share their ranking', () => {
  const entries = [1, 2, 3, 4].map((rank) => ({
    name: `Aluno ${rank}`, points: 100 - rank, rank, isCurrentUser: rank === 3
  }));
  const leaderboard: WeeklyGameLeaderboard = {
    weekStart: '2026-12-27', entries, currentUser: { rank: 3, points: 97, pointsToTopTen: 0 }
  };
  assert.equal(getShareableCurrentUser(leaderboard)?.rank, 3);
  assert.equal(getShareableCurrentUser({ ...leaderboard, currentUser: { rank: 4, points: 96, pointsToTopTen: 0 } }), undefined);
  assert.equal(getShareableCurrentUser({ ...leaderboard, currentUser: null }), undefined);
  assert.equal(getShareableCurrentUser(null), undefined);
});

test('starts with a 10 by 20 board and one four-cell piece', () => {
  const engine = new IdiomTetrisEngine();
  const snapshot = engine.snapshot();

  assert.equal(snapshot.cells.length, 20);
  assert.ok(snapshot.cells.every((row) => row.length === 10));
  assert.equal(snapshot.cells.flat().filter((cell) => cell !== 0).length, 4);
  assert.equal(snapshot.gameOver, false);
  assert.equal(snapshot.linesCleared, 0);
});

test('wall movement and rotation keep the active piece inside the board', () => {
  const engine = new IdiomTetrisEngine();
  let snapshot = engine.snapshot();

  for (let moveIndex = 0; moveIndex < 30; moveIndex += 1) {
    snapshot = engine.moveHorizontally(-1);
  }
  snapshot = engine.rotatePiece();

  assert.equal(snapshot.cells.length, 20);
  assert.ok(snapshot.cells.every((row) => row.length === 10));
  assert.equal(snapshot.cells.flat().filter((cell) => cell !== 0).length, 4);
});

test('hard drop locks a piece and spawns the next piece', () => {
  const engine = new IdiomTetrisEngine();
  const snapshot = engine.hardDrop();

  assert.equal(snapshot.cells.flat().filter((cell) => cell !== 0).length, 8);
  assert.equal(snapshot.gameOver, false);
});

test('repeated drops never produce malformed board dimensions or cell values', () => {
  const engine = new IdiomTetrisEngine();
  let snapshot = engine.snapshot();

  for (let dropIndex = 0; dropIndex < 100 && !snapshot.gameOver; dropIndex += 1) {
    snapshot = engine.hardDrop();
    assert.equal(snapshot.cells.length, 20);
    assert.ok(snapshot.cells.every((row) => row.length === 10));
    assert.ok(snapshot.cells.flat().every((cell) => Number.isInteger(cell) && cell >= 0 && cell <= 7));
  }
});