import * as v from 'valibot';
import { isStorable, notStorable, Text, Timestamp } from '../fields.ts';

export const ExternalWorkOrder = v.object({
	work_order_id: v.pipe(v.string(), v.nonEmpty()),
	site: v.object({
		name: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter the site name')),
		address: v.object({
			street: v.string(),
			city: v.string(),
			postcode: v.string(),
			coordinates: v.object({
				latitude: v.pipe(v.number('Enter the latitude'), v.minValue(-90), v.maxValue(90)),
				longitude: v.pipe(
					v.number('Enter the longitude'),
					v.minValue(-180),
					v.maxValue(180),
				),
			}),
		}),
	}),
	trade_code: v.pipe(v.string(), v.regex(/^[A-Z]{4}$/, 'Expected a four letter trade code')),
	summary: v.pipe(v.string(), v.trim(), v.nonEmpty('Enter a summary')),
	description: v.string(),
	priority: v.picklist(['P1', 'P2', 'P3', 'P4']),
});

export const IngestWorkOrderRequest = v.object({
	source: Text(100, 'Enter the source'),
	payload: v.pipe(
		v.looseObject({ work_order_id: Text(200, 'Enter the work order id') }),
		v.check((payload) => isStorable(payload), notStorable),
	),
});

export const MappingError = v.object({ path: v.string(), message: v.string() });

export const WorkOrder = v.object({
	id: v.number(),
	source: v.string(),
	externalId: v.string(),
	status: v.picklist(['mapped', 'invalid', 'pending']),
	jobId: v.nullable(v.number()),
	mappingError: v.nullable(v.array(MappingError)),
	receivedAt: Timestamp,
});

export const WorkOrderList = v.array(WorkOrder);

export type ExternalWorkOrder = v.InferOutput<typeof ExternalWorkOrder>;
export type IncomingWorkOrder = v.InferOutput<typeof IngestWorkOrderRequest>['payload'];
export type MappingError = v.InferOutput<typeof MappingError>;
export type WorkOrder = v.InferOutput<typeof WorkOrder>;
export type WorkOrderStatus = WorkOrder['status'];
