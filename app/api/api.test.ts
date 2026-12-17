import { describe, expect, it, vi } from "vitest";
import { EXAM, fakeOpenAI, PICTURE, post } from "@/testing/openai";
import { POST as evaluate } from "./evaluate/route";
import { POST as finding } from "./finding/route";
import { POST as observe } from "./observe/route";
import { POST as questions } from "./questions/route";
import { POST as session } from "./session/route";

const turns = [
  { id: "q", role: "examiner", text: "¿Por qué no alcanza?" },
  { id: "a", role: "student", text: "Porque la gente elige el auto por el tiempo." },
];
const THREE_PICTURES = [PICTURE, PICTURE, PICTURE];

const ROUTES = [
  { name: "session", handler: session, body: { sdp: "offer", exam: EXAM } },
  { name: "questions", handler: questions, body: { language: "es", document: EXAM.document } },
  { name: "evaluate", handler: evaluate, body: { exam: EXAM, turns } },
  { name: "observe", handler: observe, body: { frames: THREE_PICTURES } },
  { name: "finding", handler: finding, body: { language: "es", frames: [PICTURE], said: "Hola", signal: "phone" } },
];

describe.each(ROUTES)("every route: $name", ({ handler, body }) => {
  it("says that the key is missing and does not call OpenAI", async () => {
    const { network } = fakeOpenAI({});
    vi.stubEnv("OPENAI_API_KEY", "");
    const response = await handler(post(body));
    expect(await response.json()).toEqual({ error: "missing_key" });
    expect(network).not.toHaveBeenCalled();
  });

  it.each(["not json", {}])("rejects bad data before spending money: %j", async (bad) => {
    const { network } = fakeOpenAI({});
    const response = await handler(post(bad));
    expect(response.status).toBe(400);
    expect(network).not.toHaveBeenCalled();
  });

  it.each([
    [401, "invalid_key"],
    [429, "no_credit"],
    [500, "openai_error"],
  ])("turns a %i from OpenAI into a code, without its details", async (status, code) => {
    fakeOpenAI({}, status);
    const response = await handler(post(body));
    expect(response.status).toBe(502);
    expect(await response.text()).toBe(JSON.stringify({ error: code }));
  });
});

describe("evaluate", () => {
  const draft = (quote: string) => ({
    summary: "Bien",
    criteria: [{ criterionId: "depth", score: 8, rationale: "Explica", quotes: [quote] }],
  });

  it("keeps a score with a real quote, and OpenAI does not store the exam", async () => {
    const { sent } = fakeOpenAI(draft("la gente elige el auto"));
    const result = await (await evaluate(post({ exam: EXAM, turns }))).json();
    expect(result.results[0]).toMatchObject({ suggestedScore: 8, quotes: [{ verified: true }] });
    expect(sent().store).toBe(false);
  });

  it("removes the score when the model invents the quote", async () => {
    fakeOpenAI(draft("yo diseñé todo el sistema"));
    const result = await (await evaluate(post({ exam: EXAM, turns }))).json();
    expect(result.results[0].suggestedScore).toBeNull();
  });

  it("drops anything about supervision that reaches it, so it cannot change a grade", async () => {
    const { sent } = fakeOpenAI(draft("la gente elige el auto"));
    await evaluate(post({ exam: { ...EXAM, moments: ["SIGNAL"] }, turns, observations: ["SIGNAL"] }));
    expect(JSON.stringify(sent())).not.toContain("SIGNAL");
  });
});

describe("questions", () => {
  it("does not accept fewer questions than the exam needs", async () => {
    fakeOpenAI({ questions: ["¿Sólo una?"] });
    expect((await questions(post({ language: "es", document: EXAM.document }))).status).toBe(502);
  });
});

describe("camera", () => {
  it("accepts only pictures inside the request, never an address to download", async () => {
    const { network } = fakeOpenAI({ signals: [] });
    const frames = [PICTURE, PICTURE, "https://example.com/a.jpg"];
    expect((await observe(post({ frames }))).status).toBe(400);
    expect(network).not.toHaveBeenCalled();
  });

  it("does not pass on a signal outside the closed list", async () => {
    fakeOpenAI({ signals: [{ kind: "nervous", frame: 1 }] });
    expect((await observe(post({ frames: THREE_PICTURES }))).status).toBe(502);
  });

  it("sends the second look the pictures, the words and the signal", async () => {
    const { sent } = fakeOpenAI({ strength: "possible", whatIsVisible: "x", otherExplanation: "y" });
    const body = { language: "es", frames: [PICTURE, PICTURE], said: "Mi respuesta", signal: "notes" };
    expect(await (await finding(post(body))).json()).toMatchObject({ strength: "possible" });
    const input = JSON.stringify(sent().input);
    expect(input.match(/input_image/g)).toHaveLength(2);
    expect(input).toContain("Mi respuesta");
    expect(input).toContain("notes");
  });
});

describe("session", () => {
  it("adds the key on the server and returns the answer of the call", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    const network = vi.fn<typeof fetch>(async () => new Response("sdp-answer"));
    vi.stubGlobal("fetch", network);
    const response = await session(post({ sdp: "offer", exam: EXAM }));
    expect(await response.text()).toBe("sdp-answer");
    const init = network.mock.calls[0][1];
    expect(init?.headers).toEqual({ Authorization: "Bearer test-key" });
    const config = JSON.parse(String((init?.body as FormData).get("session")));
    for (const question of EXAM.questions) expect(config.instructions).toContain(question);
  });
});
