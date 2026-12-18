// Saving a learner's goals for Today. The database function save_learner_goals
// checks every value and updates each service's own goal in the same transaction;
// this only shapes the request and turns its errors into answers the page can show.

const ERROR_CODES = [
  "invalid_minutes",
  "invalid_rest_days",
  "invalid_tracks",
  "invalid_track",
  "invalid_status",
  "invalid_target",
  "invalid_exam_date",
] as const;

export type GoalsArgs = { p_user: string; p_daily_minutes: number; p_rest_days: number[]; p_tracks: unknown[] };

/** The save request, or null when its shape is wrong. Values are checked by the database. */
export const goalsArgs = (userId: string, body: unknown): GoalsArgs | null => {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const { daily_minutes, rest_days = [], tracks } = body as Record<string, unknown>;
  if (typeof daily_minutes !== "number" || !Number.isInteger(daily_minutes)) return null;
  if (!Array.isArray(rest_days) || rest_days.length > 7 || !rest_days.every((day) => Number.isInteger(day))) return null;
  if (!Array.isArray(tracks) || tracks.length > 4) return null;
  const shaped = tracks.map((track) => {
    if (!track || typeof track !== "object" || Array.isArray(track)) return null;
    const { track: name, target = null, exam_date = null, status = "active" } = track as Record<string, unknown>;
    const ok = typeof name === "string" && (target === null || typeof target === "string") &&
      (exam_date === null || typeof exam_date === "string") && typeof status === "string";
    return ok ? { track: name, target, exam_date, status } : null;
  });
  if (shaped.some((track) => track === null)) return null;
  return { p_user: userId, p_daily_minutes: daily_minutes, p_rest_days: rest_days as number[], p_tracks: shaped };
};

type Rpc = (name: string, args: GoalsArgs) => PromiseLike<{ error: { code?: string; message?: string } | null }>;

export const saveGoals = async (rpc: Rpc, userId: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> }> => {
  const args = goalsArgs(userId, body);
  if (!args) return { status: 400, body: { error: "invalid_request" } };
  const { error } = await rpc("save_learner_goals", args);
  if (!error) return { status: 200, body: { ok: true } };
  const message = error.message ?? "";
  // Not switched on, or the function isn't in this database yet.
  if (message.includes("today_disabled") || error.code === "PGRST202") return { status: 403, body: { error: "today_disabled" } };
  const code = ERROR_CODES.find((candidate) => message.includes(candidate));
  return code ? { status: 400, body: { error: code } } : { status: 503, body: { error: "goals_unavailable" } };
};
