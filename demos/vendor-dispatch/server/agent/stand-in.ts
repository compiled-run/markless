import type { ModelReply } from '../../lib/agent-answer.ts';
import type { Conversation, Model } from './model.ts';
import { escalation, honestReply } from './stand-in-honest.ts';
import { type Misbehaviour, misbehave } from './stand-in-misbehaviours.ts';

export type Script = { kind: 'honest' } | { kind: 'escalates' } | Misbehaviour;

export function standInModel(script: Script = { kind: 'honest' }): Model {
	return {
		name: 'stand-in',
		next: async (conversation) => reply(script, conversation),
	};
}

function reply(script: Script, conversation: Conversation): ModelReply {
	if (script.kind === 'honest') return honestReply(conversation);
	if (script.kind === 'escalates') return escalation(conversation);
	return misbehave(script, conversation);
}
