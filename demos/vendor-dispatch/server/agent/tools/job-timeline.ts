import * as v from 'valibot';
import type { TimelineEntry } from '../../../lib/agent/tools.ts';
import type { JobEvent } from '../../../lib/jobs/jobs.ts';
import { listEventPage } from '../../jobs/events.ts';
import { invalidInput, NoInput, noParameters, type Tool, type ToolOutcome } from './tool.ts';

export const timelineLength = 20;

export const jobTimeline: Tool = {
	name: 'job_timeline',
	description: `The job's latest ${timelineLength} events, oldest first`,
	parameters: noParameters,
	run,
};

async function run(jobId: number, input: unknown): Promise<ToolOutcome> {
	const read = v.safeParse(NoInput, input);
	if (!read.success) return invalidInput(read.issues);

	const page = await listEventPage(jobId, { before: undefined, limit: timelineLength });
	return { ok: true, output: page.events.map(entry) };
}

function entry(event: JobEvent): TimelineEntry {
	return {
		at: event.createdAt,
		kind: event.kind,
		fromState: event.fromState,
		toState: event.toState,
		actor: event.actor,
	};
}
