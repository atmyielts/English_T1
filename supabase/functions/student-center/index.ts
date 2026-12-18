import { serve } from "https://deno.land/std@0.224.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { learnerDate } from "../_shared/learner-day.ts";
import { englishNextActions, planLearnerToday } from "../_shared/learner-today.ts";
import { mockExamType, scaleFor } from "../score-prediction/logic.ts";
import { saveGoals } from "./goals.ts";

type RecordRow = Record<string, unknown>;
type AdapterResult<T> = { ok: true; data: T } | { ok: false; error: string };

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json", ...corsHeaders },
});

const env = (key: string): string => {
  const value = Deno.env.get(key);
  if (!value) throw new Error(`Missing env var: ${key}`);
  return value;
};

const bearer = (req: Request): string | null => {
  const value = req.headers.get("authorization") ?? "";
  return value.toLowerCase().startsWith("bearer ") ? value.slice(7).trim() || null : null;
};

const asRecord = (value: unknown): RecordRow =>
  value && typeof value === "object" && !Array.isArray(value) ? value as RecordRow : {};

const asRows = (value: unknown): RecordRow[] => Array.isArray(value)
  ? value.filter((row): row is RecordRow => !!row && typeof row === "object" && !Array.isArray(row))
  : [];

const text = (value: unknown): string => typeof value === "string" ? value : "";

const settle = async <T>(name: string, task: Promise<T>, timeoutMs = 4_000): Promise<AdapterResult<T>> => {
  let timer: number | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${name} timed out`)), timeoutMs);
    });
    return { ok: true, data: await Promise.race([task, timeout]) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "GET" && req.method !== "POST") return json(405, { error: "Method not allowed" });

  try {
    const token = bearer(req);
    if (!token) return json(401, { error: "Unauthorized" });

    const supabaseUrl = env("SUPABASE_URL");
    const anonKey = env("SUPABASE_ANON_KEY");
    const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
    const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData.user) return json(401, { error: "Unauthorized" });

    const user = authData.user;
    const now = new Date();
    const sb = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    if (req.method === "POST") {
      if (new URL(req.url).searchParams.get("action") !== "save-goals") return json(404, { error: "Not found" });
      const body = await req.json().catch(() => null);
      const result = await saveGoals((name, args) => sb.rpc(name, args), user.id, body);
      return json(result.status, result.body);
    }
    const academyRequest = fetch(`${supabaseUrl}/functions/v1/academy?action=student-dashboard`, {
      headers: { Authorization: `Bearer ${token}`, apikey: anonKey, "x-user-jwt": token },
    }).then(async (response) => {
      if (!response.ok) throw new Error(`Academy returned ${response.status}`);
      return asRecord(await response.json());
    });

    const accessRequest = Promise.all([
      sb.from("entitlements")
        .select("id,resource_type,resource_id,is_active,starts_at,ends_at,usage_limit,usage_count,source,created_at")
        .eq("user_id", user.id)
        .eq("is_active", true)
        .order("created_at", { ascending: false })
        .limit(200),
      sb.from("products").select("id,name,type,status,description,metadata").eq("status", "active").limit(200),
    ]).then(([entitlements, products]) => {
      if (entitlements.error) throw new Error(entitlements.error.message);
      if (products.error) throw new Error(products.error.message);
      return { entitlements: entitlements.data ?? [], products: products.data ?? [] };
    });

    const learningRequest = Promise.all([
      sb.from("learner_language_daily_plans")
        .select("id,plan_date,status,tasks")
        .eq("user_id", user.id)
        .eq("plan_date", learnerDate(now))
        .limit(5),
      sb.from("exam_outcomes")
        .select("id,product_id,experience_id,status,overall_score,overall_band,section_scores,computed_at")
        .eq("user_id", user.id)
        .order("computed_at", { ascending: false })
        .limit(40),
    ]).then(([plans, outcomes]) => {
      const firstError = plans.error ?? outcomes.error;
      if (firstError) throw new Error(firstError.message);
      return { plans: plans.data ?? [], outcomes: outcomes.data ?? [] };
    });

    const todayRequest = Promise.resolve(
      sb.rpc("learner_today_snapshot", { p_user: user.id, p_day: learnerDate(now) }),
    ).then(({ data, error }) => {
      // PGRST202: the function isn't in this database yet, which means the same as switched off.
      if (error && error.code !== "PGRST202") throw new Error(error.message);
      return error ? null : data as unknown;
    });

    const [academy, access, learning, today] = await Promise.all([
      settle("academy", academyRequest),
      settle("access", accessRequest),
      settle("learning", learningRequest),
      settle("today", todayRequest, 3_000),
    ]);

    const partialErrors: Array<{ source: string; message: string; retryable: boolean }> = [];
    if (!academy.ok) partialErrors.push({ source: "academy", message: academy.error, retryable: true });
    if (!access.ok) partialErrors.push({ source: "access", message: access.error, retryable: true });
    if (!learning.ok) partialErrors.push({ source: "learning", message: learning.error, retryable: true });
    if (!today.ok) partialErrors.push({ source: "today", message: today.error, retryable: true });

    const academyData = academy.ok ? academy.data : {};
    const academies = asRows(academyData.academies);
    const classrooms = asRows(academyData.classrooms);
    const academyById = new Map(academies.map((row) => [text(row.id), text(row.name)]));
    const classroomById = new Map(classrooms.map((row) => [text(row.id), row]));

    const products = access.ok ? asRows(access.data.products) : [];
    const productById = new Map(products.map((row) => [text(row.id), row]));
    const entitlements = access.ok ? asRows(access.data.entitlements) : [];
    const entitledProductIds = new Set(
      entitlements.filter((row) => row.resource_type === "product" && row.resource_id).map((row) => text(row.resource_id)),
    );
    const accessRows = [
      ...entitlements.map((row) => {
        const product = productById.get(text(row.resource_id)) ?? {};
        return {
          id: `platform:${text(row.id)}`,
          source: "platform",
          title: text(product.name) || text(row.resource_type) || "Platform access",
          status: row.is_active === true ? "active" : "inactive",
          expires_at: row.ends_at ?? null,
          href: "/account",
        };
      }),
      ...asRows(academyData.entitlements).map((row) => ({
        id: `academy:${text(row.id)}`,
        source: "academy",
        title: academyById.get(text(row.academy_id)) || text(row.capability_key) || "Academy access",
        status: text(row.status) || "active",
        expires_at: row.expires_at ?? null,
        href: `https://academy.schood.online/academy/student/payments?academy_id=${encodeURIComponent(text(row.academy_id))}`,
      })),
    ];

    const services = [
      ...classrooms.map((classroom) => ({
        id: `academy:${text(classroom.id)}`,
        source: "academy",
        kind: "classroom",
        title: text(classroom.name) || "Classroom",
        subtitle: academyById.get(text(classroom.academy_id)) || "Academy",
        status: classroom.is_active === false ? "inactive" : "active",
        href: `https://academy.schood.online/academy/student/classrooms/${encodeURIComponent(text(classroom.id))}?academy_id=${encodeURIComponent(text(classroom.academy_id))}`,
        metadata: { academy_id: classroom.academy_id, classroom_id: classroom.id },
      })),
      ...Array.from(entitledProductIds).map((productId) => {
        const product = productById.get(productId) ?? {};
        const metadata = asRecord(product.metadata);
        return {
          id: `product:${productId}`,
          source: "platform",
          kind: text(product.type) || "product",
          title: text(product.name) || "Learning service",
          subtitle: text(product.description),
          status: "active",
          href: text(metadata.app_url) || "/account",
          metadata: { product_id: productId },
        };
      }),
    ];

    const submissions = asRows(academyData.submissions);
    const submissionByAssignment = new Map(submissions.map((row) => [text(row.assignment_id), row]));
    const nextActions: RecordRow[] = [];
    for (const assignment of asRows(academyData.assignments)) {
      const submission = submissionByAssignment.get(text(assignment.id));
      if (submission && ["submitted", "graded"].includes(text(submission.status))) continue;
      nextActions.push({
        id: `assignment:${text(assignment.id)}`,
        source: "academy",
        kind: "assignment",
        title: text(assignment.title) || "Assignment",
        context: text(classroomById.get(text(assignment.classroom_id))?.name) || "Classroom",
        due_at: assignment.due_at ?? null,
        priority: assignment.due_at && Date.parse(text(assignment.due_at)) < Date.now() ? "urgent" : "normal",
        href: `https://academy.schood.online/academy/student/classrooms/${encodeURIComponent(text(assignment.classroom_id))}?academy_id=${encodeURIComponent(text(assignment.academy_id))}&section=assignments`,
      });
    }
    for (const alert of asRows(academyData.alerts).filter((row) => row.resolved !== true)) {
      nextActions.push({
        id: `alert:${text(alert.id)}`,
        source: "academy",
        kind: "alert",
        title: text(alert.message) || "Academy update needs attention",
        context: academyById.get(text(alert.academy_id)) || "Academy",
        due_at: null,
        priority: text(alert.severity) === "critical" ? "urgent" : "normal",
        href: "https://academy.schood.online/academy/student/updates",
      });
    }
    if (learning.ok) nextActions.push(...englishNextActions(learning.data.plans, now));

    // Null while the Today switch is off; the page then shows next_actions as before.
    const todayPlan = today.ok && today.data
      ? planLearnerToday({
        snapshot: today.data,
        now,
        homework: nextActions.filter((action) => action.kind === "assignment").map((action) => ({
          id: text(action.id).replace(/^assignment:/, ""),
          title: text(action.title),
          context: text(action.context),
          due_at: text(action.due_at) || null,
          href: text(action.href),
        })),
      })
      : null;

    const calendar = asRows(academyData.sessions).map((session) => ({
      id: `session:${text(session.id)}`,
      source: "academy",
      kind: "class_session",
      title: text(session.title) || "Class session",
      context: text(classroomById.get(text(session.classroom_id))?.name) || "Classroom",
      starts_at: session.starts_at,
      ends_at: session.ends_at,
      status: session.status,
      delivery_mode: session.delivery_mode,
      join_available: session.join_available === true,
      join_url: session.join_available === true ? session.join_url ?? null : null,
      href: session.join_available === true && session.join_url
        ? session.join_url
        : `https://academy.schood.online/academy/student/classrooms/${encodeURIComponent(text(session.classroom_id))}?academy_id=${encodeURIComponent(text(session.academy_id))}&section=live`,
    }));

    const communications = [
      ...asRows(academyData.announcements).map((row) => ({
        id: `announcement:${text(row.id)}`,
        source: "academy",
        kind: "announcement",
        title: text(row.title) || "Academy announcement",
        body: text(row.body),
        created_at: row.created_at,
        context: academyById.get(text(row.academy_id)) || "Academy",
      })),
      ...asRows(academyData.messages).map((row) => ({
        id: `message:${text(row.id)}`,
        source: "academy",
        kind: "message",
        title: text(row.sender_type) === "student" ? "Your message" : "Classroom message",
        body: text(row.content),
        created_at: row.created_at,
        context: academyById.get(text(row.academy_id)) || "Academy",
      })),
    ].sort((left, right) => Date.parse(text(right.created_at)) - Date.parse(text(left.created_at))).slice(0, 30);

    const progress: RecordRow[] = [];
    const lessonProgress = asRows(academyData.lesson_progress);
    for (const classroom of classrooms) {
      const rows = lessonProgress.filter((row) => row.classroom_id === classroom.id);
      const completed = rows.filter((row) => row.status === "completed").length;
      progress.push({
        id: `academy:${text(classroom.id)}`,
        source: "academy",
        title: text(classroom.name) || "Classroom",
        completed,
        total: rows.length,
        percent: rows.length ? Math.round(completed / rows.length * 100) : null,
        href: `https://academy.schood.online/academy/student/classrooms/${encodeURIComponent(text(classroom.id))}?academy_id=${encodeURIComponent(text(classroom.academy_id))}&section=progress`,
      });
    }
    if (learning.ok) {
      for (const outcome of asRows(learning.data.outcomes).slice(0, 12)) {
        const product = productById.get(text(outcome.product_id)) ?? {};
        // A score as a share of its exam's scale: SAT 1400 is 88%, not 1400%.
        const band = typeof outcome.overall_band === "number" ? outcome.overall_band : null;
        const score = band ?? (typeof outcome.overall_score === "number" ? outcome.overall_score : null);
        const exam = mockExamType(asRecord(product.metadata) as { slug?: unknown; exam_type?: unknown });
        const max = exam ? scaleFor(exam, band !== null).max : null;
        progress.push({
          id: `outcome:${text(outcome.id)}`,
          source: "test_prep",
          title: text(product.name) || "Assessment",
          completed: 1,
          total: 1,
          percent: score !== null && max ? Math.min(100, Math.max(0, Math.round(score / max * 100))) : null,
          score: outcome.overall_band ?? outcome.overall_score ?? null,
          href: text(asRecord(product.metadata).app_url) || "/account",
        });
      }
    }

    nextActions.sort((left, right) => {
      if (left.priority === "urgent" && right.priority !== "urgent") return -1;
      if (right.priority === "urgent" && left.priority !== "urgent") return 1;
      const leftTime = left.due_at ? Date.parse(text(left.due_at)) : Number.MAX_SAFE_INTEGER;
      const rightTime = right.due_at ? Date.parse(text(right.due_at)) : Number.MAX_SAFE_INTEGER;
      return leftTime - rightTime;
    });

    return json(200, {
      identity: { id: user.id, email: user.email ?? null },
      services,
      next_actions: nextActions.slice(0, 40),
      today: todayPlan,
      calendar: calendar.slice(0, 60),
      progress: progress.slice(0, 40),
      communications,
      access: accessRows,
      partial_errors: partialErrors,
      generated_at: now.toISOString(),
    });
  } catch (error) {
    return json(500, { error: "Failed to load Student Center", detail: error instanceof Error ? error.message : String(error) });
  }
});
