import type { PracticeRecipe, PracticeSnapshot } from './practice-types';

type SnapshotResponse =
  | { ok: true; snapshot: PracticeSnapshot }
  | { ok: false; status: number; error?: string; code?: string };

const responseTimeoutMs = 15_000;
const bodyTimeoutMs = 45_000;
const gatewayFailures = new Set([502, 503, 504]);

export async function requestPracticeSnapshot(recipe: PracticeRecipe): Promise<SnapshotResponse> {
  const body = JSON.stringify(recipe);
  // The endpoint only prepares the snapshot. The caller saves one attempt after a complete response.
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController();
    let timeout = setTimeout(() => controller.abort(), responseTimeoutMs);
    try {
      const response = await fetch('/api/practice-snapshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        signal: controller.signal,
      });
      if (gatewayFailures.has(response.status)) throw new Error('Gateway request failed.');
      clearTimeout(timeout);
      timeout = setTimeout(() => controller.abort(), bodyTimeoutMs);
      if (!response.ok) {
        const details = await response.json().catch(() => null) as { error?: unknown; code?: unknown } | null;
        return {
          ok: false,
          status: response.status,
          error: typeof details?.error === 'string' ? details.error : undefined,
          code: typeof details?.code === 'string' ? details.code : undefined,
        };
      }

      const snapshot = await response.json() as PracticeSnapshot | null;
      if (typeof snapshot?.id !== 'string' || !snapshot.id || !Array.isArray(snapshot.questions) || !snapshot.questions.length) {
        throw new Error('Practice snapshot was incomplete.');
      }
      return { ok: true, snapshot };
    } catch {
      if (attempt > 0) throw new Error('The connection was interrupted. Check your connection and try again.');
    } finally {
      clearTimeout(timeout);
    }
  }
}
