import type { WeeklyGameLeaderboard } from './brazilianGamesApi';

export function getTopFourLeaderboard(leaderboard: WeeklyGameLeaderboard) {
  const entries = leaderboard.entries.filter((entry) => entry.rank <= 4);
  const leaderPoints = entries.find((entry) => entry.rank === 1)?.points;
  const fourthPoints = entries.find((entry) => entry.rank === 4)?.points;
  const currentUser = leaderboard.currentUser;

  return {
    entries,
    leaderPoints,
    pointsToFourth: currentUser && currentUser.rank > 4 && fourthPoints !== undefined
      ? Math.max(0, fourthPoints - currentUser.points + 1)
      : null
  };
}

export function getShareableCurrentUser(leaderboard: WeeklyGameLeaderboard | null) {
  const rank = leaderboard?.currentUser?.rank;
  if (!rank || rank > 3) return undefined;
  return leaderboard.entries.find((entry) => entry.isCurrentUser && entry.rank === rank);
}
