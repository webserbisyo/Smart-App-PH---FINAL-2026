/**
 * A QR code as an SVG data URL, for pictures drawn on the server (the saved receipt image, T154). Dark
 * modules on the light colour, no quiet zone: the picture adds its own white space.
 */
export async function qrSvgDataUrl(value: string, dark: string, light: string): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  const svg = await QRCode.toString(value, {
    type: 'svg',
    errorCorrectionLevel: 'M',
    margin: 0,
    color: { dark, light },
  });
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
