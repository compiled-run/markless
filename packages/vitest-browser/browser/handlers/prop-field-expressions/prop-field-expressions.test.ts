import { afterEach, beforeEach, expect, test } from 'vitest';
import { cleanup, render, renderSSR } from '../../../src/index.ts';
import FixedJob from './fixed-job.tsui';
import JobRows from './job-rows.tsui';
import OneJob from './one-job.tsui';
import SameFile from './same-file.tsui';

// A child's markup expression that reads a field of an object prop through a call, a template
// literal or an object literal follows the caller's value, as a plain `{job.title}` does.

let pageErrors: string[] = [];
const onError = (event: ErrorEvent) => pageErrors.push(String(event.error ?? event.message));
const onRejection = (event: PromiseRejectionEvent) => pageErrors.push(String(event.reason));
beforeEach(() => {
	pageErrors = [];
	window.addEventListener('error', onError);
	window.addEventListener('unhandledrejection', onRejection);
});
afterEach(() => {
	window.removeEventListener('error', onError);
	window.removeEventListener('unhandledrejection', onRejection);
	cleanup();
});

const press = (selector: string) => document.querySelector<HTMLElement>(selector)!.click();

// id via String(), href via an object literal argument, label via a template literal, the child prop, the formatted text, and the same inside @if.
function card(index = 0): string {
	const article = document.querySelectorAll('article')[index]!;
	const link = article.querySelector('[data-link]')!;
	const inner = article.querySelector('[data-inner]');
	return [
		link.getAttribute('title'),
		link.getAttribute('href'),
		article.querySelector('[data-hash]')!.getAttribute('data-label'),
		article.querySelector('[data-state]')!.textContent,
		article.querySelector('[data-upper]')!.textContent,
		article.querySelector('[data-joined]')!.textContent,
		article.querySelector('[data-when]')!.textContent,
		article.querySelector('[data-tag]')!.getAttribute('title'),
		inner ? `${inner.getAttribute('title')}:${inner.textContent}` : '-',
		link.textContent,
	].join('|');
}

async function followsTheCaller(replaced = 'second') {
	await expect.poll(() => card()).toBe('1|/jobs/1|#1|open|OPEN|first on day 10|day 10|1-t|1:day 10|first');
	press('[data-replace]');
	await expect.poll(() => card()).toBe(`2|/jobs/2|#2|closed|CLOSED|${replaced} on day 20|day 20|2-t|2:day 20|${replaced}`);
	press('[data-field]');
	await expect.poll(() => card()).toBe(`3|/jobs/3|#3|paused|PAUSED|${replaced} on day 30|day 30|3-t|3:day 30|${replaced}`);
	expect(pageErrors).toEqual([]);
}

async function followsTheCallerAcrossTheArm(replaced = 'second') {
	await followsTheCaller(replaced);
	press('[data-toggle]');
	await expect.poll(() => card()).toBe(`3|/jobs/3|#3|paused|PAUSED|${replaced} on day 30|day 30|3-t|-|${replaced}`);
	press('[data-replace]');
	press('[data-toggle]');
	await expect.poll(() => card()).toBe(`2|/jobs/2|#2|closed|CLOSED|${replaced} on day 20|day 20|2-t|2:day 20|${replaced}`);
	expect(pageErrors).toEqual([]);
}

async function rowFollowsTheCaller() {
	await expect.poll(() => card(1)).toBe('5|/jobs/5|#5|open|OPEN|fifth on day 50|day 50|5-t|5:day 50|fifth');
	await followsTheCaller('first');
	expect(card(1)).toBe('5|/jobs/5|#5|open|OPEN|fifth on day 50|day 50|5-t|5:day 50|fifth');
}

async function fixedObjectsRender() {
	await expect.poll(() => card(0)).toBe('7|/jobs/7|#7|open|OPEN|seventh on day 70|day 70|7-t|7:day 70|seventh');
	expect(card(1)).toBe('8|/jobs/8|#8|draft|DRAFT|eighth on day 80|day 80|8-t|8:day 80|eighth');
	press('[data-toggle]');
	await expect.poll(() => card(1)).toBe('8|/jobs/8|#8|draft|DRAFT|eighth on day 80|day 80|8-t|-|eighth');
	press('[data-toggle]');
	await expect.poll(() => card(0)).toBe('7|/jobs/7|#7|open|OPEN|seventh on day 70|day 70|7-t|7:day 70|seventh');
	expect(card(1)).toBe('8|/jobs/8|#8|draft|DRAFT|eighth on day 80|day 80|8-t|8:day 80|eighth');
	expect(pageErrors).toEqual([]);
}

test(`an imported child's expressions over an object prop follow the caller, rendered in the browser`, async () => {
	await render(OneJob);
	await followsTheCallerAcrossTheArm();
});

test(`an imported child's expressions over an object prop follow the caller, after resume`, async () => {
	await renderSSR(OneJob);
	await followsTheCallerAcrossTheArm();
});

test(`a same-file child's expressions over an object prop follow the caller, rendered in the browser`, async () => {
	await render(SameFile);
	await followsTheCallerAcrossTheArm();
});

test(`a same-file child's expressions over an object prop follow the caller, after resume`, async () => {
	await renderSSR(SameFile);
	await followsTheCallerAcrossTheArm();
});

test(`a child in an @for row follows its row's object, rendered in the browser`, async () => {
	await render(JobRows);
	await rowFollowsTheCaller();
});

test(`a child in an @for row follows its row's object, after resume`, async () => {
	await renderSSR(JobRows);
	await rowFollowsTheCaller();
});

test(`a child passed a fixed object renders its fields, rendered in the browser`, async () => {
	await render(FixedJob);
	await fixedObjectsRender();
});

test(`a child passed a fixed object renders its fields, after resume`, async () => {
	await renderSSR(FixedJob);
	await fixedObjectsRender();
});

