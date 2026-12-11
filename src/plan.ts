// "Can I make it?" — the part a plain countdown cannot do, because it needs TaskNotes'
// subtasks, time estimates, tracked time and statuses. Pure logic, no Obsidian imports.
import { dayDiff, isDone, parseDue, type DueDate, type TaskLike } from './core';

export interface PlanOptions {
	now: Date;
	/** Minutes a day the user can give to deadlines. */
	minutesPerDay: number;
	/** Days kept free before each step's due date. */
	bufferDays: number;
	completed: readonly string[];
	/** Status TaskNotes gives new tasks; anything else counts as started. */
	defaultStatus: string;
	/** Context, tag or status that marks "waiting on someone else". */
	waitingMarker: string;
	/** Count the deadline's own estimate when it is larger than its steps' estimates together. Off by default. */
	largerEstimate?: boolean;
}

export type StepState = 'done' | 'waiting' | 'started' | 'start-now' | 'late' | 'later';

export interface Step {
	path: string;
	title: string;
	state: StepState;
	/** Latest day to start and still finish before the step's (or parent's) due date. */
	startBy: Date | null;
	/** Day the step is planned to be finished: its due date (or the parent's) minus the buffer. */
	finishBy: Date | null;
	/** Its own due date, or the parent's when it has none. */
	due: DueDate | null;
	/** Whole days this step has been waiting, for waiting steps. */
	waitingDays: number | null;
	remainingMinutes: number;
}

export interface Plan {
	steps: Step[];
	doneSteps: number;
	openSteps: number;
	/**
	 * Work left: open steps' estimates minus time already tracked (the deadline's own estimate when it has
	 * no steps). With `largerEstimate`, the deadline's own estimate when that is larger. 0 when nothing is estimated.
	 */
	remainingMinutes: number;
	/** With `largerEstimate`: the deadline's own estimate beyond what its steps cover, work not split into steps yet. */
	unsplitMinutes: number;
	/** The deadline's own estimate beyond what its steps cover, whatever the setting. For a deadline inside another one. */
	beyondSteps?: number;
	/** remainingMinutes spread over the days left (today counts as one day). */
	minutesPerDay: number;
	/** More work a day than the user said they can give. */
	tight: boolean;
}

export interface TaskDetail extends TaskLike {
	projects?: string[];
	contexts?: string[];
	timeEstimate?: number;
	totalTrackedTime?: number;
	timeEntries?: Array<{ startTime?: string; endTime?: string; duration?: number }>;
	dateCreated?: string;
	dateModified?: string;
	scheduled?: string;
	completedDate?: string;
}

/** "[[Folder/Note|alias]]", "[alias](Folder/Note.md)" or a bare name → the link target without alias or heading. */
export function linkTarget(raw: string): string {
	const s = raw.trim();
	const wiki = /^!?\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]$/.exec(s);
	if (wiki) return wiki[1].trim();
	const md = /^\[[^\]]*\]\(([^)#]+)(?:#[^)]*)?\)$/.exec(s);
	if (md) return decodeURIComponent(md[1].trim()).replace(/^<|>$/g, '');
	return s;
}

export type Resolver = (link: string, fromPath: string) => string | null;

/** Tasks that name `parentPath` in their projects — how TaskNotes links a subtask to its parent. */
export function subtasksOf(parentPath: string, tasks: readonly TaskDetail[], resolve: Resolver): TaskDetail[] {
	return tasks.filter(t => t.path !== parentPath && (t.projects ?? []).some(p => resolve(linkTarget(p), t.path) === parentPath));
}

/**
 * Minutes tracked on a task: TaskNotes' total, or its finished entries when that is more. With `now`, a timer
 * still running counts up to now as well, the same way `trackedToday` counts it, so the work left and
 * today's hours go down together.
 */
export function trackedMinutes(t: TaskDetail, now?: Date): number {
	const total = typeof t.totalTrackedTime === 'number' && t.totalTrackedTime > 0 ? t.totalTrackedTime : 0;
	let closed = 0, running = 0;
	for (const e of t.timeEntries ?? []) {
		if (typeof e.duration === 'number') closed += e.duration;
		else if (e.startTime && e.endTime) closed += Math.max(0, (Date.parse(e.endTime) - Date.parse(e.startTime)) / 60000);
		else if (e.startTime && now) {
			const start = Date.parse(e.startTime);
			if (!isNaN(start)) running += Math.max(0, (now.getTime() - start) / 60000);
		}
	}
	return Math.round(Math.max(total, closed) + running);
}

export function estimateOf(t: TaskDetail): number {
	return typeof t.timeEstimate === 'number' && t.timeEstimate > 0 ? t.timeEstimate : 0;
}

export function remainingOf(t: TaskDetail, now?: Date): number {
	return Math.max(0, estimateOf(t) - trackedMinutes(t, now));
}

/** Finished entries that touch a day, worked out once per task per day: a vault keeps years of entries. */
const dayCache = new WeakMap<TaskDetail, { day: string; closed: number; running: number[] }>();

function ymd(d: Date): string {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Minutes of a task's time entries that fall today, up to now; a running timer counts until now. */
export function trackedToday(t: TaskDetail, now: Date): number {
	const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
	const day = ymd(from);
	let c = dayCache.get(t);
	if (!c || c.day !== day) {
		// ISO strings sort by date: an entry that ended before yesterday (any time zone) cannot touch today.
		const floor = ymd(new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1));
		c = { day, closed: 0, running: [] };
		for (const e of t.timeEntries ?? []) {
			if (!e.startTime || (e.endTime && e.endTime.slice(0, 10) < floor)) continue;
			const start = Date.parse(e.startTime);
			if (isNaN(start)) continue;
			if (!e.endTime) {
				c.running.push(start);
				continue;
			}
			const end = Date.parse(e.endTime);
			if (isNaN(end)) continue;
			const dayEnd = from.getTime() + 24 * 3600000;
			c.closed += Math.max(0, Math.min(end, dayEnd) - Math.max(start, from.getTime())) / 60000;
		}
		dayCache.set(t, c);
	}
	let sum = c.closed;
	for (const start of c.running) sum += Math.max(0, now.getTime() - Math.max(start, from.getTime())) / 60000;
	return Math.round(sum);
}

/**
 * Work below a task, through every level of its subtasks. `work`: minutes left; a task with steps is its
 * steps' work plus any of its own estimate they do not cover. `cover`: how much of an estimate the task
 * and everything under it accounts for, done or not.
 */
export interface Tree {
	work(t: TaskDetail): number;
	cover(t: TaskDetail): number;
}

/** Without a task index: one level, as the steps' own estimates. */
export function flatTree(o: PlanOptions): Tree {
	return {
		work: t => (isDone(t.status, o.completed) ? 0 : remainingOf(t, o.now)),
		cover: t => Math.max(estimateOf(t), trackedMinutes(t, o.now)),
	};
}

/** Through every level, with `kids` giving a task's subtasks. Each task is worked out once; loops count as nothing. */
export function deepTree(kids: (t: TaskDetail) => readonly TaskDetail[], o: PlanOptions): Tree {
	const work = new Map<TaskDetail, number>(), cover = new Map<TaskDetail, number>();
	const busy = new Set<TaskDetail>();
	const open = (t: TaskDetail) => kids(t).filter(k => !k.archived);
	const coverOf = (t: TaskDetail): number => {
		const known = cover.get(t);
		if (known !== undefined) return known;
		if (busy.has(t)) return 0;
		busy.add(t);
		const below = open(t).reduce((n, k) => n + coverOf(k), 0);
		busy.delete(t);
		const v = Math.max(estimateOf(t), trackedMinutes(t, o.now), below);
		cover.set(t, v);
		return v;
	};
	const workOf = (t: TaskDetail): number => {
		const known = work.get(t);
		if (known !== undefined) return known;
		if (busy.has(t) || isDone(t.status, o.completed)) return 0;
		busy.add(t);
		const list = open(t);
		let v: number;
		if (list.length === 0) v = remainingOf(t, o.now);
		else {
			const covered = list.reduce((n, k) => n + coverOf(k), 0);
			v = list.reduce((n, k) => n + workOf(k), 0) + Math.max(0, estimateOf(t) - covered - trackedMinutes(t, o.now));
		}
		busy.delete(t);
		work.set(t, v);
		return v;
	};
	return { work: workOf, cover: coverOf };
}

export function isWaiting(t: TaskDetail, marker: string): boolean {
	const m = marker.trim().replace(/^[@#]/, '').toLowerCase();
	if (!m) return false;
	const norm = (v: string) => v.replace(/^[@#]/, '').toLowerCase();
	return (t.contexts ?? []).some(c => norm(c) === m) || (t.tags ?? []).some(c => norm(c) === m) || (t.status ?? '').toLowerCase() === m;
}

/** Whole days since the task last changed (or was created), never negative. */
export function waitingDaysOf(t: TaskDetail, now: Date): number | null {
	const since = parseDue(t.dateModified ?? '') ?? parseDue(t.dateCreated ?? '');
	return since ? Math.max(0, dayDiff(since.at, now)) : null;
}

/**
 * The plan under one deadline. Each open step gets a latest start day: its own due date
 * (or the parent's) minus the buffer, minus the days its remaining work needs at minutesPerDay.
 */
export function planFor(parent: TaskDetail, subtasks: readonly TaskDetail[], o: PlanOptions, tree: Tree = flatTree(o)): Plan | null {
	const parentDue = parseDue(parent.due);
	const kids = subtasks.filter(t => !t.archived);
	const today = startOfDay(o.now);
	const daysLeft = parentDue ? Math.max(1, dayDiff(o.now, parentDue.at) + (parentDue.hasTime ? 0 : 1)) : 1;

	if (kids.length === 0) {
		const remaining = remainingOf(parent, o.now);
		if (remaining === 0) return null;
		const perDay = Math.ceil(remaining / daysLeft);
		return { steps: [], doneSteps: 0, openSteps: 0, remainingMinutes: remaining, unsplitMinutes: remaining, beyondSteps: remaining, minutesPerDay: perDay, tight: perDay > o.minutesPerDay };
	}

	const steps: Step[] = kids.map(t => {
		const done = isDone(t.status, o.completed);
		const remaining = done ? 0 : tree.work(t);
		const due = parseDue(t.due) ?? parentDue;
		let startBy: Date | null = null;
		let finishBy: Date | null = null;
		if (!done && due) {
			const workDays = remaining > 0 ? Math.ceil(remaining / Math.max(1, o.minutesPerDay)) : 1;
			finishBy = new Date(due.at.getFullYear(), due.at.getMonth(), due.at.getDate() - o.bufferDays);
			startBy = new Date(due.at.getFullYear(), due.at.getMonth(), due.at.getDate() - o.bufferDays - (workDays - 1));
		}
		const waiting = !done && isWaiting(t, o.waitingMarker);
		const started = trackedMinutes(t, o.now) > 0 || (!!t.status && t.status.toLowerCase() !== o.defaultStatus.toLowerCase());
		let state: StepState;
		if (done) state = 'done';
		else if (waiting) state = 'waiting';
		else if (started) state = 'started';
		else if (startBy && startBy.getTime() < today.getTime()) state = 'late';
		else if (startBy && startBy.getTime() === today.getTime()) state = 'start-now';
		else state = 'later';
		return { path: t.path, title: t.title?.trim() || t.path.replace(/^.*\//, '').replace(/\.md$/i, ''), state, startBy, finishBy, due: done ? null : due, waitingDays: waiting ? waitingDaysOf(t, o.now) : null, remainingMinutes: remaining };
	});

	const order: Record<StepState, number> = { late: 0, 'start-now': 1, waiting: 2, started: 3, later: 4, done: 5 };
	steps.sort((a, b) => order[a.state] - order[b.state] || (a.startBy?.getTime() ?? Infinity) - (b.startBy?.getTime() ?? Infinity) || a.title.localeCompare(b.title));
	const inSteps = steps.reduce((n, s) => n + s.remainingMinutes, 0);
	// By default the steps are the plan, as before 0.5. With largerEstimate, a deadline estimated at 15 h
	// with 7 h of estimated steps still has 8 h nobody has split out yet: the larger of the two counts.
	// The steps cover their whole estimates (or the time tracked on them, if more), done or not, so time
	// tracked on a step never comes back as unsplit work; time tracked on the deadline itself comes off it.
	const covered = kids.reduce((n, t) => n + tree.cover(t), 0);
	const beyond = Math.max(0, estimateOf(parent) - covered - trackedMinutes(parent, o.now));
	const unsplit = o.largerEstimate ? beyond : 0;
	const remaining = inSteps + unsplit;
	const perDay = Math.ceil(remaining / daysLeft);
	return {
		steps,
		doneSteps: steps.filter(s => s.state === 'done').length,
		openSteps: steps.filter(s => s.state !== 'done').length,
		remainingMinutes: remaining,
		unsplitMinutes: unsplit,
		beyondSteps: beyond,
		minutesPerDay: perDay,
		tight: remaining > 0 && perDay > o.minutesPerDay,
	};
}

/** Paths of tasks whose parent is also in the list: they show inside the parent's card, not as rows of their own. */
export function nestedPaths(paths: ReadonlySet<string>, tasks: readonly TaskDetail[], resolve: Resolver): Set<string> {
	const out = new Set<string>();
	for (const t of tasks) {
		if (!paths.has(t.path)) continue;
		if ((t.projects ?? []).some(p => {
			const parent = resolve(linkTarget(p), t.path);
			return !!parent && parent !== t.path && paths.has(parent);
		})) out.add(t.path);
	}
	return out;
}

function startOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}


/**
 * How much of the time from start to deadline has gone, 0–1. Start is the scheduled date when it
 * falls before the deadline, otherwise the creation date. Null when either end is missing.
 */
export function elapsedFraction(t: TaskDetail, now: Date): number | null {
	const due = parseDue(t.due);
	if (!due) return null;
	const scheduled = parseDue(t.scheduled);
	const created = parseDue(t.dateCreated);
	const start = scheduled && scheduled.at.getTime() < due.at.getTime() ? scheduled : created;
	if (!start) return null;
	const end = due.hasTime ? due.at.getTime() : new Date(due.at.getFullYear(), due.at.getMonth(), due.at.getDate() + 1).getTime();
	const span = end - start.at.getTime();
	if (span <= 0) return null;
	return Math.min(1, Math.max(0, (now.getTime() - start.at.getTime()) / span));
}

/** Days finished before the due date: positive is early, 0 on the day, negative late. Null without both dates. */
export function finishOffset(t: TaskDetail): number | null {
	const due = parseDue(t.due);
	const done = parseDue(t.completedDate);
	return due && done ? dayDiff(done.at, due.at) : null;
}
