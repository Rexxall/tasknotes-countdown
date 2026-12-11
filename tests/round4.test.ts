// Fourth review (Gemini): finish moments in order with longer buffers, entries in any order, steps of finished deadlines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { TaskIndex, deadlineRoots, minutesWorkedToday } from '../src/model';
import { planFor, trackedToday, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday } from '../src/today';

const NOW = new Date(2026, 11, 11, 9, 0); // Fri 11 Dec 2026, 9:00
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
function deadline(title: string, due: string, estimate: number, now = NOW): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, now, 3), plan: planFor(task, [], { ...PLAN, now }) };
}

test('R4 buffer of 2 days: work that is on time stays on time, at 9:00 and at 18:01', () => {
	for (const now of [NOW, new Date(2026, 11, 11, 18, 1)]) {
		const p = planToday([deadline('A', '2026-12-12', 180, now), deadline('B', '2026-12-13', 180, now)], { now, minutesPerDay: 180, bufferDays: 2 });
		assert.ok(p.jobs.every(j => j.slack >= 0), `${now.getHours()}:${now.getMinutes()} ${p.jobs.map(j => `${j.title} ${j.slack}`).join(', ')}`);
		assert.ok(p.need <= 180, `need ${p.need}`);
	}
});

test('R4 buffer of 3 days: two hours a day is enough, not six', () => {
	const p = planToday([deadline('A', '2026-12-13', 180), deadline('B', '2026-12-14', 180)], { now: NOW, minutesPerDay: 180, bufferDays: 3 });
	assert.ok(p.need <= 180, `need ${p.need}`);
	assert.ok(p.jobs.every(j => j.slack >= 0));
});

test('R4 property: whatever the data, the work that can still be on time is in order of its finish moment', () => {
	let seed = 4242;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	for (let i = 0; i < 400; i++) {
		const now = new Date(2026, 11, 11, Math.floor(r() * 24), Math.floor(r() * 60));
		const items = Array.from({ length: 1 + Math.floor(r() * 6) }, (_, k) => {
			const d = new Date(2026, 11, 10 + Math.floor(r() * 8), Math.floor(r() * 24), r() < 0.5 ? 0 : 30);
			const due = r() < 0.5 ? `2026-12-${String(d.getDate()).padStart(2, '0')}` : `2026-12-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
			return deadline(`J${k}`, due, [15, 60, 120, 180, 300, 600][Math.floor(r() * 6)], now);
		});
		const p = planToday(items, { now, minutesPerDay: [60, 180, 480][Math.floor(r() * 3)], bufferDays: Math.floor(r() * 4) });
		const live = p.jobs.filter(j => !j.late).map(j => j.finishBy.getTime());
		for (let k = 1; k < live.length; k++) assert.ok(live[k - 1] <= live[k], `case ${i}: ${live.map(t => new Date(t).toString()).join(' / ')}`);
	}
});

test('R4 today\'s entries count wherever they are in the list', () => {
	const t: TaskDetail = { path: 'a', timeEntries: [
		{ startTime: '2026-12-11T09:00:00', endTime: '2026-12-11T12:00:00' },
		{ startTime: '2026-12-08T09:00:00', endTime: '2026-12-08T10:00:00' }, // added afterwards by hand
	] };
	assert.equal(trackedToday(t, new Date(2026, 11, 11, 14, 0)), 180);
});

test('R4 time tracked today on an open step of a deadline finished days ago comes off today', () => {
	const now = new Date(2026, 11, 11, 14, 0);
	const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
	const index = new TaskIndex(app);
	index.set([
		{ path: 'T/A.md', title: 'A', status: 'done', due: '2026-12-08', completedDate: '2026-12-08' },
		{ path: 'T/S.md', title: 'S', status: 'open', projects: ['[[A]]'], timeEstimate: 240, timeEntries: [{ startTime: '2026-12-11T09:00:00', endTime: '2026-12-11T12:00:00' }] },
		{ path: 'T/B.md', title: 'B', status: 'open', due: '2026-12-13', timeEstimate: 180 },
	]);
	assert.equal(minutesWorkedToday(index, deadlineRoots(index, { tags: [], now, completed: ['done'] }), now), 180);
});
