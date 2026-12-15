/**
 * A QR code as an SVG data URL, for pictures drawn on the server (the saved receipt image, T154). Dark
 * modules on the light colour, no quiet zone: the picture adds its own white space.
 */
export async function qrSvgDataUrl(
  value: string,
  dark: string,
  light: string,
  // H when a picture sits in the middle (the App QR, T170); a width so a canvas can draw it in any browser.
  options: { level?: 'M' | 'H'; width?: number } = {},
): Promise<string> {
  const QRCode = (await import('qrcode')).default;
  const svg = await QRCode.toString(value, {
    type: 'svg',
    errorCorrectionLevel: options.level ?? 'M',
    margin: 0,
    color: { dark, light },
    ...(options.width ? { width: options.width } : {}),
  });
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}
