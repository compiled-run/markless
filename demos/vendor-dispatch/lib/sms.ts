import * as v from 'valibot';
import { LinesOfText, Text } from './fields.ts';

export const SmsReplyRequest = v.object({
	type: v.literal('message.received'),
	data: v.object({
		id: Text(200, 'Enter the message id'),
		from: Text(32, 'Enter the sender number'),
		text: v.pipe(v.string(), v.maxLength(1600, 'Keep it to 1600 characters'), LinesOfText),
	}),
});

export const SmsReplyReceived = v.object({ received: v.literal(true) });

export type SmsReply = v.InferOutput<typeof SmsReplyRequest>;
export type SmsMessage = SmsReply['data'];
