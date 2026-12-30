/** The link of a new device, shown once. Its code is behind the #, which no server ever sees. */
export const joinLink = (code: string) => `${window.location.origin}/join#${code}`;
