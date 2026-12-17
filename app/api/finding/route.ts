import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { failure, failureFromError, getOpenAI, OBSERVATION_MODEL } from "@/exam/openai";
import { findingInput, findingInstructions } from "@/exam/prompts";
import { cameraSignalSchema, findingSchema, MAX_REVIEW_FRAMES } from "@/exam/supervision";
import { languageSchema } from "@/exam/types";

const bodySchema = z.object({
  language: languageSchema,
  frames: z.array(z.string().startsWith("data:image/jpeg;base64,").max(400_000)).min(1).max(MAX_REVIEW_FRAMES),
  said: z.string().max(8_000).nullable(),
  signal: cameraSignalSchema.nullable(),
});

/** The second look at one moment of the recording. The teacher reads it; the evaluation never does. */
export async function POST(request: Request) {
  const openai = getOpenAI();
  if (!openai) return failure("missing_key", 500);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("bad_request", 400);
  const { language, frames, said, signal } = body.data;

  try {
    const response = await openai.responses.parse({
      model: OBSERVATION_MODEL,
      instructions: findingInstructions(language),
      input: [
        {
          role: "user",
          content: [
            { type: "input_text", text: findingInput(said, signal) },
            ...frames.map((image_url) => ({ type: "input_image" as const, image_url, detail: "auto" as const })),
          ],
        },
      ],
      text: { format: zodTextFormat(findingSchema, "finding") },
      store: false,
    });
    if (!response.output_parsed) return failureFromError("the model returned no finding");
    return Response.json(response.output_parsed);
  } catch (error) {
    return failureFromError(error);
  }
}
