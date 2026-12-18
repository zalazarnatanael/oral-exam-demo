import { safeNext } from "@/access/access";

export default async function AccessPage({ searchParams }: PageProps<"/access">) {
  const { next, wrong } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 py-16">
      <h1 className="text-2xl font-semibold tracking-tight">Viva</h1>
      <p className="mt-1 text-sm text-muted">Oral exams with AI. The teacher decides.</p>
      <form method="post" action="/api/access" className="mt-8 flex flex-col gap-3">
        <input type="hidden" name="next" value={safeNext(next)} />
        <label htmlFor="password" className="text-sm font-medium">
          Password · Clave
        </label>
        <input
          id="password"
          name="password"
          type="password"
          required
          autoFocus
          autoComplete="current-password"
          aria-invalid={wrong ? true : undefined}
          aria-describedby={wrong ? "wrong" : undefined}
          className="rounded-lg border border-line bg-surface px-3 py-2"
        />
        {wrong && (
          <p id="wrong" role="alert" className="text-sm font-medium text-warning">
            Wrong password · Clave incorrecta
          </p>
        )}
        <button type="submit" className="button-primary mt-2">
          Enter · Entrar
        </button>
      </form>
    </main>
  );
}
