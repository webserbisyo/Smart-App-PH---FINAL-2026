/** A QR code as rows of dark and light squares, for a receipt printer that prints dots (T234). */
export async function qrMatrix(value: string, level: 'M' | 'H' = 'M'): Promise<boolean[][]> {
  const QRCode = (await import('qrcode')).default;
  const { size, data } = QRCode.create(value, { errorCorrectionLevel: level }).modules;
  return Array.from({ length: size }, (_, y) =>
    Array.from({ length: size }, (_x, x) => data[y * size + x] === 1),
  );
}
