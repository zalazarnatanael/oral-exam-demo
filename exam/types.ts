import { z } from "zod";

export const languageSchema = z.enum(["en", "es"]);
export type Language = z.infer<typeof languageSchema>;

export const criterionSchema = z.object({
  id: z.string().min(1).max(40),
  name: z.string().min(1).max(80),
  description: z.string().max(300),
});
export type Criterion = z.infer<typeof criterionSchema>;

export const QUESTION_COUNT = 3;

/** What the AI proposes after reading the document. The teacher can edit every question. */
export const questionsSchema = z.object({
  questions: z.array(z.string().trim().min(1).max(400)).length(QUESTION_COUNT),
});

/** What the teacher configures. The server builds the prompts from this; the browser never sends a prompt. */
export const examSchema = z.object({
  language: languageSchema,
  document: z.string().trim().min(80).max(12_000),
  questions: questionsSchema.shape.questions,
  criteria: z.array(criterionSchema).min(1).max(5),
});
export type Exam = z.infer<typeof examSchema>;

export const turnSchema = z.object({
  id: z.string(),
  role: z.enum(["examiner", "student"]),
  text: z.string().max(8_000),
});
export type Turn = z.infer<typeof turnSchema>;

/** What the model returns for each criterion. Quotes are unverified at this point. */
export const draftEvaluationSchema = z.object({
  summary: z.string(),
  criteria: z.array(
    z.object({
      criterionId: z.string(),
      score: z.number().int().min(0).max(10),
      rationale: z.string(),
      quotes: z.array(z.string()),
    }),
  ),
});
export type DraftEvaluation = z.infer<typeof draftEvaluationSchema>;

export type CheckedQuote = { text: string; verified: boolean };

export type CriterionResult = {
  criterion: Criterion;
  /** null when no quote could be verified: the teacher has to score it. */
  suggestedScore: number | null;
  rationale: string;
  quotes: CheckedQuote[];
};

export type Evaluation = { summary: string; results: CriterionResult[] };
