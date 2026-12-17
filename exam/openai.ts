import "server-only";
import OpenAI, { APIError } from "openai";

export const REALTIME_MODEL = process.env.REALTIME_MODEL || "gpt-realtime-2.1";
export const EVALUATION_MODEL = process.env.EVALUATION_MODEL || "gpt-6.3-astra";
export const OBSERVATION_MODEL = process.env.OBSERVATION_MODEL || EVALUATION_MODEL;
export const TRANSCRIPTION_MODEL = process.env.TRANSCRIPTION_MODEL || "gpt-4o-transcribe";

export type ApiFailure = "missing_key" | "bad_request" | "invalid_key" | "no_credit" | "openai_error";

export function getOpenAI(): OpenAI | null {
  return process.env.OPENAI_API_KEY ? new OpenAI() : null;
}

export function failure(code: ApiFailure, status: number): Response {
  return Response.json({ error: code }, { status });
}

/** The details go to the server log. The browser only gets a code it can translate. */
export function failureFromOpenAI(status: number | undefined, detail: unknown): Response {
  console.error("[openai]", status, detail);
  if (status === 401) return failure("invalid_key", 502);
  if (status === 429) return failure("no_credit", 502);
  return failure("openai_error", 502);
}

export function failureFromError(error: unknown): Response {
  return failureFromOpenAI(
    error instanceof APIError ? error.status : undefined,
    error instanceof Error ? error.message : error,
  );
}
