// A Schood activity an Academy assignment can point at. Pure: used by the
// Academy app (to link an activity from its address) and by the practice
// functions (to find assignments linked to what a learner just finished).

export type SchoodActivityService = "english_hub" | "ielts_practice" | "sat_practice";

export type SchoodActivity = {
  service: SchoodActivityService;
  /** Stable path-like reference: `reading/<slug>`, `library/<slug>`, `short-set/<slug>`. */
  ref: string;
};

export const ENGLISH_HUB_SKILLS = ["reading", "listening", "grammar", "writing", "speaking", "vocabulary", "immersion"] as const;

const SLUG = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;
const ORIGINS: Record<SchoodActivityService, string> = {
  english_hub: "https://english.schood.online",
  ielts_practice: "https://practice.ielts.schood.online",
  sat_practice: "https://practice.sat.schood.online",
};

const slugOk = (value: string | null | undefined): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 120 && SLUG.test(value);

/** Validates a stored or submitted activity; returns null for anything else. */
export function normalizeSchoodActivity(value: unknown): SchoodActivity | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { service, ref } = value as Record<string, unknown>;
  if (typeof ref !== "string") return null;
  const [kind, slug, extra] = ref.split("/");
  if (extra !== undefined || !slugOk(slug)) return null;
  if (service === "english_hub" && (ENGLISH_HUB_SKILLS as readonly string[]).includes(kind)) return { service, ref };
  if (service === "ielts_practice" && kind === "library") return { service, ref };
  if (service === "sat_practice" && kind === "short-set") return { service, ref };
  return null;
}

/**
 * Reads an activity from the address a teacher copies out of English Hub, IELTS
 * Practice or SAT Practice. Only the live Schood hosts are accepted.
 */
export function schoodActivityFromUrl(input: string): SchoodActivity | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean).map((part) => {
    try {
      return decodeURIComponent(part).toLowerCase();
    } catch {
      return "";
    }
  });
  if (host === "english.schood.online" && parts.length === 2) {
    return normalizeSchoodActivity({ service: "english_hub", ref: `${parts[0]}/${parts[1]}` });
  }
  // Old skill subdomains (reading.english.schood.online/<slug>) redirect to the hub path.
  const skillHost = /^([a-z]+)\.english\.schood\.online$/.exec(host);
  if (skillHost && parts.length === 1) {
    return normalizeSchoodActivity({ service: "english_hub", ref: `${skillHost[1]}/${parts[0]}` });
  }
  if (host === "practice.ielts.schood.online" && parts.length === 2 && parts[0] === "library") {
    return normalizeSchoodActivity({ service: "ielts_practice", ref: `library/${parts[1]}` });
  }
  if (host === "practice.sat.schood.online" && parts.length === 1 && parts[0] === "short-sets") {
    return normalizeSchoodActivity({ service: "sat_practice", ref: `short-set/${(url.searchParams.get("set") ?? "").toLowerCase()}` });
  }
  return null;
}

/** The learner-facing address that opens the activity. */
export function schoodActivityUrl(activity: SchoodActivity): string {
  const [kind, slug] = activity.ref.split("/");
  if (activity.service === "sat_practice") return `${ORIGINS.sat_practice}/short-sets?set=${encodeURIComponent(slug)}`;
  if (activity.service === "ielts_practice") return `${ORIGINS.ielts_practice}/library/${encodeURIComponent(slug)}`;
  return `${ORIGINS.english_hub}/${kind}/${encodeURIComponent(slug)}`;
}
