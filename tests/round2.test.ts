// Second review of the 0.5.0 fixes: one test per finding, from the reviewer's steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { Strings } from '../src/i18n';
import { TaskIndex, arrange, minutesWorkedToday, sidebarItems } from '../src/model';
import { planFor, type PlanOptions, type TaskDetail } from '../src/plan';
import * as today from '../src/today';
import * as sample from '../src/sample';

const { planToday } = today;
const NOW = new Date(2026, 11, 11, 9, 0); // Fri 11 Dec 2026, 9:00
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const OPTS = { now: NOW, minutesPerDay: 180, bufferDays: 1 };
const en = new Strings('en');
const at = (h: number, m = 0) => new Date(2026, 11, 11, h, m);

function deadline(title: string, due: string, estimate?: number, now = NOW): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, now, 3), plan: planFor(task, [], { ...PLAN, now }) };
}
const T = (title: string, extra: Partial<TaskDetail>): TaskDetail => ({ path: `T/${title}.md`, title, status: 'open', ...extra });
function world(tasks: TaskDetail[], plan: PlanOptions = PLAN) {
	const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
	const index = new TaskIndex(app);
	index.set(tasks);
	const items = sidebarItems(index, { now: plan.now, urgentDays: 3, completed: ['done'], tags: [] });
	return { index, ...arrange(items, index, plan) };
}
const sum = (p: ReturnType<typeof planToday>) => p.jobs.reduce((n, j) => n + j.minutes, 0);

// High 1
test('H1 the buffer moves the plan earlier but never makes a deadline tomorrow "too late"', () => {
	for (const now of [at(9), at(10, 1)]) {
		const plan = planToday([deadline('Report', '2026-12-12T10:00', 120, now)], { ...OPTS, now });
		assert.equal(plan.late, 0, `at ${now.getHours()}:${now.getMinutes()}`);
		assert.ok(plan.jobs[0].slack >= 0);
	}
});

// High 2
test('H2 an overdue job does not count against work that can still be on time', () => {
	const plan = planToday([deadline('A', '2026-12-10', 90), deadline('B', '2026-12-11T10:00', 30)], OPTS);
	assert.equal(plan.late, 1);
	const b = plan.jobs.find(j => j.title === 'B')!;
	assert.ok(b.slack >= 0, `B slack ${b.slack}`);
	assert.equal(plan.jobs[0].title, 'B', 'B, due at 10:00, is worked first');
	assert.equal(b.today, 30);
	// "The rest" leaves out the overdue job.
	const loose = planToday([deadline('A', '2026-12-10', 90), deadline('C', '2026-12-20', 30)], OPTS);
	assert.ok(loose.need <= 10, `the rest needs ${loose.need}`);
});

// High 3
test('H3 a shared step is planned by the earliest of its deadlines, whatever the order', () => {
	const { main } = world([
		T('A', { due: '2026-12-11' }),
		T('B', { due: '2026-12-11T10:00' }),
		T('S', { projects: ['[[A]]', '[[B]]'], timeEstimate: 90 }),
	]);
	const plan = planToday(main, OPTS);
	assert.equal(plan.jobs.length, 1);
	assert.equal(plan.jobs[0].finishBy.getTime(), at(10).getTime());
	assert.equal(plan.jobs[0].slack, -30);
});

// High 4
test('H4 default settings: A ⊃ B ⊃ C with only B estimated plans B, as 0.5.0 did', () => {
	const { main } = world([
		T('A', { due: '2026-12-20' }),
		T('B', { due: '2026-12-18', projects: ['[[A]]'], timeEstimate: 120 }),
		T('C', { due: '2026-12-15', projects: ['[[B]]'] }),
	]);
	const plan = planToday(main, OPTS);
	assert.deepEqual(plan.jobs.map(j => `${j.title}:${j.minutes}`), ['B:120']);
	assert.equal(main[0].plan!.remainingMinutes, 120);
});

test('H4 with estimates on B and C, C is the work and B is not added on top', () => {
	const { main } = world([
		T('A', { due: '2026-12-20' }),
		T('B', { due: '2026-12-18', projects: ['[[A]]'], timeEstimate: 120 }),
		T('C', { due: '2026-12-15', projects: ['[[B]]'], timeEstimate: 120 }),
	]);
	assert.equal(sum(planToday(main, OPTS)), 120);
});

// Medium 1
test('M1 with the larger estimate on, three levels are not counted twice', () => {
	const { main } = world([
		T('A', { due: '2026-12-20', timeEstimate: 120 }),
		T('B', { due: '2026-12-18', projects: ['[[A]]'] }),
		T('C', { due: '2026-12-15', projects: ['[[B]]'], timeEstimate: 120 }),
	], { ...PLAN, largerEstimate: true });
	assert.equal(sum(planToday(main, OPTS)), 120);
	assert.equal(main[0].plan!.remainingMinutes, 120);
});

// Medium 2
test('M2 a running timer comes off both today\'s hours and the work left', () => {
	const now = at(10);
	for (const entry of [{ startTime: '2026-12-11T09:00:00' }, { startTime: '2026-12-11T09:00:00', endTime: '2026-12-11T10:00:00' }]) {
		const tasks = [T('A', { due: '2026-12-11T12:30', timeEstimate: 180, timeEntries: [entry] })];
		const { index, main } = world(tasks, { ...PLAN, now });
		const worked = minutesWorkedToday(index, ['T/A.md'], now);
		assert.equal(worked, 60);
		const plan = planToday(main, { ...OPTS, now, workedToday: worked });
		assert.equal(plan.jobs[0].minutes, 120, JSON.stringify(entry));
		assert.equal(plan.late, 0);
	}
});

// Medium 5
test('M5 a date-only deadline\'s tile names the last day, not the day after', () => {
	const plan = planToday([deadline('X', '2026-12-11T18:00', 180), deadline('Y', '2026-12-14', 60)], OPTS);
	const y = plan.jobs.find(j => j.title === 'Y')!;
	assert.equal(y.today, 0);
	assert.equal(en.flapDay(today.finishDay(y), NOW), 'Sun');
	const none = planToday([deadline('X', '2026-12-11T18:00', 180), deadline('Y', '2026-12-14', 60)], { ...OPTS, bufferDays: 0 });
	assert.equal(en.flapDay(today.finishDay(none.jobs.find(j => j.title === 'Y')!), NOW), 'Mon');
});

// Old limitation
test('today never hands out more minutes than are left before midnight', () => {
	const now = new Date(2026, 11, 11, 23, 50);
	const plan = planToday([deadline('Z', '2026-12-14', 120, now)], { ...OPTS, now });
	assert.equal(plan.jobs[0].today, 10);
});

// Low 1
test('L1 the row\'s accessible name says the exact minutes on its tile', () => {
	assert.equal(en.todayRow('Essay', 75, 0), 'Essay, 1 h 15 min today, 0 min spare');
	assert.equal(new Strings('zh').todayRow('作文', 105, 60), '作文, 今天 1 小时 45 分, 余 1 小时');
	assert.equal(new Strings('ja').todayRow('作文', 45, 60), '作文, 今日45分, 余裕1時間');
});

// Low 3
test('L3 the sample base is still known with single quotes in its YAML', () => {
	const base = sample.sampleFiles({ today: NOW, lang: 'en', taskNotes: true }).find(f => f.path.endsWith('.base'))!;
	assert.ok(sample.isSampleBase(base.content.replace(/"note\.sample == true"/, "'note.sample == true'")));
	assert.ok(sample.isSampleBase(base.content.replace(/"file\.inFolder\(\\"Countdown sample\\"\)"/, `'file.inFolder("Countdown sample")'`)));
});
