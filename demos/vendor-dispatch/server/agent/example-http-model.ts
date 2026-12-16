// Example only, used solely when DISPATCH_MODEL=example-http: a chat-completions style HTTP API.
import * as v from 'valibot';
import type { ModelReply } from '../../lib/agent/answer.ts';
import { timeBudgetMs } from './converse.ts';
import { messagesFor, toolsFor } from './example-http-messages.ts';
import type { Model } from './model.ts';
import type { Tool } from './tools/tool.ts';

export type ExampleHttpSettings = { url: string; modelName: string; key: string };

const Completion = v.object({
	choices: v.pipe(
		v.array(
			v.object({
				message: v.object({
					content: v.nullish(v.string()),
					tool_calls: v.nullish(
						v.array(
							v.object({
								id: v.string(),
								function: v.object({ name: v.string(), arguments: v.string() }),
							}),
						),
					),
				}),
			}),
		),
		v.minLength(1),
	),
});

type Message = v.InferOutput<typeof Completion>['choices'][number]['message'];

export function exampleHttpModel(settings: ExampleHttpSettings, tools: Tool[]): Model {
	return {
		name: 'example-http',
		async next(conversation) {
			const response = await fetch(settings.url, {
				method: 'POST',
				headers: {
					'content-type': 'application/json',
					authorization: `Bearer ${settings.key}`,
				},
				body: JSON.stringify({
					model: settings.modelName,
					messages: messagesFor(conversation),
					tools: toolsFor(tools),
				}),
				signal: AbortSignal.timeout(timeBudgetMs),
			});
			if (!response.ok) throw new Error(`The model service answered ${response.status}`);

			const completion = v.parse(Completion, await response.json());
			return replyFrom(completion.choices[0].message);
		},
	};
}

function replyFrom(message: Message): ModelReply {
	const toolCalls = message.tool_calls ?? [];
	if (toolCalls.length === 0) return { kind: 'answer', answer: parsedOrText(message.content) };

	const calls = toolCalls.map((call) => ({
		id: call.id,
		tool: call.function.name,
		input: parsedOrText(call.function.arguments),
	}));
	return { kind: 'tools', calls };
}

function parsedOrText(text: string | null | undefined): unknown {
	if (!text) return text;
	try {
		return JSON.parse(text);
	} catch {
		return text;
	}
}
