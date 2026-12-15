// Placeholders until the jobs and assignments modules land; each must be replaced by the real function.
import type { AssignmentAnswers } from './sms-replies.ts';
import type { CreateJobFromWorkOrder } from './work-orders.ts';

function notConnected(name: string): never {
	throw new Error(`${name} is not connected to the jobs module yet`);
}

export const assignmentAnswers: AssignmentAnswers = {
	confirmAssignment: async () => notConnected('confirmAssignment'),
	declineAssignment: async () => notConnected('declineAssignment'),
};

export const createJobFromWorkOrder: CreateJobFromWorkOrder = async () => notConnected('createJobFromWorkOrder');
