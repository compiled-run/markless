// How long a refresh loads, unless the test holds it.
export const load: { held?: Promise<void> } = {};

export const loaded = (): Promise<void> => load.held ?? new Promise((resolve) => setTimeout(resolve, 300));
