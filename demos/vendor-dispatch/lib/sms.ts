import * as v from 'valibot';

export const SmsReplyRequest = v.object({
	type: v.literal('message.received'),
	data: v.object({
		id: v.pipe(v.string(), v.nonEmpty('Enter the message id')),
		from: v.pipe(v.string(), v.nonEmpty('Enter the sender number')),
		text: v.string(),
	}),
});

export const SmsReplyReceived = v.object({ received: v.literal(true) });

export type SmsReply = v.InferOutput<typeof SmsReplyRequest>;
export type SmsMessage = SmsReply['data'];
