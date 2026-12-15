import * as v from 'valibot';
import { expect, test } from 'vitest';
import {
	badRequest,
	conflict,
	ErrorBody,
	notFound,
	readBody,
	reply,
	unauthorized,
} from '../lib/validate.ts';

const Person = v.object({
	name: v.pipe(v.string(), v.nonEmpty('Enter a name')),
	age: v.number('Enter a number'),
});

function post(body: string) {
	return new Request('http://localhost/api/people', { method: 'POST', body });
}

test('readBody returns the parsed body when it matches the schema', async () => {
	const result = await readBody(post('{"name":"Ada","age":36}'), Person);
	expect(result.success && result.output).toEqual({ name: 'Ada', age: 36 });
});

test('a body that does not match answers 400 with a message per field', async () => {
	const result = await readBody(post('{"name":"","age":"old"}'), Person);
	if (result.success) throw new Error('expected the body to be rejected');
	const response = badRequest(result.issues);
	expect(response.status).toBe(400);
	expect(v.parse(ErrorBody, await response.json())).toEqual({
		message: 'Some fields need correcting',
		fields: { name: ['Enter a name'], age: ['Enter a number'] },
	});
});

test('a body that is not JSON answers 400 with a message for the whole body', async () => {
	const result = await readBody(post('not json'), Person);
	if (result.success) throw new Error('expected the body to be rejected');
	const body = await badRequest(result.issues).json();
	expect(body.fields).toEqual({});
	expect(body.message).toBe('Send the body as a JSON object');
});

test('reply validates what it sends and sets the status', async () => {
	const response = reply(Person, { name: 'Ada', age: 36 }, 201);
	expect(response.status).toBe(201);
	expect(await response.json()).toEqual({ name: 'Ada', age: 36 });
	expect(() => reply(Person, { name: 'Ada', age: Number.NaN })).toThrow();
});

test('notFound and conflict answer 404 and 409 with the message', async () => {
	expect(notFound('No such job').status).toBe(404);
	expect(await notFound('No such job').json()).toEqual({ message: 'No such job' });
	expect(conflict('The job already moved').status).toBe(409);
	expect(await conflict('The job already moved').json()).toEqual({
		message: 'The job already moved',
	});
});

test('unauthorized answers 401 without saying why', async () => {
	expect(unauthorized().status).toBe(401);
	expect(await unauthorized().json()).toEqual({ message: 'Not authorized' });
});
