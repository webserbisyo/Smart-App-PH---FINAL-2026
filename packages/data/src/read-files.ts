// Set up with AI (T254): turns the files someone picks into what the reader takes. Photos are made smaller on the
// device, a PDF goes as it is, and a sheet, a text or a Word file becomes plain text here, with no extra package.
import { AI_LIMITS, type ReadSetupInput } from '@smartapp/core';
import { prepareImage } from './prepare-image';

type SentFile = ReadSetupInput['files'][number];
export type ReadFileResult =
  | { ok: true; kind: 'file'; file: SentFile; bytes: number; preview: string | null }
  | { ok: true; kind: 'text'; text: string; sheet: boolean }
  | { ok: false; problem: 'too_big' | 'wrong_kind' | 'old_word' };

// Small print on a menu needs more than a product photo does.
const PHOTO_SIDE = 2000;

async function base64Of(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}

export async function readSetupFile(file: File): Promise<ReadFileResult> {
  const name = file.name.slice(0, 120) || 'file';
  const ext = name.toLowerCase().split('.').pop() ?? '';
  if (ext === 'csv' || ext === 'txt' || ext === 'tsv' || file.type.startsWith('text/')) {
    const text = (await file.text()).slice(0, AI_LIMITS.text);
    return { ok: true, kind: 'text', text, sheet: ext !== 'txt' };
  }
  if (ext === 'docx') {
    const text = await wordText(file).catch(() => null);
    return text
      ? { ok: true, kind: 'text', text: text.slice(0, AI_LIMITS.text), sheet: false }
      : { ok: false, problem: 'wrong_kind' };
  }
  if (ext === 'doc') return { ok: false, problem: 'old_word' };
  if (ext === 'pdf' || file.type === 'application/pdf') {
    if (file.size > AI_LIMITS.fileBytes) return { ok: false, problem: 'too_big' };
    return {
      ok: true,
      kind: 'file',
      file: { name, type: 'application/pdf', data: await base64Of(file) },
      bytes: file.size,
      preview: null,
    };
  }
  const made = await prepareImage(file, { maxSide: PHOTO_SIDE, quality: 0.82 });
  if (!made.ok)
    return { ok: false, problem: made.problem === 'too_big' ? 'too_big' : 'wrong_kind' };
  const { blob, to } = made.image;
  if (blob.size > AI_LIMITS.fileBytes) return { ok: false, problem: 'too_big' };
  return {
    ok: true,
    kind: 'file',
    file: { name, type: `image/${to}`, data: await base64Of(blob) },
    bytes: blob.size,
    preview: URL.createObjectURL(blob),
  };
}

const XML_MARKS: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&apos;': "'",
};

/**
 * The words of a .docx. It is a zip with one XML file for the text: find it in the zip's own list, open it with
 * the browser's DecompressionStream, and keep a line per paragraph and a tab per table cell.
 */
export async function wordText(file: Blob): Promise<string | null> {
  const buffer = await file.arrayBuffer();
  const view = new DataView(buffer);
  let end = -1;
  for (let i = view.byteLength - 22; i >= 0 && i > view.byteLength - 66_000; i -= 1)
    if (view.getUint32(i, true) === 0x06054b50) {
      end = i;
      break;
    }
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  const entries = view.getUint16(end + 10, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < entries; i += 1) {
    if (view.getUint32(at, true) !== 0x02014b50) return null;
    const method = view.getUint16(at + 10, true);
    const size = view.getUint32(at + 20, true);
    const nameLength = view.getUint16(at + 28, true);
    const name = decoder.decode(new Uint8Array(buffer, at + 46, nameLength));
    if (name === 'word/document.xml') {
      const local = view.getUint32(at + 42, true);
      const start =
        local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = new Blob([buffer.slice(start, start + size)]);
      const xml =
        method === 0
          ? await packed.text()
          : await new Response(
              packed.stream().pipeThrough(new DecompressionStream('deflate-raw')),
            ).text();
      return xml
        .replace(/<\/w:tc>/g, '\t')
        .replace(/<w:tab\/>/g, '\t')
        .replace(/<\/w:p>|<w:br\/>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&(?:amp|lt|gt|quot|apos);/g, (m) => XML_MARKS[m] ?? m)
        .replace(/\n\t/g, '\t')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return null;
}
