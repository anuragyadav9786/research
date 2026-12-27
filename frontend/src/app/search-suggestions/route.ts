import { listFunds } from "@/lib/api";

/** Suggestions for the landing page's search box, fetched by this site's
 * own server. The browser then never calls the backend directly, so they
 * work on preview addresses the backend does not list as allowed. */
export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (term.length < 2) return Response.json({ items: [] });
  try {
    const { items } = await listFunds({ search: term, limit: 6 });
    return Response.json({ items });
  } catch {
    return Response.json({ items: [] }, { status: 502 });
  }
}
