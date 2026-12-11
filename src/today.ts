// "What do I do today, and what will I miss?" across every deadline at once. Each deadline's own
// pace can look fine while together they need more hours than the day has. Pure logic, no Obsidian imports.
import { basename, dayDiff, type CountdownItem, type DueDate } from './core';
import type { Plan } from './plan';

/** One piece of estimated work: an open step, or a deadline's own work that is not split into steps. */
export interface Job {
	path: string;
	title: string;
	/** The deadline this step belongs to; absent for the deadline's own work. */
	parentTitle?: string;
	/** The deadline's own estimate beyond its steps' estimates. */
	unsplit?: boolean;
	/**
	 * Moment it should be finished by: its due date (or its deadline's, whichever is earlier) minus the buffer,
	 * keeping the time of day. The buffer gives way when it would fall before now.
	 */
	finishBy: Date;
	/** Its due moment has passed: it cannot be on time any more. */
	overdue: boolean;
	minutes: number;
	/** Minutes of today's hours this job gets, earliest finish first. */
	today: number;
	/** Minutes to spare (positive) or missing (negative) by finishBy, if you work earliest-first. */
	slack: number;
}

export interface TodayPlan {
	/** Minutes a day the user said they can give. */
	capacity: number;
	/** Fewest minutes a day that finishes every job that still can be on time: the busiest stretch decides. */
	need: number;
	/** Every estimated job, earliest finish first. */
	jobs: Job[];
	/** Open deadlines with no estimate anywhere: not in the sums. */
	unestimated: number;
	/** Jobs that cannot be on time whatever the hours: overdue, or due sooner than the work takes. */
	late: number;
}

export interface TodayOptions {
	now: Date;
	minutesPerDay: number;
	bufferDays: number;
	/** Minutes already tracked today on these deadlines and their steps: they come off today's hours. */
	workedToday?: number;
}

const DAY_MINUTES = 24 * 60;

/**
 * Earliest finish first (Jackson's rule): with one person and fixed hours a day, working in this
 * order misses as little as possible, so its running totals tell which deadline cannot fit and by how much.
 * Waiting steps are left out: you cannot work on them, only chase them. A step shared by two deadlines
 * is one job; deadlines inside deadlines (`inner`) bring their own steps.
 */
export function planToday(deadlines: readonly CountdownItem[], o: TodayOptions): TodayPlan {
	const now = o.now;
	const today = startOfDay(now);
	const endOfToday = addDays(today, 1);
	const capacity = Math.max(1, Math.round(o.minutesPerDay));
	const worked = Math.max(0, Math.round(o.workedToday ?? 0));

	interface Target { at: Date; overdue: boolean }
	const targetOf = (due: DueDate): Target => {
		const end = due.hasTime ? due.at : addDays(startOfDay(due.at), 1);
		if (end.getTime() <= now.getTime()) return { at: end, overdue: true };
		const buffered = due.hasTime
			? new Date(due.at.getFullYear(), due.at.getMonth(), due.at.getDate() - o.bufferDays, due.at.getHours(), due.at.getMinutes(), due.at.getSeconds())
			: addDays(startOfDay(due.at), 1 - o.bufferDays);
		if (buffered.getTime() > now.getTime()) return { at: buffered, overdue: false };
		return { at: end.getTime() < endOfToday.getTime() ? end : endOfToday, overdue: false };
	};
	const earlier = (a: Target, b: Target | null): Target => (b && b.at.getTime() < a.at.getTime() ? b : a);

	const byPath = new Map<string, Job>();
	const add = (job: Omit<Job, 'today' | 'slack'>) => {
		const prev = byPath.get(job.path);
		if (!prev || job.finishBy.getTime() < prev.finishBy.getTime()) byPath.set(job.path, { ...job, today: 0, slack: 0 });
	};
	const visited = new Set<string>();
	const visit = (item: CountdownItem, cap: Target | null, outerTitle?: string): void => {
		if (item.done || item.waitingDays !== undefined || visited.has(item.path)) return;
		visited.add(item.path);
		const own = earlier(targetOf(item.due), cap);
		const inner = new Map((item.inner ?? []).map(i => [i.path, i]));
		const plan = item.plan;
		for (const step of plan?.steps ?? []) {
			// A step that is a deadline of its own is planned from its own steps, below.
			if (inner.has(step.path) || step.state === 'done' || step.state === 'waiting' || step.remainingMinutes <= 0) continue;
			const t = step.due ? earlier(targetOf(step.due), own) : own;
			add({ path: step.path, title: step.title, parentTitle: item.title, finishBy: t.at, overdue: t.overdue, minutes: step.remainingMinutes });
		}
		if (plan && plan.unsplitMinutes > 0) {
			const split = plan.steps.length > 0;
			add({ path: item.path, title: item.title || basename(item.path), parentTitle: split ? undefined : outerTitle, unsplit: split, finishBy: own.at, overdue: own.overdue, minutes: plan.unsplitMinutes });
		}
		for (const i of inner.values()) visit(i, own, item.title);
	};

	let unestimated = 0;
	for (const item of deadlines) {
		if (item.done) continue;
		if (!hasEstimate(item, new Set())) unestimated++;
		visit(item, null);
	}

	const jobs = [...byPath.values()];
	jobs.sort((a, b) => a.finishBy.getTime() - b.finishBy.getTime() || a.minutes - b.minutes || a.title.localeCompare(b.title));

	/** Minutes of work from now until `at`, at `perDay` minutes a day, today's minus what is already worked. */
	const available = (at: Date, perDay: number): number => {
		if (at.getTime() <= now.getTime()) return 0;
		const firstEnd = at.getTime() < endOfToday.getTime() ? at : endOfToday;
		let total = Math.min(Math.max(0, perDay - worked), minutesBetween(now, firstEnd));
		if (at.getTime() <= endOfToday.getTime()) return total;
		const lastDay = startOfDay(at);
		total += Math.max(0, dayDiff(endOfToday, lastDay)) * perDay;
		total += Math.min(perDay, minutesBetween(lastDay, at));
		return total;
	};

	let total = 0;
	let left = Math.max(0, capacity - worked);
	const due: Array<{ at: Date; total: number }> = [];
	let late = 0;
	for (const job of jobs) {
		total += job.minutes;
		job.slack = available(job.finishBy, capacity) - total;
		job.today = Math.min(left, job.minutes);
		left -= job.today;
		if (job.overdue || available(job.finishBy, DAY_MINUTES) < total) late++;
		else due.push({ at: job.finishBy, total });
	}
	// The fewest minutes a day that keeps every job that can still be on time, on time.
	let lo = 0, hi = DAY_MINUTES;
	while (lo < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (due.every(d => available(d.at, mid) >= d.total)) hi = mid;
		else lo = mid + 1;
	}
	return { capacity, need: lo, jobs, unestimated, late };
}

/** Has an estimate anywhere: its own, a step's, or one of the deadlines inside it. */
function hasEstimate(item: CountdownItem, seen: Set<string>): boolean {
	if (seen.has(item.path)) return false;
	seen.add(item.path);
	const own = item.estimated ?? hasWork(item.plan);
	return own || (item.inner ?? []).some(i => hasEstimate(i, seen));
}

function hasWork(plan: Plan | null | undefined): boolean {
	return !!plan && plan.remainingMinutes > 0;
}

/** Today shows only once some work you can do now has an estimate; before that there is nothing to plan. */
export function showsToday(plan: TodayPlan): boolean {
	return plan.jobs.length > 0;
}

/**
 * Rows worth showing in a narrow panel, earliest first: everything that gets time today, the first job
 * that will not fit (the rest only follow from it), then the next ones up to `limit`.
 */
export function visibleJobs(plan: TodayPlan, limit: number): Job[] {
	const keep = new Set(plan.jobs.filter(j => j.today > 0));
	const firstLate = plan.jobs.find(j => j.slack < 0);
	if (firstLate) keep.add(firstLate);
	for (const j of plan.jobs) {
		if (keep.size >= limit) break;
		keep.add(j);
	}
	return plan.jobs.filter(j => keep.has(j));
}

/** The load meter: its value never goes above its maximum; past capacity the bar is simply full. */
export function loadMeter(plan: TodayPlan): { value: number; max: number; ratio: number } {
	const value = Math.min(plan.need, plan.capacity);
	return { value, max: plan.capacity, ratio: value / plan.capacity };
}

function startOfDay(d: Date): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, n: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function minutesBetween(a: Date, b: Date): number {
	return Math.max(0, Math.floor((b.getTime() - a.getTime()) / 60000));
}
