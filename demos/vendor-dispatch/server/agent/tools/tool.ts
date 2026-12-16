import * as v from 'valibot';
import type { Clock } from '../../clock.ts';

export type ToolOutcome = { ok: true; output: unknown } | { ok: false; error: string };

export type Tool = {
	name: string;
	description: string;
	parameters: Record<string, unknown>;
	run(jobId: number, input: unknown, clock: Clock): Promise<ToolOutcome>;
};

export const NoInput = v.strictObject({}, 'This tool takes no input: send {}');

export const noParameters = { type: 'object', properties: {}, additionalProperties: false };

export function invalidInput(issues: v.BaseIssue<unknown>[]): ToolOutcome {
	const messages = issues.map((issue) => issue.message);
	return { ok: false, error: `Invalid input: ${messages.join('; ')}` };
}
