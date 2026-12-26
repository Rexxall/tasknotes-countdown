import type { App } from 'obsidian';
import { basename, compareItems, countdown, dayDiff, isDone, matchesTags, parseDue, type CountdownItem, type DueDate } from './core';
import { currentRound, elapsedFraction, estimateOf, finishOffset, isBetweenRounds, isWaiting, linkTarget, paceFor, planFor, trackedToday, waitingDaysOf, type Blocker, type PlanOptions, type Resolver, type TaskDetail } from './plan';
import { gatherWork } from './today';

/**
 * One read of TaskNotes' tasks, shared by every view. Rebuilt after TaskNotes reports a change,
 * never on a timer, so opening more views costs nothing extra.
 */
export class TaskIndex {
	tasks: TaskDetail[] = [];
	loaded = false;
	private byPath = new Map<string, TaskDetail>();
	private children = new Map<string, TaskDetail[]>();
	private parentOf = new Map<string, string>();
	private parentsOf = new Map<string, string[]>();
	/** Repeating tasks whose due date belongs to a finished round: the date in the note. */
	private dueInNote = new Map<string, DueDate>();

	constructor(private app: App) {}

	readonly resolve: Resolver = (link, from) => this.app.metadataCache.getFirstLinkpathDest(link, from)?.path ?? (this.byPath.has(link) ? link : null);

	set(tasks: TaskDetail[]): void {
		this.dueInNote.clear();
		this.tasks = tasks.map(t => {
			const round = currentRound(t);
			if (round !== t) this.dueInNote.set(t.path, parseDue(t.due)!);
			return round;
		});
		this.byPath = new Map(this.tasks.map(t => [t.path, t]));
		this.children.clear();
		this.parentOf.clear();
		this.parentsOf.clear();
		for (const t of this.tasks) {
			const parents: string[] = [];
			for (const p of t.projects ?? []) {
				const parent = this.resolve(linkTarget(p), t.path);
				if (parent && parent !== t.path && this.byPath.has(parent) && !parents.includes(parent)) parents.push(parent);
			}
			if (parents.length) this.parentsOf.set(t.path, parents);
		}
		// Tasks that link to each other in a circle are nobody's step: folding each into the other would hide them all.
		const circular: Array<[string, string]> = [];
		for (const [path, parents] of this.parentsOf) for (const p of parents) if (this.isAbove(path, p)) circular.push([path, p]);
		for (const [path, parent] of circular) this.parentsOf.set(path, this.parentsOf.get(path)!.filter(p => p !== parent));
		for (const t of this.tasks) {
			for (const parent of this.parents(t.path)) {
				if (!this.children.has(parent)) this.children.set(parent, []);
				this.children.get(parent)!.push(t);
				if (!this.parentOf.has(t.path)) this.parentOf.set(t.path, parent);
			}
		}
		this.loaded = true;
	}

	/** Is `path` a parent of `from`, at any depth? */
	private isAbove(path: string, from: string): boolean {
		const seen = new Set<string>();
		const stack = [from];
		while (stack.length) {
			const p = stack.pop()!;
			if (p === path) return true;
			if (seen.has(p)) continue;
			seen.add(p);
			stack.push(...this.parents(p));
		}
		return false;
	}

	/** The date to count down to for a note whose own date reads `inNote`: another one only for a repeating task whose finished round it names. */
	dueNow(path: string, inNote: DueDate): DueDate | null {
		const stale = this.dueInNote.get(path);
		return stale && stale.at.getTime() === inNote.at.getTime() ? parseDue(this.get(path)?.due) : inNote;
	}

	/** Open tasks this one can only start after. A repeating task holds nothing up between rounds. */
	blockers(path: string, completed: readonly string[], now: Date): Blocker[] | undefined {
		const out: Blocker[] = [];
		for (const d of this.byPath.get(path)?.blockedBy ?? []) {
			if (typeof d !== 'string' && d.reltype && d.reltype.toUpperCase() !== 'FINISHTOSTART') continue;
			const link = linkTarget(typeof d === 'string' ? d : d.uid ?? '');
			const t = this.byPath.get(this.resolve(link, path) ?? `${link}.md`);
			if (!t || t.path === path || t.archived || isDone(t.status, completed) || isBetweenRounds(t, now) || out.some(b => b.path === t.path)) continue;
			out.push({ path: t.path, title: t.title?.trim() || basename(t.path) });
		}
		return out.length ? out : undefined;
	}

	/** Paths of the tasks this one names in its projects (its parents), in the index. */
	parents(path: string): readonly string[] {
		return this.parentsOf.get(path) ?? [];
	}

	get(path: string): TaskDetail | undefined {
		return this.byPath.get(path);
	}

	subtasks(path: string): TaskDetail[] {
		return this.children.get(path) ?? [];
	}

	parent(path: string): TaskDetail | undefined {
		const p = this.parentOf.get(path);
		return p ? this.byPath.get(p) : undefined;
	}
}

export interface Arranged {
	/** Deadlines to count down, soonest first; subtasks of a listed deadline are folded into it. */
	main: CountdownItem[];
	/** Open tasks marked as waiting on someone else, longest wait first. */
	waiting: CountdownItem[];
}

/**
 * Adds plans and waiting days from the index, folds subtasks into their parent, and pulls out waiting tasks.
 * Waiting steps the list does not include (a base that shows only dated notes) are added to `waiting`.
 */
export function arrange(items: CountdownItem[], index: TaskIndex, plan: PlanOptions, urgentDays = 3): Arranged {
	if (!index.loaded) return { main: items, waiting: [] };
	// One level, as in 0.5.0: a deadline counts as estimated when it or one of its steps has an estimate.
	const estimated = (t: TaskDetail): boolean => estimateOf(t) > 0 || index.subtasks(t.path).some(k => !k.archived && estimateOf(k) > 0);
	for (const item of items) {
		const task = index.get(item.path);
		if (!task) continue;
		if (item.done) item.finishedEarly = finishOffset(task);
		else {
			const subtasks = index.subtasks(item.path);
			item.plan = planFor(task, subtasks, plan, item.due);
			for (const st of item.plan?.steps ?? []) if (st.state !== 'done') st.waitsFor = index.blockers(st.path, plan.completed, plan.now);
			item.waitsFor = index.blockers(item.path, plan.completed, plan.now);
			item.estimated = estimated(task);
			item.ownEstimate = estimateOf(task) > 0;
			item.elapsed = elapsedFraction(task, plan.now);
		}
		if (!item.done && isWaiting(task, plan.waitingMarker)) {
			item.waitingDays = waitingDaysOf(task, plan.now);
			const parent = index.parent(item.path);
			if (parent) item.parentTitle = parent.title?.trim() || basename(parent.path);
		}
	}
	// A listed deadline inside another listed deadline: Today plans it with its parent, steps and all.
	const byPath = new Map(items.map(i => [i.path, i]));
	const nested = new Set<string>();
	for (const item of items) item.inner = undefined;
	for (const item of items) {
		for (const p of index.parents(item.path)) {
			const parent = byPath.get(p);
			// A finished deadline plans nothing: an open step in it stays in the list.
			if (!parent || (parent.done && !item.done)) continue;
			(parent.inner ??= []).push(item);
			nested.add(item.path);
		}
	}
	// The card counts the work Today finds below a deadline's steps too, so both give the same hours.
	for (const item of items) {
		// Only a listed step with steps of its own can hold more than the card has counted already.
		if (item.done || !item.plan || item.waitingDays !== undefined || !item.inner?.some(i => i.plan?.steps.length)) continue;
		const waiting = item.plan.steps.reduce((n, st) => n + (st.state === 'waiting' ? st.remainingMinutes : 0), 0);
		const left = [...gatherWork([item], plan).work.values()].reduce((n, w) => n + w.minutes, waiting);
		item.plan = { ...item.plan, remainingMinutes: left, ...paceFor(left, item.due, plan) };
	}
	const extra = new Map<string, CountdownItem>();
	for (const item of items) {
		if (item.done || !item.plan) continue;
		for (const st of item.plan.steps) {
			if (st.state !== 'waiting' || byPath.has(st.path) || extra.has(st.path)) continue;
			const due = st.due ?? item.due;
			extra.set(st.path, { path: st.path, title: st.title, due, done: false, countdown: countdown(due, plan.now, urgentDays), waitingDays: st.waitingDays, parentTitle: item.title });
		}
	}
	const waiting = [...items.filter(i => i.waitingDays !== undefined), ...extra.values()].sort((a, b) => (b.waitingDays ?? 0) - (a.waitingDays ?? 0));
	const main = items.filter(i => i.waitingDays === undefined && !nested.has(i.path));
	return { main, waiting };
}

/** Sidebar, status bar and note blocks: open tasks with a due date, filtered by tag (a subtask passes through its parent). */
export function sidebarItems(index: TaskIndex, o: { now: Date; urgentDays: number; completed: readonly string[]; tags: readonly string[] }): CountdownItem[] {
	const out: CountdownItem[] = [];
	for (const t of index.tasks) {
		if (t.archived || isDone(t.status, o.completed)) continue;
		const parent = index.parent(t.path);
		if (!matchesTags(t.tags, o.tags) && !(parent && matchesTags(parent.tags, o.tags))) continue;
		const own = parseDue(t.due);
		const due = own ?? (parent ? parseDue(parent.due) : null);
		if (!due) continue;
		out.push({ path: t.path, title: t.title?.trim() || basename(t.path), due, dueFromParent: !own || undefined, done: false, countdown: countdown(due, o.now, o.urgentDays) });
	}
	return out.sort(compareItems);
}

/** Deadlines finished in the last few days, newest first: the moment worth a small "3 days early". */
export function recentlyFinished(index: TaskIndex, o: { now: Date; completed: readonly string[]; tags: readonly string[]; days: number }): CountdownItem[] {
	const out: CountdownItem[] = [];
	for (const t of index.tasks) {
		if (t.archived || !isDone(t.status, o.completed)) continue;
		const done = parseDue(t.completedDate);
		const due = parseDue(t.due);
		if (!done || !due || dayDiff(done.at, o.now) > o.days) continue;
		const parent = index.parent(t.path);
		if (parent && !isDone(parent.status, o.completed)) continue; // a finished step shows inside its deadline
		if (!matchesTags(t.tags, o.tags)) continue;
		out.push({ path: t.path, title: t.title?.trim() || basename(t.path), due, done: true, countdown: countdown(due, o.now, 0, true), finishedEarly: finishOffset(t) });
	}
	return out.sort((a, b) => (parseDue(index.get(b.path)?.completedDate)?.at.getTime() ?? 0) - (parseDue(index.get(a.path)?.completedDate)?.at.getTime() ?? 0));
}

/**
 * Every task the sidebar plans for, open or done: those with a due date of their own or of their parent.
 * A task finished before yesterday is left out: no time can have been tracked on it today. Its open steps
 * stay in, through their own entry here. String compares only, no date parsing for finished tasks.
 */
export function deadlineRoots(index: TaskIndex, o: { tags: readonly string[]; now: Date; completed: readonly string[] }): string[] {
	const out: string[] = [];
	const y = new Date(o.now.getFullYear(), o.now.getMonth(), o.now.getDate() - 1);
	const floor = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
	for (const t of index.tasks) {
		if (t.archived) continue;
		if (t.completedDate && t.completedDate.slice(0, 10) < floor && isDone(t.status, o.completed)) continue;
		const parent = index.parent(t.path);
		if (!parseDue(t.due) && !(parent && parseDue(parent.due))) continue;
		if (matchesTags(t.tags, o.tags) || (parent && matchesTags(parent.tags, o.tags))) out.push(t.path);
	}
	return out;
}

/** Minutes tracked today on these tasks and everything under them, each task once. */
export function minutesWorkedToday(index: TaskIndex, roots: Iterable<string>, now: Date): number {
	const seen = new Set<string>();
	const stack = [...roots];
	let sum = 0;
	while (stack.length) {
		const path = stack.pop()!;
		if (seen.has(path)) continue;
		seen.add(path);
		const task = index.get(path);
		if (!task) continue;
		sum += trackedToday(task, now);
		for (const kid of index.subtasks(path)) stack.push(kid.path);
	}
	return sum;
}
