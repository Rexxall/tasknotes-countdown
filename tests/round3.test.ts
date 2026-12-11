// Third review (Gemini): one test per finding, from the reviewer's steps. Pure logic, fixed clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { Strings } from '../src/i18n';
import { TaskIndex, arrange, sidebarItems } from '../src/model';
import * as plan from '../src/plan';
import { planFor, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday, showsToday } from '../src/today';
import * as sample from '../src/sample';

const NOW = new Date(2026, 11, 11, 9, 0); // Fri 11 Dec 2026, 9:00
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const OPTS = { now: NOW, minutesPerDay: 180, bufferDays: 1 };
const at = (h: number, m = 0, d = 11) => new Date(2026, 11, d, h, m);
const T = (title: string, extra: Partial<TaskDetail>): TaskDetail => ({ path: `T/${title}.md`, title, status: 'open', ...extra });
const sum = (p: ReturnType<typeof planToday>) => p.jobs.reduce((n, j) => n + j.minutes, 0);
function indexOf(tasks: TaskDetail[]): TaskIndex {
	const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
	const index = new TaskIndex(app);
	index.set(tasks);
	return index;
}
/** The sidebar's list. */
function sidebar(tasks: TaskDetail[], o: PlanOptions = PLAN) {
	const index = indexOf(tasks);
	return arrange(sidebarItems(index, { now: o.now, urgentDays: 3, completed: ['done'], tags: [] }), index, o);
}
/** A default base: only notes with a due date of their own. */
function base(tasks: TaskDetail[], o: PlanOptions = PLAN) {
	const index = indexOf(tasks);
	const items: CountdownItem[] = tasks.filter(t => parseDue(t.due)).map(t => {
		const d = parseDue(t.due)!;
		return { path: t.path, title: t.title!, due: d, done: false, countdown: countdown(d, o.now, 3) };
	});
	return arrange(items, index, o);
}
function deadline(title: string, due: string, estimate: number, now = NOW): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, now, 3), plan: planFor(task, [], { ...PLAN, now }) };
}

// High 1
test('G-H1 a dated step under an undated step is counted once (default base)', () => {
	const { main } = base([T('A', { due: '2026-12-20' }), T('B', { projects: ['[[A]]'] }), T('C', { projects: ['[[B]]'], due: '2026-12-15', timeEstimate: 120 })]);
	assert.equal(sum(planToday(main, OPTS)), 120);
});
test('G-H1 four levels in the sidebar are counted once', () => {
	const { main } = sidebar([T('A', { due: '2026-12-20' }), T('B', { projects: ['[[A]]'] }), T('C', { projects: ['[[B]]'] }), T('D', { projects: ['[[C]]'], due: '2026-12-15', timeEstimate: 120 })]);
	assert.equal(sum(planToday(main, OPTS)), 120);
});
test('G-H1 a step shared through undated steps is counted once', () => {
	const viaBase = base([T('A', { due: '2026-12-20' }), T('B', { projects: ['[[A]]'] }), T('D', { due: '2026-12-12' }), T('S', { projects: ['[[B]]', '[[D]]'], timeEstimate: 120 })]);
	assert.equal(sum(planToday(viaBase.main, OPTS)), 120);
	const twoBranches = sidebar([T('A', { due: '2026-12-20' }), T('B1', { projects: ['[[A]]'] }), T('B2', { projects: ['[[A]]'] }), T('S', { projects: ['[[B1]]', '[[B2]]'], timeEstimate: 120 })]);
	assert.ok(sum(planToday(twoBranches.main, OPTS)) <= 120);
	assert.ok((twoBranches.main[0].plan?.remainingMinutes ?? 0) <= 120);
});

// High 2
test('G-H2 work that physically cannot be done in time does not drag down what can', () => {
	const now = at(9, 50);
	const plan2 = planToday([deadline('A', '2026-12-11T10:00', 600, now), deadline('B', '2026-12-11T11:10', 60, now), deadline('C', '2026-12-13', 30, now)], { ...OPTS, now });
	assert.equal(plan2.late, 1);
	const b = plan2.jobs.find(j => j.title === 'B')!;
	assert.ok(b.slack >= 0, `B slack ${b.slack}`);
	assert.equal(b.today, 60);
	assert.ok(plan2.need <= 180, `the rest needs ${plan2.need}`);
});

// Medium 1
test('G-M1 an estimate only on a waiting step two levels down does not bring Today up', () => {
	const { main } = base([T('A', { due: '2026-12-20' }), T('B', { projects: ['[[A]]'] }), T('C', { projects: ['[[B]]'], timeEstimate: 120, contexts: ['waiting'] })]);
	assert.equal(showsToday(planToday(main, OPTS)), false);
});

// Medium 2
test('G-M2 the line on top and the row agree at every minute, around the buffer and midnight', () => {
	const cases: Array<[Date, string, number]> = [[at(19, 59), '2026-12-12', 240], [at(20, 1), '2026-12-12', 240], [at(23, 50), '2026-12-12', 120], [at(0, 1, 12), '2026-12-12', 120]];
	for (const [now, due, est] of cases) {
		const p = planToday([deadline('A', due, est, now)], { ...OPTS, now });
		const rowOk = p.jobs[0].slack >= 0;
		const lineOk = p.need <= p.capacity && p.late === 0;
		assert.equal(rowOk, lineOk, `${now.toString()}: slack ${p.jobs[0].slack}, need ${p.need}, late ${p.late}`);
	}
});

// Medium 3
test('G-M3 overdue work does not take today\'s hours from work that is on time only with them', () => {
	const p = planToday([deadline('A', '2026-12-10', 180), deadline('B', '2026-12-13', 360)], OPTS);
	const b = p.jobs.find(j => j.title === 'B')!;
	assert.equal(b.slack, 0);
	assert.equal(b.today, 180, 'B is on time only if it gets today\'s three hours');
});

// Medium 6
test('G-M6 a shared step does not take an old date from a finished deadline', () => {
	const { main } = sidebar([T('A', { due: '2026-12-10', status: 'done' }), T('B', { due: '2026-12-20' }), T('S', { projects: ['[[A]]', '[[B]]'], timeEstimate: 90 })]);
	const p = planToday(main, OPTS);
	assert.equal(p.late, 0);
	assert.ok(p.jobs.every(j => !j.overdue && j.slack >= 0));
	const s = sidebar([T('A', { due: '2026-12-10', status: 'done' }), T('B', { due: '2026-12-20' }), T('S', { projects: ['[[A]]', '[[B]]'] }), T('S2', { projects: ['[[S]]'], due: '2026-12-18', timeEstimate: 30 })]);
	assert.equal(planToday(s.main, OPTS).late, 0);
});

// Medium 5: the fast path
test('G-M5 TaskNotes\' total is used as is, and the entries are read once per task, not on every call', () => {
	let reads = 0;
	const list = Array.from({ length: 5 }, (_, i) => ({ startTime: `2025-01-0${i + 1}T09:00:00`, endTime: `2025-01-0${i + 1}T10:00:00` }));
	const entries = new Proxy(list, { get(t, k, r) { if (k !== 'length' && typeof k === 'string' && /^\d+$/.test(k)) reads++; return Reflect.get(t, k, r); } });
	const t: TaskDetail = { path: 'a', timeEstimate: 120, totalTrackedTime: 60, timeEntries: entries };
	// Running timers may sit anywhere in the list (round 5), so the entries are read once per task, then remembered.
	for (let i = 0; i < 10; i++) assert.equal(plan.trackedMinutes(t, NOW), 60);
	assert.ok(reads <= list.length, `${reads} entry reads for 10 calls on ${list.length} entries`);
});

// Low 1
test('G-L1 a running entry with duration 0 counts the same in the work left and in today', () => {
	const t: TaskDetail = { path: 'a', timeEstimate: 120, timeEntries: [{ startTime: '2026-12-11T08:30:00', duration: 0 }] };
	assert.equal(plan.trackedMinutes(t, NOW), 30);
	assert.equal(plan.trackedToday(t, NOW), 30);
});
test('G-L1 on the day clocks go back, work from 23:00 to midnight counts', () => {
	const tz = process.env.TZ;
	process.env.TZ = 'America/New_York';
	try {
		const now = new Date(2026, 10, 1, 23, 59); // Sun 1 Nov 2026, 25 hours long in New York
		const t: TaskDetail = { path: 'a', timeEntries: [{ startTime: '2026-11-01T23:00:00', endTime: '2026-11-01T23:59:00' }] };
		assert.equal(plan.trackedToday(t, now), 59);
	} finally {
		process.env.TZ = tz;
		if (tz === undefined) delete process.env.TZ;
	}
});

// Low 2
test('G-L2 a nested deadline\'s own estimate keeps its parent as subtitle, as in 0.5.0', () => {
	const { main } = sidebar([T('A', { due: '2026-12-20' }), T('B', { due: '2026-12-18', projects: ['[[A]]'], timeEstimate: 120 }), T('C', { due: '2026-12-15', projects: ['[[B]]'] })]);
	const job = planToday(main, OPTS).jobs[0];
	assert.equal(job.parentTitle, 'A');
	assert.ok(!job.unsplit);
});
test('G-L2 larger estimate: time tracked on a middle step is not counted again', () => {
	const { main } = sidebar([T('A', { due: '2026-12-20', timeEstimate: 180 }), T('B', { due: '2026-12-18', projects: ['[[A]]'], totalTrackedTime: 60 }), T('C', { due: '2026-12-15', projects: ['[[B]]'], timeEstimate: 120 })], { ...PLAN, largerEstimate: true });
	assert.equal(sum(planToday(main, OPTS)), 120);
});

// Low 3
test('G-L3 the sample base is known with single quotes inside the expression too', () => {
	const b = sample.sampleFiles({ today: NOW, lang: 'en', taskNotes: true }).find(f => f.path.endsWith('.base'))!;
	assert.ok(sample.isSampleBase(b.content.replace(/"file\.inFolder\(\\"Countdown sample\\"\)"/, `"file.inFolder('Countdown sample')"`)));
});
test('G-L3 an overdue row does not name a finish day its tile does not show', () => {
	assert.equal(new Strings('en').todayRow('Fee', 0, -60, 'Dec 8', true), 'Fee, Overdue');
});
