import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readSetupFile, wordText } from '../src/read-files';

/** A .docx with one file in it, packed the way Word does. */
function docx(xml: string, name = 'word/document.xml'): ArrayBuffer {
  const path = Buffer.from(name);
  const packed = deflateRawSync(Buffer.from(xml));
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt16LE(path.length, 26);
  const entry = Buffer.alloc(46);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(packed.length, 20);
  entry.writeUInt16LE(path.length, 28);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(entry.length + path.length, 12);
  end.writeUInt32LE(local.length + path.length + packed.length, 16);
  return new Uint8Array(Buffer.concat([local, path, packed, entry, path, end])).buffer;
}

describe('files for Set up with AI (T254)', () => {
  it('reads the words of a .docx, a line for each paragraph', async () => {
    const xml =
      '<w:document><w:p><w:r><w:t>Tapsilog &amp; egg</w:t><w:tab/><w:t>99</w:t></w:r></w:p><w:p><w:t>Longsilog 89</w:t></w:p></w:document>';
    expect(await wordText(new Blob([docx(xml)]))).toBe('Tapsilog & egg\t99\nLongsilog 89');
    expect(await wordText(new Blob([docx(xml, 'other.xml')]))).toBeNull();
    expect(await wordText(new Blob(['not a zip']))).toBeNull();
  });

  it('takes sheets and text as text, sends a PDF, and refuses an old Word file', async () => {
    expect(await readSetupFile(new File(['Name,Price\nA,1'], 'menu.csv'))).toMatchObject({
      kind: 'text',
      sheet: true,
    });
    expect(await readSetupFile(new File(['A 1'], 'menu.txt'))).toMatchObject({ sheet: false });
    expect(await readSetupFile(new File(['%PDF'], 'menu.pdf'))).toMatchObject({
      kind: 'file',
      file: { type: 'application/pdf', data: 'JVBERg==' },
    });
    expect(await readSetupFile(new File(['x'], 'menu.doc'))).toEqual({
      ok: false,
      problem: 'old_word',
    });
  });
});
