import { request } from './gate.ts';

export type Score = { readonly home: number; readonly away: number };

export function loadScores(signal: AbortSignal) {
	return request<Score>('scores', { home: 0, away: 0 }, signal);
}
