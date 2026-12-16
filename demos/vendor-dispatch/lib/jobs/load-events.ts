import { type EventPage, EventPage as EventPageSchema } from './jobs.ts';
import { getJson } from '../read-json.ts';

export async function loadOlderEvents(jobId: number, before: number): Promise<EventPage> {
	return await getJson(`/api/jobs/${jobId}/events?before=${before}`, EventPageSchema);
}
