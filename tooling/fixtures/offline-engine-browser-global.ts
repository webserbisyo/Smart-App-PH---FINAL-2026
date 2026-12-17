// Fixture: the offline engine may not touch browser globals or import web storage code.
import { openDB } from 'idb';

export const saved = window.localStorage.getItem('x');
export const db = indexedDB.open('x');
export const online = navigator.onLine;
export { openDB };
