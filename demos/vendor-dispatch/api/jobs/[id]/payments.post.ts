import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import {
	CreateLedgerEntryForm,
	CreateLedgerEntryRequest,
	LedgerEntry,
} from '../../../lib/ledger.ts';
import { badRequest, readBody, replyOrGoBack } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { errorResponse } from '../../../server/errors.ts';
import { recordPayment } from '../../../server/ledger.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	const target = v.safeParse(IdParams, params);
	if (!target.success) return badRequest(target.issues);
	const input = await readBody(request, CreateLedgerEntryRequest, CreateLedgerEntryForm);
	if (!input.success) return badRequest(input.issues);
	try {
		const entry = await recordPayment(target.output.id, input.output, systemClock);
		return replyOrGoBack(request, LedgerEntry, entry, 201);
	} catch (error) {
		return errorResponse(error);
	}
}
