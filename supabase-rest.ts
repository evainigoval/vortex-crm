export type QueryResult<T> = { rows: T[]; error: string | null };

export async function selectRows<T extends Record<string, unknown>>(
  relation: string,
  filters: Record<string, string> = {},
): Promise<QueryResult<T>> {
  const projectUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const anonKey = process.env.SUPABASE_ANON_KEY;
  if (!projectUrl || !anonKey) {
    return { rows: [], error: "Supabase is not connected. Add SUPABASE_URL and SUPABASE_ANON_KEY in the deployment environment." };
  }

  const query = new URLSearchParams({ select: "*", ...filters });
  try {
    const response = await fetch(`${projectUrl}/rest/v1/${encodeURIComponent(relation)}?${query}`, {
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}` },
      cache: "no-store",
    });
    if (!response.ok) {
      const body = await response.text();
      return { rows: [], error: `Supabase returned ${response.status}: ${body.slice(0, 220)}` };
    }
    return { rows: (await response.json()) as T[], error: null };
  } catch {
    return { rows: [], error: "Supabase could not be reached. Check the project URL and connection." };
  }
}

export function numberValue(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function euro(value: unknown): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(numberValue(value));
}

export function shortDate(value: unknown): string {
  if (!value) return "—";
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" }).format(date);
}

export function safeText(value: unknown, fallback = "—"): string {
  return value == null || value === "" ? fallback : String(value);
}
