import localFont from 'next/font/local';

// The landing page's fonts (T214), from Google Fonts under the Open Font License (src/fonts/OFL-*.txt), cut to
// the letters the page uses: landing-fonts.test.ts fails when the words need a letter that is not in the file.
// next/font adds a fallback of the same size, so words don't jump. Only the two the first screen needs preload.
export const archivo = localFont({
  src: '../fonts/archivo.woff2',
  weight: '100 900',
  declarations: [{ prop: 'font-stretch', value: '62% 125%' }],
  variable: '--font-land-archivo',
  display: 'swap',
  preload: true,
});

export const text = localFont({
  src: '../fonts/plus-jakarta-sans.woff2',
  weight: '500 800',
  variable: '--font-land-text',
  display: 'swap',
  preload: true,
});

export const caveat = localFont({
  src: '../fonts/caveat-brush.woff2',
  weight: '400',
  variable: '--font-land-caveat',
  display: 'swap',
  preload: false,
});

export const fraunces = localFont({
  src: '../fonts/fraunces.woff2',
  weight: '900',
  variable: '--font-land-fraunces',
  display: 'swap',
  preload: false,
});
