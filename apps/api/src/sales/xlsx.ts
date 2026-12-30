import { xlsxFiles, type Sheet } from '@smartapp/core';
import { strToU8, zipSync } from 'fflate';

/** The workbook as one file, on the ZIP maker the shop's download already uses. */
export const xlsx = (sheets: readonly Sheet[]): Uint8Array =>
  zipSync(Object.fromEntries(xlsxFiles(sheets).map((f) => [f.name, strToU8(f.text)])), {
    level: 6,
  });
