// Regressions found in review of 0.5.0, one test per finding, written from the reviewer's steps.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { Strings } from '../src/i18n';
import { TaskIndex, arrange, sidebarItems } from '../src/model';
import { planFor, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday } from '../src/today';
import * as model from '../src/model';

const NOW = new Date(2026, 11, 7, 9, 0); // Mon 7 Dec 2026, 9:00
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const LARGER: PlanOptions = { ...PLAN, largerEstimate: true };
const OPTS = { now: NOW, minutesPerDay: 180, bufferDays: 1 };
const en = new Strings('en');

function deadline(title: string, due: string, estimate?: number, steps: TaskDetail[] = [], plan: PlanOptions = PLAN, now = NOW): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, now, 3), plan: planFor(task, steps, { ...plan, now }) };
}
const step = (title: string, parent: string | string[], extra: Partial<TaskDetail> = {}): TaskDetail => ({ path: `${title}.md`, title, status: 'open', projects: [parent].flat().map(p => `[[${p}]]`), ...extra });
const sum = (plan: ReturnType<typeof planToday>) => plan.jobs.reduce((n, j) => n + j.minutes, 0);

function indexOf(tasks: TaskDetail[]): TaskIndex {
	const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
	const index = new TaskIndex(app);
	index.set(tasks);
	return index;
}
const T = (title: string, extra: Partial<TaskDetail>): TaskDetail => ({ path: `T/${title}.md`, title, status: 'open', ...extra });
function arranged(tasks: TaskDetail[], plan: PlanOptions = PLAN) {
	const index = indexOf(tasks);
	const items = sidebarItems(index, { now: plan.now, urgentDays: 3, completed: ['done'], tags: [] });
	return { index, ...arrange(items, index, plan) };
}

// 1
test('1 Today orders by the due time, not just the day: 10:00 before 18:00 though the 18:00 job is shorter', () => {
	const plan = planToday([deadline('B', '2026-12-07T18:00', 30), deadline('A', '2026-12-07T10:00', 60)], OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['A', 'B']);
	assert.ok(plan.jobs.every(j => j.slack >= 0), 'A by 10:00 and B by 18:00 both fit when A goes first');
});

test('1 overdue work is never "all on time": it is short, counted as late, and the load line says so', () => {
	const plan = planToday([deadline('Late', '2026-12-06', 60)], OPTS);
	assert.ok(plan.jobs[0].slack < 0, 'yesterday\'s deadline cannot be on time');
	assert.equal(plan.late, 1);
	assert.doesNotMatch(en.need(plan.need, plan.capacity, plan.late), /^All on time/);
	// A deadline earlier today has passed too.
	assert.ok(planToday([deadline('Call', '2026-12-07T08:00', 30)], OPTS).jobs[0].slack < 0);
});

// 2
test('2 a step dated after its deadline is planned by the deadline, so Today agrees with the card', () => {
	const now = new Date(2026, 11, 11, 9, 0);
	const parent = deadline('Parent', '2026-12-12', undefined, [step('Only step', 'Parent', { due: '2026-12-31', timeEstimate: 600 })], PLAN, now);
	assert.equal(parent.plan!.minutesPerDay, 300);
	const plan = planToday([parent], { ...OPTS, now });
	assert.ok(plan.jobs[0].finishBy.getTime() <= new Date(2026, 11, 13).getTime(), 'finished by the end of the parent\'s day');
	assert.ok(plan.need >= parent.plan!.minutesPerDay, `Today needs ${plan.need} min a day, the card ${parent.plan!.minutesPerDay}`);
	assert.ok(plan.need > plan.capacity);
});

// 3
test('3 a step shared by two deadlines is one piece of work, not two', () => {
	const shared = step('Shared', ['A', 'B'], { timeEstimate: 120 });
	const plan = planToday([deadline('A', '2026-12-08', undefined, [shared]), deadline('B', '2026-12-08', undefined, [shared])], OPTS);
	assert.equal(plan.jobs.length, 1);
	assert.equal(sum(plan), 120);
	assert.ok(plan.need <= plan.capacity);
});

test('larger estimate deducts a step shared by two branches only once', () => {
	const tasks = [
		T('A', { due: '2026-12-07', timeEstimate: 240 }),
		T('B', { projects: ['[[A]]'] }),
		T('C', { projects: ['[[A]]'] }),
		T('S', { projects: ['[[B]]', '[[C]]'], timeEstimate: 120 }),
	];
	assert.equal(sum(planToday(arranged(tasks).main, OPTS)), 120);
	const plan = planToday(arranged(tasks, LARGER).main, OPTS);
	assert.equal(sum(plan), 240);
	assert.equal(plan.jobs.find(j => j.unsplit && j.title === 'A')?.minutes, 120);
	assert.equal(plan.jobs.filter(j => j.title === 'S').length, 1);
});

test('Today deducts the full shared estimate but schedules only the time left', () => {
	const { main } = arranged([
		T('A', { due: '2026-12-07', timeEstimate: 240 }),
		T('B', { projects: ['[[A]]'] }),
		T('C', { projects: ['[[A]]'] }),
		T('S', { projects: ['[[B]]', '[[C]]'], timeEstimate: 120,
			timeEntries: [{ startTime: '2026-12-06T09:00:00', endTime: '2026-12-06T10:00:00' }] }),
	], LARGER);
	const plan = planToday(main, OPTS);
	assert.equal(sum(plan), 180);
	assert.equal(plan.need, 180);
	assert.deepEqual(plan.jobs.map(j => [j.title, j.today, j.slack]), [['S', 60, 120], ['A', 120, 0]]);
});

test('finishing a shared step does not add its time back to the deadline', () => {
	const { main } = arranged([
		T('A', { due: '2026-12-07', timeEstimate: 240 }),
		T('B', { projects: ['[[A]]'] }),
		T('C', { projects: ['[[A]]'] }),
		T('S', { projects: ['[[B]]', '[[C]]'], timeEstimate: 120, totalTrackedTime: 120, status: 'done' }),
	], LARGER);
	assert.deepEqual(planToday(main, OPTS).jobs.map(j => [j.title, j.minutes]), [['A', 120]]);
});

test('a shared step tracked past its estimate still covers the time spent', () => {
	const { main } = arranged([
		T('A', { due: '2026-12-07', timeEstimate: 240 }),
		T('B', { projects: ['[[A]]'] }),
		T('C', { projects: ['[[A]]'] }),
		T('S', { projects: ['[[B]]', '[[C]]'], timeEstimate: 120, totalTrackedTime: 150 }),
	], LARGER);
	assert.deepEqual(planToday(main, OPTS).jobs.map(j => [j.title, j.minutes]), [['A', 90]]);
});

test('larger estimate skips a nested deduction for a direct step', () => {
	const { main } = arranged([
		T('A', { due: '2026-12-20', timeEstimate: 240 }),
		T('B', { due: '2026-12-10', projects: ['[[A]]'] }),
		T('S', { projects: ['[[A]]', '[[B]]'], timeEstimate: 120 }),
	], LARGER);
	const plan = planToday(main, OPTS);
	assert.equal(sum(plan), 240);
	assert.equal(plan.jobs.find(j => j.title === 'S')?.parentTitle, 'B');
});

test('3 steps of steps count: A ⊃ B ⊃ C with only C estimated still shows C in Today', () => {
	const { main } = arranged([
		T('A', { due: '2026-12-20' }),
		T('B', { due: '2026-12-18', projects: ['[[A]]'] }),
		T('C', { due: '2026-12-15', projects: ['[[B]]'], timeEstimate: 120 }),
	]);
	assert.deepEqual(main.map(i => i.title), ['A']);
	const plan = planToday(main, OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['C']);
	assert.equal(sum(plan), 120);
	assert.equal(plan.unestimated, 0);
});

// 4
test('4 time already worked today comes off today\'s hours', () => {
	const now = new Date(2026, 11, 7, 14, 0);
	const tasks = [
		T('A', { due: '2026-12-08', status: 'done', timeEstimate: 180, timeEntries: [{ startTime: '2026-12-07T09:00:00', endTime: '2026-12-07T12:00:00' }] }),
		T('B', { due: '2026-12-09', timeEstimate: 180 }),
	];
	const { index, main } = arranged(tasks, { ...PLAN, now });
	const worked = model.minutesWorkedToday(index, tasks.map(t => t.path), now);
	assert.equal(worked, 180);
	const plan = planToday(main, { ...OPTS, now, workedToday: worked });
	assert.equal(plan.jobs[0].title, 'B');
	assert.equal(plan.jobs[0].today, 0, 'the three hours for today are already used');
});

test('4 only today\'s entries count, a running timer counts up to now, and a step\'s time counts through its deadline', () => {
	const now = new Date(2026, 11, 7, 14, 0);
	const tasks = [
		T('A', { due: '2026-12-10', timeEstimate: 300 }),
		// Oldest first, as TaskNotes keeps them.
		T('S', { projects: ['[[A]]'], timeEntries: [
			{ startTime: '2026-12-05T09:00:00', endTime: '2026-12-05T10:00:00' }, // another day
			{ startTime: '2026-12-06T22:00:00', endTime: '2026-12-07T01:00:00' }, // 60 min after midnight
			{ startTime: '2026-12-07T13:30:00' }, // still running: 30 min
		] }),
		T('Other', { timeEntries: [{ startTime: '2026-12-07T08:00:00', endTime: '2026-12-07T09:00:00' }] }),
	];
	assert.equal(model.minutesWorkedToday(indexOf(tasks), ['T/A.md'], now), 90);
});

// 6
test('6 with the larger estimate on, time tracked on a step does not come back as unsplit work', () => {
	const parent = (s: TaskDetail) => deadline('App', '2026-12-20', 120, [s], LARGER);
	const half = parent(step('Essay', 'App', { timeEstimate: 120, totalTrackedTime: 60 })).plan!;
	assert.equal(half.unsplitMinutes, 0);
	assert.equal(half.remainingMinutes, 60);
	const done = parent(step('Essay', 'App', { timeEstimate: 120, totalTrackedTime: 120, status: 'done' })).plan!;
	assert.equal(done.unsplitMinutes, 0);
	assert.equal(done.remainingMinutes, 0);
	// The part the steps really do not cover still counts, less time tracked on the deadline itself.
	const more = deadline('App', '2026-12-20', 300, [step('Essay', 'App', { timeEstimate: 120, totalTrackedTime: 60 })], LARGER).plan!;
	assert.equal(more.unsplitMinutes, 180);
	assert.equal(more.remainingMinutes, 240);
});

// 7
test('7 the time tiles add up to what Today gives, never more', () => {
	const plan = planToday([deadline('X', '2026-12-08', 75), deadline('Y', '2026-12-08', 105)], OPTS);
	const minutes = (tile: string): number => {
		let m = /^(\d+)m$/.exec(tile);
		if (m) return Number(m[1]);
		m = /^(\d+)h(\d\d)?$/.exec(tile);
		if (m) return Number(m[1]) * 60 + Number(m[2] ?? 0);
		m = /^(\d+(?:\.\d+)?)h$/.exec(tile);
		if (m) return Number(m[1]) * 60;
		throw new Error(`tile ${tile}`);
	};
	const tiles = plan.jobs.filter(j => j.today > 0).map(j => en.flap(j.today));
	assert.equal(tiles.reduce((n, t) => n + minutes(t), 0), 180, tiles.join(' + '));
});

// Changelog line 5/12: "Today appears once a task has an estimate" and its footnote.
test('changelog: a task whose estimate is used up is not reported as having no estimate', () => {
	const { main } = arranged([
		T('Used', { due: '2026-12-10', timeEstimate: 60, totalTrackedTime: 60 }),
		T('Next', { due: '2026-12-12', timeEstimate: 30 }),
	]);
	const plan = planToday(main, OPTS);
	assert.equal(plan.unestimated, 0);
});

// Changelog line 6: "the card and Today use the same figure" does not hold for waiting steps, by design.
test('changelog: Today leaves out steps you are waiting on, so it can be less than the card', () => {
	const app = deadline('App', '2026-12-20', 180, [step('Draft', 'App', { timeEstimate: 60 }), step('Letter', 'App', { timeEstimate: 60, contexts: ['waiting'] })], LARGER);
	assert.equal(app.plan!.remainingMinutes, 180);
	assert.equal(sum(planToday([app], OPTS)), 120);
});
