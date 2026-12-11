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
	 * Moment the plan has it finished by: the end of the day `bufferDays` before its due day, or its due
	 * moment when that buffer day is already over. A step goes by the earliest of its own and its deadlines'.
	 */
	finishBy: Date;
	/** The real deadline: its due moment (the end of the day for a date without a time). */
	due: Date;
	/** Its due moment has passed: it cannot be on time any more. */
	overdue: boolean;
	minutes: number;
	/** Minutes of today's hours this job gets. */
	today: number;
	/** Minutes to spare (positive) or missing (negative) by finishBy, if you work in this order. */
	slack: number;
}

export interface TodayPlan {
	/** Minutes a day the user said they can give. */
	capacity: number;
	/** Fewest minutes a day that keeps every job that still can be on time, on time. */
	need: number;
	/** Every estimated job in working order: what is due today, then overdue work, then the rest by finish. */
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
 * The buffer only moves that plan earlier; whether a job can still be on time is judged by its real due
 * moment. Overdue work is set apart: it does not count against work that can still be on time.
 * Waiting steps are left out: you cannot work on them, only chase them. A step shared by two deadlines
 * is one job, planned by the earlier; deadlines inside deadlines (`inner`) bring their own steps.
 */
export function planToday(deadlines: readonly CountdownItem[], o: TodayOptions): TodayPlan {
	const now = o.now;
	const today = startOfDay(now);
	const endOfToday = addDays(today, 1);
	const capacity = Math.max(1, Math.round(o.minutesPerDay));
	const worked = Math.max(0, Math.round(o.workedToday ?? 0));
	const buffer = Math.max(0, Math.round(o.bufferDays));

	interface Target { at: Date; due: Date }
	const targetOf = (d: DueDate): Target => {
		const due = d.hasTime ? d.at : addDays(startOfDay(d.at), 1);
		if (due.getTime() <= now.getTime() || buffer === 0) return { at: due, due };
		// The buffer counts whole days: finished by the end of the day `buffer` days before the due day.
		const buffered = addDays(startOfDay(d.at), 1 - buffer);
		if (buffered.getTime() > now.getTime()) return { at: buffered, due };
		return { at: due.getTime() < endOfToday.getTime() ? due : endOfToday, due };
	};
	const min = (a: Date, b: Date) => (b.getTime() < a.getTime() ? b : a);
	const combine = (a: Target, b: Target | null): Target => (b ? { at: min(a.at, b.at), due: min(a.due, b.due) } : a);
	const sooner = (a: Target, b: { finishBy: Date; due: Date }) => a.at.getTime() < b.finishBy.getTime() || (a.at.getTime() === b.finishBy.getTime() && a.due.getTime() < b.due.getTime());

	const byPath = new Map<string, Job>();
	const add = (job: Omit<Job, 'today' | 'slack' | 'overdue'>) => {
		const prev = byPath.get(job.path);
		if (!prev || sooner({ at: job.finishBy, due: job.due }, prev)) byPath.set(job.path, { ...job, overdue: job.due.getTime() <= now.getTime(), today: 0, slack: 0 });
	};
	// A deadline reached again through a parent with an earlier date is planned again by that date.
	const reached = new Map<string, { finishBy: Date; due: Date }>();
	const visit = (item: CountdownItem, cap: Target | null, outerTitle?: string): void => {
		if (item.done || item.waitingDays !== undefined) return;
		const own = combine(targetOf(item.due), cap);
		const prev = reached.get(item.path);
		if (prev && !sooner(own, prev)) return;
		reached.set(item.path, { finishBy: own.at, due: own.due });
		const inner = new Map((item.inner ?? []).map(i => [i.path, i]));
		const plan = item.plan;
		for (const step of plan?.steps ?? []) {
			// A step that is a deadline of its own is planned from its own steps, below.
			if (inner.has(step.path) || step.state === 'done' || step.state === 'waiting' || step.remainingMinutes <= 0) continue;
			const t = step.due ? combine(targetOf(step.due), own) : own;
			add({ path: step.path, title: step.title, parentTitle: item.title, finishBy: t.at, due: t.due, minutes: step.remainingMinutes });
		}
		// A deadline inside another counts its own estimate beyond its steps whatever the setting, as it did as a step.
		const unsplit = plan ? (outerTitle !== undefined && plan.steps.length > 0 ? plan.beyondSteps ?? 0 : plan.unsplitMinutes) : 0;
		if (unsplit > 0) {
			const split = plan!.steps.length > 0;
			add({ path: item.path, title: item.title || basename(item.path), parentTitle: split ? undefined : outerTitle, unsplit: split, finishBy: own.at, due: own.due, minutes: unsplit });
		}
		for (const i of inner.values()) visit(i, own, item.title);
	};

	let unestimated = 0;
	for (const item of deadlines) {
		if (item.done) continue;
		if (!hasEstimate(item, new Set())) unestimated++;
		visit(item, null);
	}

	const byFinish = (a: Job, b: Job) => a.finishBy.getTime() - b.finishBy.getTime() || a.due.getTime() - b.due.getTime() || a.minutes - b.minutes || a.title.localeCompare(b.title);
	const all = [...byPath.values()];
	const live = all.filter(j => !j.overdue).sort(byFinish);
	const overdue = all.filter(j => j.overdue).sort(byFinish);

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
	let late = overdue.length;
	const checks: Array<{ at: Date; total: number }> = [];
	for (const job of live) {
		total += job.minutes;
		job.slack = available(job.finishBy, capacity) - total;
		// Too late only when even the real deadline cannot be met; the buffer is a wish, not a wall.
		if (available(job.due, DAY_MINUTES) < total) late++;
		else checks.push({ at: available(job.finishBy, DAY_MINUTES) >= total ? job.finishBy : job.due, total });
	}
	for (const job of overdue) job.slack = -job.minutes;
	let lo = 0, hi = DAY_MINUTES;
	while (lo < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (checks.every(c => available(c.at, mid) >= c.total)) hi = mid;
		else lo = mid + 1;
	}

	// Working order: what the plan has finished today, then overdue work, then the rest. Today's hours go
	// down this list, never past what is left of the day.
	const dueToday = live.filter(j => j.finishBy.getTime() <= endOfToday.getTime());
	const jobs = [...dueToday, ...overdue, ...live.filter(j => !dueToday.includes(j))];
	let left = Math.min(Math.max(0, capacity - worked), minutesBetween(now, endOfToday));
	for (const job of jobs) {
		job.today = Math.min(left, job.minutes);
		left -= job.today;
	}
	return { capacity, need: lo, jobs, unestimated, late };
}

/** The calendar day to name for a job's finish: a finish at midnight is the end of the day before. */
export function finishDay(job: Pick<Job, 'finishBy'>): Date {
	const d = job.finishBy;
	return d.getHours() === 0 && d.getMinutes() === 0 && d.getSeconds() === 0 ? new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1) : d;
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
