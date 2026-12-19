// A failed response does not tell us whether the transaction committed.
// Never replay a move automatically or resurrect a previous failed try.
export async function recoverMove(api, puzzleId, attemptId) {
  const task = await api(`/puzzles/${puzzleId}/`);
  const { user } = await api("/auth/me/");
  if (!user) throw new Error("Session unavailable");
  const finished = task.last_finished?.id === attemptId ? task.last_finished : null;
  const attempt = task.attempt ?? finished;
  const { rating, level, onboarding } = user;
  return { task, attempt, fen: attempt?.fen ?? task.position_fen, progress: { rating, level, onboarding } };
}
