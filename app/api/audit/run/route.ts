import { NextResponse } from 'next/server';
export const dynamic = 'force-dynamic';
const unavailable = () => NextResponse.json({error:'This experimental endpoint is unavailable in the product preview.'},{status:410});
export const GET = unavailable;
export const POST = unavailable;
export const PUT = unavailable;
export const PATCH = unavailable;
export const DELETE = unavailable;
