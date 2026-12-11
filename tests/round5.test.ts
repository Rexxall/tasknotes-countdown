// Fifth review (ChatGPT): buffers decided across all work, not job by job. A brute-force reference checks
// who can be on time; fixed cases from the review; running timers anywhere in the list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { planFor, hasRunningTimer, trackedMinutes, trackedToday, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday } from '../src/today';

const PLAN: PlanOptions = { now: new Date(2026, 11, 11, 9, 0), minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
function deadline(title: string, due: string, estimate: number, now: Date): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, now, 3), plan: planFor(task, [], { ...PLAN, now }) };
}
const stamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const dueEnd = (due: string) => { const d = parseDue(due)!; return d.hasTime ? d.at : new Date(d.at.getFullYear(), d.at.getMonth(), d.at.getDate() + 1); };

/** Fewest jobs that miss their real due time, over every order, working nonstop from now in 10-minute steps. */
function fewestLate(now: Date, jobs: Array<{ due: Date; minutes: number }>): number {
	let best = jobs.length;
	const permute = (left: typeof jobs, t: number, late: number) => {
		if (late >= best) return;
		if (left.length === 0) { best = late; return; }
		for (let i = 0; i < left.length; i++) {
			const j = left[i];
			let done = t;
			for (let m = 0; m < j.minutes; m += 10) done += 10 * 60000; // one 10-minute slot at a time
			permute([...left.slice(0, i), ...left.slice(i + 1)], done, late + (done > j.due.getTime() ? 1 : 0));
		}
	};
	permute(jobs, now.getTime(), 0);
	return best;
}

function needAt(items: CountdownItem[], now: Date, bufferDays: number) {
	return planToday(items, { now, minutesPerDay: 180, bufferDays });
}

test('R5 brute force: Today marks exactly as few jobs late as any order of work can, in 600 generated cases', () => {
	let seed = 51;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	let withLate = 0;
	for (let i = 0; i < 600; i++) {
		const now = new Date(2026, 11, 11, Math.floor(r() * 24), Math.floor(r() * 6) * 10);
		const n = 2 + Math.floor(r() * 3);
		const items = Array.from({ length: n }, (_, k) => {
			const at = new Date(now.getTime() + (1 + Math.floor(r() * 3 * 24 * 6)) * 10 * 60000);
			const due = r() < 0.4 ? stamp(at).slice(0, 10) : stamp(at);
			return deadline(`J${k}`, due, (1 + Math.floor(r() * 36)) * 10, now);
		});
		const bufferDays = Math.floor(r() * 4);
		const p = needAt(items, now, bufferDays);
		const ref = fewestLate(now, items.map(i => ({ due: dueEnd(stamp(i.due.at).slice(0, i.due.hasTime ? 16 : 10)), minutes: i.plan!.remainingMinutes })));
		assert.equal(p.late, ref, `case ${i} at ${stamp(now)}, buffer ${bufferDays}: ${items.map(it => `${stamp(it.due.at)}${it.due.hasTime ? '' : '(day)'} ${it.plan!.remainingMinutes}m`).join(', ')}`);
		if (ref > 0) withLate++;
		// Every row's slack, worked out independently: hours a day until the moment, minus the work before it.
		const capUntil = (t: Date, perDay: number) => {
			let total = 0;
			for (let d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); d.getTime() < t.getTime(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) {
				const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
				const from = Math.max(d.getTime(), now.getTime()), to = Math.min(end.getTime(), t.getTime());
				if (to > from) total += Math.min(perDay, Math.floor((to - from) / 60000));
			}
			return total;
		};
		const live = p.jobs.filter(j => !j.late), lost = p.jobs.filter(j => j.late);
		let before = 0;
		for (const j of live) {
			before += j.minutes;
			assert.equal(j.slack, capUntil(j.finishBy, 180) - before, `case ${i}: ${j.title}`);
		}
		// Late work is listed by real due time; what is ahead of one: planned work finishing by its due time, and late work listed before it.
		for (const [k, j] of lost.entries()) {
			const ahead = live.filter(x => x.finishBy.getTime() <= j.due.getTime()).reduce((n, x) => n + x.minutes, 0)
				+ lost.slice(0, k + 1).reduce((n, x) => n + x.minutes, 0);
			assert.equal(j.slack, Math.min(-1, capUntil(j.due, 180) - ahead), `case ${i}: late ${j.title}`);
		}
		// The pace is always a real answer, and with buffers it never asks more than without them once that is over the hours.
		const noBuffer = needAt(items, now, 0);
		assert.ok(p.need < 24 * 60 || noBuffer.need >= 24 * 60, `case ${i}: need ${p.need}`);
		if (noBuffer.need > 180) assert.equal(p.need, noBuffer.need, `case ${i}: over the hours, the pace is the one for the real due times`);
		else assert.ok(p.need <= 180, `case ${i}: need ${p.need} with buffer, ${noBuffer.need} without`);
	}
	assert.ok(withLate > 20, `only ${withLate} cases had late work`);
});

test('R5 ChatGPT case 1: two jobs that each keep the buffer but not together do not need 24 hours a day', () => {
	const now = new Date(2026, 11, 11, 20, 0);
	for (const b of [0, 1, 2, 3]) {
		const p = needAt([deadline('A', '2026-12-12', 180, now), deadline('B', '2026-12-12', 180, now)], now, b);
		assert.equal(p.late, 0, `buffer ${b}`);
		assert.equal(p.need, 180, `buffer ${b}`);
		assert.ok(p.jobs.every(j => j.slack >= 0), `buffer ${b}: ${p.jobs.map(j => j.slack).join(', ')}`);
	}
});

test('R5 ChatGPT case 2: a later job\'s buffer does not push an earlier real deadline out', () => {
	const now = new Date(2026, 11, 11, 23, 0);
	for (const b of [0, 1, 2, 3]) {
		const p = needAt([deadline('A', '2026-12-12T00:30', 80, now), deadline('B', '2026-12-12', 60, now)], now, b);
		assert.equal(p.late, 0, `buffer ${b}`);
		const a = p.jobs.find(j => j.title === 'A')!;
		assert.equal(a.today, 60, `buffer ${b}: A gets the hour left today`);
		assert.ok(a.slack >= 0, `buffer ${b}: A slack ${a.slack}`);
	}
});

test('R5 a running timer counts wherever it is in the list', () => {
	const now = new Date(2026, 11, 11, 14, 0);
	const t: TaskDetail = { path: 'a', timeEstimate: 600, timeEntries: [{ startTime: '2026-12-11T09:00:00' }, { startTime: '2026-12-08T09:00:00', endTime: '2026-12-08T10:00:00' }] };
	assert.equal(trackedToday(t, now), 300);
	assert.equal(trackedMinutes(t, now), 360);
	assert.equal(hasRunningTimer(t), true);
	assert.equal(trackedMinutes({ ...t, totalTrackedTime: 60 }, now), 360);
});

test('R6 a late job\'s shortfall counts the work ahead of it (buffer 0 to 3 days)', () => {
	const now = new Date(2026, 11, 11, 9, 0);
	for (const b of [0, 1, 2, 3]) {
		const p = needAt([deadline('A', '2026-12-11T11:00', 90, now), deadline('B', '2026-12-11T12:00', 120, now)], now, b);
		const late = p.jobs.find(j => j.title === 'B')!;
		assert.equal(late.late, true, `buffer ${b}`);
		assert.equal(late.slack, -30, `buffer ${b}`);
	}
});
