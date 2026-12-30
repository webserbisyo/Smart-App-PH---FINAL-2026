import type { ReadSetupInput } from '@smartapp/core';

export type ReaderAnswer =
  | { kind: 'read'; json: unknown }
  // The free limit for now is used up, or Google is busy.
  | { kind: 'busy' }
  // The key is missing, wrong or switched off.
  | { kind: 'no_key' }
  // It answered, but not with anything usable.
  | { kind: 'unreadable' };

/** Reads files into JSON (T254). An abstract class so tests and a laptop never call Google. */
export abstract class SetupReader {
  abstract read(prompt: string, input: ReadSetupInput): Promise<ReaderAnswer>;
}

const TIMEOUT_MS = 90_000;
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const field = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null ? Reflect.get(value, key) : undefined;

/** The answer's text: the parts of the first candidate, without the model's own thinking. */
export function answerText(body: unknown): string {
  const candidates = field(body, 'candidates');
  const first: unknown = Array.isArray(candidates) ? candidates[0] : undefined;
  const parts = field(field(first, 'content'), 'parts');
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p: unknown) => field(p, 'thought') !== true)
    .map((p: unknown) => field(p, 'text'))
    .filter((t) => typeof t === 'string')
    .join('');
}

/** Google's Gemini API over plain HTTPS. The key goes in a header, never in the address (addresses reach logs). */
export class GeminiReader extends SetupReader {
  constructor(
    private readonly key: string,
    // Tried in order: when the first one's free limit is used up, the next has its own.
    private readonly models: readonly string[],
  ) {
    super();
  }

  async read(prompt: string, input: ReadSetupInput): Promise<ReaderAnswer> {
    let last: ReaderAnswer = { kind: 'busy' };
    for (const model of this.models) {
      last = await this.ask(model, prompt, input);
      if (last.kind === 'read' || last.kind === 'no_key') return last;
    }
    return last;
  }

  private async ask(model: string, prompt: string, input: ReadSetupInput): Promise<ReaderAnswer> {
    try {
      const response = await fetch(`${BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': this.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt }] },
          contents: [
            {
              role: 'user',
              parts: [
                ...input.files.map((f) => ({ inlineData: { mimeType: f.type, data: f.data } })),
                ...(input.text.trim() ? [{ text: `Text from the shop:\n${input.text}` }] : []),
                { text: 'Copy everything above into the JSON.' },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json', temperature: 0 },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const body: unknown = await response.json().catch(() => null);
      if (response.status === 401 || response.status === 403) return { kind: 'no_key' };
      if (response.status === 400) {
        // A wrong key is a 400 there, with this reason inside.
        return JSON.stringify(body).includes('API_KEY_INVALID')
          ? { kind: 'no_key' }
          : { kind: 'unreadable' };
      }
      if (!response.ok) return { kind: 'busy' };
      try {
        return { kind: 'read', json: JSON.parse(answerText(body)) };
      } catch {
        return { kind: 'unreadable' };
      }
    } catch {
      return { kind: 'busy' };
    }
  }
}

/** No key on this server: the page says how to add one, and CSV sheets still work without it. */
export class NoReader extends SetupReader {
  read(): Promise<ReaderAnswer> {
    return Promise.resolve({ kind: 'no_key' });
  }
}
