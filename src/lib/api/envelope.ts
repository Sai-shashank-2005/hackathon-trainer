import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
}

export interface ResponseMeta {
  request_id: string;
  pagination?: PaginationMeta;
}

/**
 * Generates a unique request identifier for tracing and error correlation.
 */
export function createRequestId(): string {
  return `req_${crypto.randomUUID()}`;
}

/**
 * Standard success JSON response envelope.
 */
export function jsonSuccess<T>(
  data: T,
  meta: ResponseMeta,
  status = 200
): NextResponse<{ data: T; meta: ResponseMeta }> {
  return NextResponse.json({ data, meta }, { status });
}

/**
 * Maps AppError, ZodError, or unknown errors into the standard error envelope.
 */
export function jsonError(err: unknown, requestId: string): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          request_id: requestId,
        },
      },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed.",
          details: err.issues.map((issue) => ({
            field: issue.path.join(".") || "body",
            issue: issue.message,
          })),
          request_id: requestId,
        },
      },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected error occurred.",
        request_id: requestId,
      },
    },
    { status: 500 }
  );
}
