import { auth } from '@/lib/auth';
import { toNextJsHandler } from 'better-auth/next-js';
const handlers = toNextJsHandler(auth.handler);
function unavailable() { return process.env.NODE_ENV === 'production' && !process.env.BETTER_AUTH_SECRET; }
export async function GET(req: Request) { if (unavailable()) return Response.json({error:'Authentication is not configured'}, {status:503}); return handlers.GET(req); }
export async function POST(req: Request) { if (unavailable()) return Response.json({error:'Authentication is not configured'}, {status:503}); return handlers.POST(req); }
