import type { RealtimeSessionCreateRequest } from "openai/resources/realtime/realtime";
import { z } from "zod";
import { failure, failureFromError, failureFromOpenAI, REALTIME_MODEL, TRANSCRIPTION_MODEL } from "@/exam/openai";
import { examinerInstructions, FINISH_TOOL, TURN_DETECTION } from "@/exam/prompts";
import { examSchema } from "@/exam/types";

const bodySchema = z.object({ sdp: z.string().min(1).max(100_000), exam: examSchema });

/**
 * Opens the voice call. The browser sends its WebRTC offer here, and this server forwards it to
 * OpenAI with the API key, so the key never reaches the browser. After that, the audio travels
 * directly between the browser and OpenAI.
 */
export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return failure("missing_key", 500);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("bad_request", 400);
  const { sdp, exam } = body.data;

  const session: RealtimeSessionCreateRequest = {
    type: "realtime",
    model: REALTIME_MODEL,
    instructions: examinerInstructions(exam),
    audio: {
      input: {
        noise_reduction: { type: "near_field" },
        transcription: { model: TRANSCRIPTION_MODEL, language: exam.language },
        turn_detection: TURN_DETECTION,
      },
      output: { voice: "marin" },
    },
    tools: [
      {
        type: "function",
        name: FINISH_TOOL,
        description: "Ends the exam. Call it only after the last answer and the goodbye.",
        parameters: { type: "object", properties: {}, additionalProperties: false },
      },
    ],
  };

  const form = new FormData();
  form.set("sdp", sdp);
  form.set("session", JSON.stringify(session));

  try {
    const response = await fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    const answer = await response.text();
    if (!response.ok) return failureFromOpenAI(response.status, answer);
    return new Response(answer, { headers: { "Content-Type": "application/sdp" } });
  } catch (error) {
    return failureFromError(error);
  }
}
