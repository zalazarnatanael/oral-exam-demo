import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { checkEvidence } from "@/exam/evidence";
import { EVALUATION_MODEL, failure, failureFromError, getOpenAI } from "@/exam/openai";
import { evaluationInput, evaluationInstructions } from "@/exam/prompts";
import { draftEvaluationSchema, examSchema, turnSchema } from "@/exam/types";

const bodySchema = z.object({ exam: examSchema, turns: z.array(turnSchema).min(1).max(80) });

export async function POST(request: Request) {
  const openai = getOpenAI();
  if (!openai) return failure("missing_key", 500);

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return failure("bad_request", 400);
  const { exam, turns } = body.data;

  try {
    const response = await openai.responses.parse({
      model: EVALUATION_MODEL,
      instructions: evaluationInstructions(exam),
      input: evaluationInput(exam, turns),
      text: { format: zodTextFormat(draftEvaluationSchema, "draft_evaluation") },
      store: false,
    });
    if (!response.output_parsed) return failureFromError("the model returned no evaluation");
    return Response.json(checkEvidence(response.output_parsed, exam.criteria, turns));
  } catch (error) {
    return failureFromError(error);
  }
}
