import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, parseDue } from '../src/core';
import { SAMPLE_FOLDER, dayFrom, planSampleWrites, sampleFiles } from '../src/sample';

const TODAY = new Date(2026, 11, 30, 9, 0); // Wed 30 Dec 2026, across a year end

function fm(content: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const line of content.split('---')[1].split('\n')) {
		const m = /^(\w+): (.+)$/.exec(line);
		if (m) out[m[1]] = m[2];
	}
	return out;
}

test('sample dates are relative to today', () => {
	assert.equal(dayFrom(TODAY, 0), '2026-12-30');
	assert.equal(dayFrom(TODAY, 5), '2027-01-04');
	assert.equal(dayFrom(TODAY, -14), '2026-12-16');
	const notes = sampleFiles({ today: TODAY, lang: 'en', taskNotes: false }).filter(f => f.path.endsWith('.md'));
	assert.ok(notes.length >= 3);
	for (const n of notes) {
		const data = fm(n.content);
		assert.equal(data.sample, 'true');
		assert.ok(n.path.startsWith(`${SAMPLE_FOLDER}/`));
		const due = parseDue(data.due);
		assert.ok(due, n.path);
		const c = countdown(due, TODAY, 3);
		assert.ok(c.days > 0, `${n.path} should be in the future`);
	}
	const move = notes.find(n => n.path.endsWith('Move to a new flat.md'));
	assert.equal(fm(move!.content).due, '2027-01-04T17:00');
});

test('without TaskNotes: a plain countdown and a base that shows only the samples', () => {
	const files = sampleFiles({ today: TODAY, lang: 'en', taskNotes: false });
	assert.ok(files.every(f => !/projects:|timeEstimate:|tags:/.test(f.content)));
	const base = files.find(f => f.path.endsWith('.base'));
	assert.ok(base);
	assert.match(base.content, /type: tasknotes-countdown/);
	assert.match(base.content, /file\.inFolder\(\\"Countdown sample\\"\)/);
	assert.match(base.content, /dateProperty: note\.due/);
});

test('with TaskNotes: one deadline with two estimated steps, mapped fields and tags', () => {
	const files = sampleFiles({ today: TODAY, lang: 'zh', taskNotes: true, taskTag: 'todo', fields: { due: 'deadline', projects: 'parent' }, filterTag: 'exam' });
	const steps = files.filter(f => /parent:/.test(f.content));
	assert.equal(steps.length, 2);
	for (const s of steps) {
		assert.match(s.content, /parent:\n {2}- "\[\[搬到新家\]\]"/);
		assert.match(s.content, /timeEstimate: \d+/);
		assert.match(s.content, /deadline: \d{4}-\d{2}-\d{2}/);
		assert.match(s.content, /- "todo"/);
		assert.doesNotMatch(s.content, /- "exam"/);
	}
	const parent = files.find(f => f.path === `${SAMPLE_FOLDER}/搬到新家.md`);
	assert.match(parent!.content, /- "todo"\n {2}- "exam"/);
	const byProp = sampleFiles({ today: TODAY, lang: 'en', taskNotes: true, taskProperty: { name: 'type', value: 'task' } });
	assert.ok(byProp.filter(f => f.path.endsWith('.md')).every(f => /type: "task"/.test(f.content) && !/tags:/.test(f.content)));
});

test('existing files are skipped, never overwritten', () => {
	const files = sampleFiles({ today: TODAY, lang: 'en', taskNotes: true });
	const taken = new Set([`${SAMPLE_FOLDER}/Pack the kitchen.md`, `${SAMPLE_FOLDER}/Countdown sample.base`]);
	const { create, skipped } = planSampleWrites(files, p => taken.has(p));
	assert.deepEqual(skipped.sort(), [...taken].sort());
	assert.equal(create.length, files.length - 2);
	assert.ok(create.every(f => !taken.has(f.path)));
	assert.equal(planSampleWrites(files, () => true).create.length, 0);
});

test('the sample base is known by its file name and content, in every language and field mapping', async () => {
	const { isSampleBase, isSampleBaseName } = await import('../src/sample');
	for (const lang of ['en', 'zh', 'ja'] as const) {
		const base = sampleFiles({ today: TODAY, lang, taskNotes: true, fields: { due: 'deadline', status: 'state' } }).find(f => f.path.endsWith('.base'))!;
		assert.ok(isSampleBaseName(base.path.split('/').pop()!), base.path);
		assert.ok(isSampleBase(base.content), lang);
	}
	assert.equal(isSampleBaseName('预算.base'), false);
	assert.equal(isSampleBase('filters:\n  and:\n    - file.hasTag("budget")\nviews:\n  - type: table\n'), false);
	// The user's own countdown base on the sample folder, without the sample filter, is theirs.
	assert.equal(isSampleBase('filters:\n  and:\n    - "file.inFolder(\\"Countdown sample\\")"\nviews:\n  - type: tasknotes-countdown\n'), false);
});

test('samples use a mapped property name with a space as it is, in the notes and the base', () => {
	const files = sampleFiles({ today: TODAY, lang: 'en', taskNotes: true, fields: { due: 'Due Date' } });
	assert.ok(files.filter(f => f.path.endsWith('.md')).every(f => /^"Due Date": \d{4}-/m.test(f.content)));
	assert.match(files.find(f => f.path.endsWith('.base'))!.content, /dateProperty: "note\.Due Date"/);
});
