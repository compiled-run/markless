import type { EndpointHttpContext } from '@markless/router';
import * as v from 'valibot';
import { IdParams } from '../../../lib/fields.ts';
import {
	CreateLedgerEntryForm,
	CreateLedgerEntryRequest,
	LedgerEntry,
} from '../../../lib/ledger/ledger.ts';
import { badRequest, readBody, replyOrGoBack } from '../../../lib/validate.ts';
import { systemClock } from '../../../server/clock.ts';
import { respond } from '../../../server/errors.ts';
import { recordInvoice } from '../../../server/ledger/ledger.ts';

export default async function create({ params, request }: EndpointHttpContext<{ id: string }>) {
	return await respond(async () => {
		const target = v.safeParse(IdParams, params);
		if (!target.success) return badRequest(target.issues);
		const input = await readBody(request, CreateLedgerEntryRequest, CreateLedgerEntryForm);
		if (!input.success) return badRequest(input.issues);
		const entry = await recordInvoice(target.output.id, input.output, systemClock);
		return replyOrGoBack(request, LedgerEntry, entry, 201);
	});
}
