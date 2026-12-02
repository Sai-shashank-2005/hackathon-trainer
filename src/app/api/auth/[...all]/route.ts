import { toNextJsHandler } from "better-auth/next-js";
import type { NextRequest } from "next/server";
import { getAuth } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleAuth(request: NextRequest): Promise<Response> {
  const handler = toNextJsHandler(getAuth());
  const method = request.method.toUpperCase();
  if (method === "GET") return handler.GET(request);
  if (method === "POST") return handler.POST(request);
  if (method === "PATCH") return handler.PATCH(request);
  if (method === "PUT") return handler.PUT(request);
  if (method === "DELETE") return handler.DELETE(request);
  return new Response(null, { status: 405 });
}

export async function GET(request: NextRequest) {
  return handleAuth(request);
}

export async function POST(request: NextRequest) {
  return handleAuth(request);
}

export async function PATCH(request: NextRequest) {
  return handleAuth(request);
}

export async function PUT(request: NextRequest) {
  return handleAuth(request);
}

export async function DELETE(request: NextRequest) {
  return handleAuth(request);
}
