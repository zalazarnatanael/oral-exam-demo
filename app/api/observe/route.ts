import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { failure, failureFromError, getOpenAI, OBSERVATION_MODEL } from "@/exam/openai";
import { OBSERVATION_INSTRUCTIONS } from "@/exam/prompts";
import { cameraCheckSchema, FRAMES_PER_CHECK } from "@/exam/supervision";

const bodySchema = z.object({
  frames: z.array(z.string().startsWith("data:image/jpeg;base64,").max(300_000)).length(FRAMES_PER_CHECK),
});

/** Looks at a few camera pictures. It does not know the exam, and the evaluation never sees its answer. */
export async function POST(request: Request) {
  const openai = getOpenAI();
  if (!openai) return failure("missing_key", 500);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("bad_request", 400);

  try {
    const response = await openai.responses.parse({
      model: OBSERVATION_MODEL,
      instructions: OBSERVATION_INSTRUCTIONS,
      input: [
        {
          role: "user",
          content: body.data.frames.map((image_url) => ({ type: "input_image", image_url, detail: "auto" })),
        },
      ],
      text: { format: zodTextFormat(cameraCheckSchema, "camera_check") },
      store: false,
    });
    if (!response.output_parsed) return failureFromError("the model returned no camera check");
    return Response.json(response.output_parsed);
  } catch (error) {
    return failureFromError(error);
  }
}
