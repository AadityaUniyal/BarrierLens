import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ error: 'Jobs are executed by the dedicated worker process. HTTP execution is disabled.' }, { status: 410 });
}
export const GET = POST;
