import { zodTextFormat } from "openai/helpers/zod";
import { EVALUATION_MODEL, failure, failureFromError, getOpenAI } from "@/exam/openai";
import { questionsInstructions } from "@/exam/prompts";
import { examSchema, questionsSchema } from "@/exam/types";

const bodySchema = examSchema.pick({ language: true, document: true });

/** Reads the document and proposes the exam questions. The teacher edits them before the exam. */
export async function POST(request: Request) {
  const openai = getOpenAI();
  if (!openai) return failure("missing_key", 500);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("bad_request", 400);

  try {
    const response = await openai.responses.parse({
      model: EVALUATION_MODEL,
      instructions: questionsInstructions(body.data.language),
      input: `<document>\n${body.data.document}\n</document>`,
      text: { format: zodTextFormat(questionsSchema, "exam_questions") },
      store: false,
    });
    if (!response.output_parsed) return failureFromError("the model returned no questions");
    return Response.json(response.output_parsed);
  } catch (error) {
    return failureFromError(error);
  }
}
