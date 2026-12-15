import { NextResponse } from 'next/server';
export async function POST() {
  return NextResponse.json({ error: 'Schema changes must be applied through deployment migrations.' }, { status: 410 });
}
