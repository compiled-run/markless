export const read = (votes: number): string => `${votes} votes`;
export const run = async (votes: number): Promise<{ total: number }> => ({ total: votes * 10 });
export const derive = (votes: number): string => (votes > 1 ? 'many' : 'few');
export const load = async (text: string): Promise<{ text: string }> => ({ text });
