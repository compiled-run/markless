export type Note = { title: string; done: boolean; saves: number };

const held = globalThis as typeof globalThis & { __typedNote?: Note };
export const noteOnServer = (): Note => (held.__typedNote ??= { title: 'first', done: false, saves: 0 });
