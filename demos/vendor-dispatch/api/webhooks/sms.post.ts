import type { EndpointHttpContext } from '@markless/router';
import { SmsReplyReceived, SmsReplyRequest } from '../../lib/sms.ts';
import { badRequest, readBody, reply, unauthorized } from '../../lib/validate.ts';
import { systemClock } from '../../server/clock.ts';
import { assignmentAnswers } from '../../server/inbound-seams.ts';
import { hasSmsSecret, receiveSmsReply } from '../../server/sms-replies.ts';

export default async function receive({ request }: EndpointHttpContext) {
	if (!hasSmsSecret(request.headers)) return unauthorized();
	const input = await readBody(request, SmsReplyRequest);
	if (!input.success) return badRequest(input.issues);
	await receiveSmsReply(input.output, systemClock, assignmentAnswers);
	return reply(SmsReplyReceived, { received: true });
}
