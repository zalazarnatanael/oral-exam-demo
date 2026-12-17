import { vi } from "vitest";
import type { Exam } from "@/exam/types";

export const EXAM: Exam = {
  language: "es",
  document: "El boleto gratis no alcanza para sacar autos de la calle. ".repeat(3),
  questions: ["¿Por qué no alcanza?", "¿Qué pasa con la frecuencia?", "¿Qué harías vos?"],
  criteria: [{ id: "depth", name: "Comprensión", description: "Explica las ideas" }],
};

export const PICTURE = "data:image/jpeg;base64,AAAA";

type SentBody = { model: string; instructions: string; store: boolean; input: unknown };

/** The real OpenAI client runs; only the network is fake. So the tests see what would really be sent. */
export function fakeOpenAI(output: unknown, status = 200) {
  vi.stubEnv("OPENAI_API_KEY", "test-key");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const body =
    status === 200
      ? {
          id: "r1",
          object: "response",
          output: [
            {
              type: "message",
              id: "m1",
              role: "assistant",
              status: "completed",
              content: [{ type: "output_text", text: JSON.stringify(output), annotations: [] }],
            },
          ],
        }
      : { error: { message: "secret detail" } };
  const network = vi.fn<typeof fetch>(async () =>
    Response.json(body, { status, headers: { "x-should-retry": "false" } }),
  );
  vi.stubGlobal("fetch", network);
  return {
    network,
    sent: () => JSON.parse(String(network.mock.calls[0][1]?.body)) as SentBody,
  };
}

export function post(body: unknown): Request {
  return new Request("http://localhost/api", {
    method: "POST",
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
