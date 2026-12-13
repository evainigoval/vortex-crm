import { selectRows } from "../../../../lib/supabase-rest";

const views: Record<string, string> = {
  "free-to-paid": "v_free_to_paid_segment",
  winback: "v_winback_segment",
};

export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = views[slug];
  if (!view) return new Response("Unknown segment", { status: 404 });
  const result = await selectRows<Record<string, unknown>>(view, { order: "contact_id.asc", limit: "5000" });
  if (result.error) return new Response(result.error, { status: 503 });
  const columns = ["contact_id", "email", "first_name", "last_name"] as const;
  const escape = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const body = [columns.join(","), ...result.rows.map((row) => columns.map((column) => escape(row[column])).join(","))].join("\r\n");
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${slug}-consented.csv"`, "Cache-Control": "no-store" } });
}
