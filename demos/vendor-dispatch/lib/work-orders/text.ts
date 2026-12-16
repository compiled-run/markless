import type { MappingError, WorkOrderStatus } from './work-orders.ts';

export const mappingStatusLabels = {
	mapped: 'Mapped to a job',
	invalid: 'Could not be mapped',
	pending: 'Not mapped yet',
} as const satisfies Record<WorkOrderStatus, string>;

export function mappingProblems(errors: readonly MappingError[] | null): string {
	if (errors === null) return '';
	return errors.map((error) => `${error.path}: ${error.message}`).join('; ');
}
