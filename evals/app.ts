const APP_URL = process.env.EVAL_URL || "http://127.0.0.1:3000";
/** The same case can get a different answer each time, so one run proves little. */
export const RUNS = Number(process.env.EVAL_RUNS) || 3;

/** Uses the running app, as a browser does. So the evals measure the real system and never need the key. */
export async function ask<T>(path: string, body: object): Promise<T> {
  const response = await fetch(APP_URL + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!response) throw new Error(`The app does not answer at ${APP_URL}. Start it with "npm run dev", or set EVAL_URL.`);
  if (!response.ok) throw new Error(`${path}: ${response.status} ${await response.text()}`);
  return (await response.json()) as T;
}

export async function repeat<T>(run: () => Promise<T>): Promise<T[]> {
  return Promise.all(Array.from({ length: RUNS }, run));
}
