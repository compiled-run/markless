import { request } from './gate.ts';

export type ParcelStatus = { readonly status: string; readonly delivered: boolean };

export function loadParcel(signal: AbortSignal) {
	return request<ParcelStatus>('parcel', { status: 'Packed', delivered: false }, signal);
}
