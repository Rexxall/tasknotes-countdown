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
	 * The one moment every figure for this job is worked out against: the end of the day `bufferDays`
	 * before its due day while the job alone still fits before it, its real due moment otherwise.
	 */
	finishBy: Date;
	/** The real deadline: its due moment (the end of the day for a date without a time). */
	due: Date;
	/** Its due moment has passed. */
	overdue: boolean;
	/** Cannot be on time whatever the hours: overdue, or due sooner than the work takes. Left out of the sums. */
	late: boolean;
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
	/** Every estimated job in working order: what can still be on time first, then the rest. */
	jobs: Job[];
	/** Open deadlines with no estimate anywhere: not in the sums. */
	unestimated: number;
	/** Jobs that cannot be on time whatever the hours. */
	late: number;
	/** The next moment the plan reads differently without any task changing, if any. */
	nextChange: Date | null;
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
 * Every figure for a job uses one moment, its `finishBy`. Work that cannot be on time whatever the hours
 * (overdue, or due sooner than it takes) is set apart: it is not in the running totals and gets today's
 * hours only after the work that still can be on time.
 * Steps are one level deep, as in 0.5.0. A listed deadline inside another is planned as that deadline's
 * step when it has an estimate of its own, and through its own steps when it has none.
 * Waiting steps are left out: you cannot work on them, only chase them. A step shared by two deadlines
 * is one job, planned by the earlier.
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
		// The buffer counts whole days: finished by the end of the day `buffer` days before the due day.
		return { at: buffer === 0 ? due : min(due, addDays(startOfDay(d.at), 1 - buffer)), due };
	};
	const combine = (a: Target, b: Target | null): Target => (b ? { at: min(a.at, b.at), due: min(a.due, b.due) } : a);
	const sooner = (a: Target, b: Target) => a.at.getTime() < b.at.getTime() || (a.at.getTime() === b.at.getTime() && a.due.getTime() < b.due.getTime());

	interface Draft { path: string; title: string; parentTitle?: string; unsplit?: boolean; target: Target; minutes: number }
	const byPath = new Map<string, Draft>();
	const add = (d: Draft) => {
		const prev = byPath.get(d.path);
		if (!prev || sooner(d.target, prev.target)) byPath.set(d.path, d);
	};
	// A deadline reached again through a parent with an earlier date is planned again by that date.
	const reached = new Map<string, Target>();
	/** Plans a deadline's steps; returns the minutes it added through steps without an estimate of their own. */
	const visit = (item: CountdownItem, cap: Target | null, outerTitle?: string): number => {
		if (item.done || item.waitingDays !== undefined) return 0;
		// A date inherited from a parent says nothing here: the parent planning it gives the date.
		const own = item.dueFromParent && cap ? cap : combine(targetOf(item.due), cap);
		const prev = reached.get(item.path);
		if (prev && !sooner(own, prev)) return 0;
		reached.set(item.path, own);
		const inner = new Map((item.inner ?? []).map(i => [i.path, i]));
		const plan = item.plan;
		let added = 0, through = 0;
		for (const step of plan?.steps ?? []) {
			if (step.state === 'done' || step.state === 'waiting') continue;
			const sub = inner.get(step.path);
			if (sub && !sub.ownEstimate) {
				// A listed step with no estimate of its own: its work is its own steps'.
				const m = visit(sub, own, item.title);
				through += m;
				added += m;
				continue;
			}
			if (step.remainingMinutes <= 0) continue;
			const t = step.due ? combine(targetOf(step.due), own) : own;
			add({ path: step.path, title: step.title, parentTitle: item.title, target: t, minutes: step.remainingMinutes });
			added += step.remainingMinutes;
		}
		// With the larger estimate on, work found below steps without estimates comes off the deadline's unsplit part.
		const unsplit = plan ? Math.max(0, plan.unsplitMinutes - (plan.steps.length > 0 ? through : 0)) : 0;
		if (unsplit > 0) {
			const split = plan!.steps.length > 0;
			add({ path: item.path, title: item.title || basename(item.path), parentTitle: split ? undefined : outerTitle, unsplit: split, target: own, minutes: unsplit });
			added += unsplit;
		}
		return added;
	};

	let unestimated = 0;
	for (const item of deadlines) {
		if (item.done) continue;
		if (!hasEstimate(item, new Set())) unestimated++;
		visit(item, null);
	}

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

	// Each job's finish moment is settled before ordering, by one rule that looks at the job alone: the
	// buffered moment while the job by itself still fits before it, the real deadline otherwise. Ordering by
	// the settled moment keeps earliest-finish-first true; nothing changes a moment after this.
	const finishOf = (d: Draft): Date => (d.target.at.getTime() > now.getTime() && available(d.target.at, DAY_MINUTES) >= d.minutes ? d.target.at : d.target.due);
	const drafts = [...byPath.values()].map(d => ({ d, finishBy: finishOf(d) }));
	drafts.sort((a, b) => a.finishBy.getTime() - b.finishBy.getTime() || a.d.target.due.getTime() - b.d.target.due.getTime() || a.d.minutes - b.d.minutes || a.d.title.localeCompare(b.d.title));
	const live: Job[] = [], lost: Job[] = [];
	const changes: number[] = [endOfToday.getTime()];
	const checks: Array<{ at: Date; total: number }> = [];
	let total = 0;
	for (const { d, finishBy } of drafts) {
		const job: Job = { path: d.path, title: d.title, parentTitle: d.parentTitle, unsplit: d.unsplit, finishBy, due: d.target.due, overdue: d.target.due.getTime() <= now.getTime(), late: false, minutes: d.minutes, today: 0, slack: 0 };
		if (job.overdue || available(job.due, DAY_MINUTES) < total + job.minutes) {
			job.late = true;
			job.finishBy = job.due;
			job.slack = Math.min(-1, available(job.due, capacity) - total - job.minutes);
			lost.push(job);
			continue;
		}
		total += job.minutes;
		job.slack = available(job.finishBy, capacity) - total;
		live.push(job);
		checks.push({ at: job.finishBy, total });
		// Moments the verdict can flip by the clock alone: the buffer can no longer be kept, the work no longer fits.
		changes.push(job.due.getTime(), d.target.at.getTime(), d.target.at.getTime() - d.minutes * 60000, job.due.getTime() - total * 60000);
	}
	let lo = 0, hi = DAY_MINUTES;
	while (lo < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (checks.every(c => available(c.at, mid) >= c.total)) hi = mid;
		else lo = mid + 1;
	}

	// Today's hours go first to what can still be on time, then to the rest; never past what is left of the day.
	const jobs = [...live, ...lost];
	const dayLeft = minutesBetween(now, endOfToday);
	let left = Math.min(Math.max(0, capacity - worked), dayLeft);
	for (const job of jobs) {
		job.today = Math.min(left, job.minutes);
		left -= job.today;
	}
	// Late in the evening the day itself, not the hours a day, limits today: it shrinks by the minute.
	if (jobs.some(j => j.today > 0)) {
		if (dayLeft <= capacity - worked) changes.push(now.getTime() + 60000);
		else changes.push(endOfToday.getTime() - (capacity - worked) * 60000);
	}
	const future = changes.filter(t => t > now.getTime());
	return { capacity, need: lo, jobs, unestimated, late: lost.length, nextChange: future.length ? new Date(Math.min(...future)) : null };
}

function min(a: Date, b: Date): Date {
	return b.getTime() < a.getTime() ? b : a;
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
