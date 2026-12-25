// Default settings must never plan less than 0.5.0 did: every piece of work 0.5.0 put in Today is still there,
// with the same minutes. A step with its own estimate may give part of them to steps inside it that are due sooner
// (0.5.0 did not show those at all): then the two together are the same minutes, or more. Scenarios are generated (fixed seed): deadlines, steps, nested deadlines, estimates,
// tracked time, finished and waiting steps, all dated in the future without a time, one parent each.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import * as now from '../src/model';
import { planToday } from '../src/today';
import type { PlanOptions, TaskDetail } from '../src/plan';
import * as old from './v050/model';
import { planToday as oldPlanToday } from './v050/today';

const NOW = new Date(2026, 11, 11, 9, 0);
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;

function rng(seed: number) {
	return () => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return seed / 2147483648;
	};
}

function scenario(r: () => number): TaskDetail[] {
	const tasks: TaskDetail[] = [];
	const day = (n: number) => `2026-12-${String(12 + n).padStart(2, '0')}`;
	const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
	let n = 0;
	const make = (parent: string | null, depth: number) => {
		const title = `N${n++}`;
		const t: TaskDetail = { path: `T/${title}.md`, title, status: 'open' };
		if (!parent || r() < 0.4) t.due = day(Math.floor(r() * 15));
		if (parent) t.projects = [`[[${parent}]]`];
		if (r() < 0.6) t.timeEstimate = pick([15, 30, 60, 90, 120, 240, 480]);
		if (t.timeEstimate && r() < 0.3) t.totalTrackedTime = Math.floor(r() * t.timeEstimate * 1.2);
		if (parent && r() < 0.15) t.status = 'done';
		if (parent && r() < 0.15) t.contexts = ['waiting'];
		tasks.push(t);
		if (depth < 3) for (let k = Math.floor(r() * 4); k > 0; k--) make(title, depth + 1);
	};
	for (let k = 1 + Math.floor(r() * 4); k > 0; k--) make(null, 0);
	return tasks;
}

function jobs(tasks: TaskDetail[], v: 'old' | 'now'): Map<string, number> {
	const out = new Map<string, number>();
	if (v === 'old') {
		const index = new old.TaskIndex(app);
		index.set(tasks);
		const { main } = old.arrange(old.sidebarItems(index, { now: NOW, urgentDays: 3, completed: ['done'], tags: [] }), index, PLAN);
		for (const j of oldPlanToday(main, { now: NOW, minutesPerDay: 180, bufferDays: 1 }).jobs) out.set(j.path, (out.get(j.path) ?? 0) + j.minutes);
	} else {
		const index = new now.TaskIndex(app);
		index.set(tasks);
		const { main } = now.arrange(now.sidebarItems(index, { now: NOW, urgentDays: 3, completed: ['done'], tags: [] }), index, PLAN);
		for (const j of planToday(main, { now: NOW, minutesPerDay: 180, bufferDays: 1 }).jobs) out.set(j.path, (out.get(j.path) ?? 0) + j.minutes);
	}
	return out;
}

test('parity: in 500 generated vaults, Today keeps every piece of work 0.5.0 planned, with the same minutes', () => {
	const r = rng(20261211);
	let compared = 0, extra = 0, split = 0;
	for (let i = 0; i < 500; i++) {
		const tasks = scenario(r);
		const before = jobs(tasks, 'old'), after = jobs(tasks, 'now');
		const inside = (path: string): string[] => tasks.filter(t => t.projects?.includes(`[[${path.slice(2, -3)}]]`)).flatMap(t => [t.path, ...inside(t.path)]);
		for (const [path, minutes] of before) {
			const found = inside(path).filter(p => !before.has(p)).reduce((n, p) => n + (after.get(p) ?? 0), 0);
			if (found > 0) split++;
			assert.equal((after.get(path) ?? 0) + found, Math.max(minutes, found), `vault ${i}, ${path}: 0.5.0 ${minutes} min, now ${after.get(path)}\n${JSON.stringify(tasks)}`);
			compared++;
		}
		for (const path of after.keys()) if (!before.has(path)) extra++;
	}
	console.log(`# parity: ${compared} jobs from 0.5.0 matched; ${extra} more found below them, ${split} steps shared their minutes with sooner ones inside`);
	assert.ok(compared > 500 && compared - split > 500);
});
