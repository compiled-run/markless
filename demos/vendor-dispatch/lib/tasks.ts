import * as v from 'valibot';
import { Timestamp } from './timestamp.ts';

export const followUpUnpaidInvoice = 'follow-up-unpaid-invoice';

export const TaskType = v.picklist([followUpUnpaidInvoice], 'Choose a known task type');

export const TaskStatus = v.picklist(['pending', 'done', 'failed'], 'Choose pending, done or failed');

export const FollowUpPayload = v.object({
	jobId: v.number(),
	invoiceId: v.number(),
});

export const CreateTaskRequest = v.object({
	type: TaskType,
	runAt: Timestamp,
	payload: v.record(v.string(), v.unknown()),
});

export const TaskListQuery = v.object({ status: TaskStatus });

export const Task = v.object({
	id: v.number(),
	type: v.string(),
	runAt: Timestamp,
	payload: v.record(v.string(), v.unknown()),
	status: TaskStatus,
	attempts: v.number(),
	lastError: v.nullable(v.string()),
	createdAt: Timestamp,
});

export const TaskList = v.array(Task);

export const TaskRun = v.object({ ran: v.nullable(Task) });

export type NewTask = v.InferOutput<typeof CreateTaskRequest>;
export type TaskStatus = v.InferOutput<typeof TaskStatus>;
export type Task = v.InferOutput<typeof Task>;
