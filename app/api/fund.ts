// Vercel serverless function: POST /api/fund { address }
import { fund } from "../server/fund.js";

export async function POST(req: Request): Promise<Response> {
  try {
    const { address } = await req.json();
    const r = await fund(address, req.headers.get("x-forwarded-for")?.split(",")[0].trim());
    return Response.json(r.body, { status: r.status });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
