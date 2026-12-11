// Copied unchanged from release 0.5.0 (git show 0.5.0:src/today.ts), to compare the current planner with it.
// "What do I do today, and what will I miss?" across every deadline at once. Each deadline's own
// pace can look fine while together they need more hours than the day has. Pure logic, no Obsidian imports.
import { basename, dayDiff, type CountdownItem } from './core';

/** One piece of estimated work: an open step, or a deadline's own work that is not split into steps. */
export interface Job {
	path: string;
	title: string;
	/** The deadline this step belongs to; absent for the deadline's own work. */
	parentTitle?: string;
	/** The deadline's own estimate beyond its steps' estimates. */
	unsplit?: boolean;
	/** Day it should be finished by (due date minus the buffer, never before today). */
	finishBy: Date;
	minutes: number;
	/** Minutes of today's hours this job gets, earliest finish day first. */
	today: number;
	/** Hours to spare (positive) or missing (negative) by finishBy, if you work earliest-first. */
	slack: number;
}

export interface TodayPlan {
	/** Minutes a day the user said they can give. */
	capacity: number;
	/** Fewest minutes a day that finishes every job by its day: the busiest stretch decides. */
	need: number;
	/** Every estimated job, earliest finish day first. */
	jobs: Job[];
	/** Open deadlines with no estimate anywhere: not in the sums. */
	unestimated: number;
}

export interface TodayOptions {
	now: Date;
	minutesPerDay: number;
	bufferDays: number;
}

/**
 * Earliest finish day first (Jackson's rule): with one person and fixed hours a day, working in this
 * order misses as little as possible, so its running totals tell which deadline cannot fit and by how much.
 * Waiting steps are left out: you cannot work on them, only chase them.
 */
export function planToday(deadlines: readonly CountdownItem[], o: TodayOptions): TodayPlan {
	const today = new Date(o.now.getFullYear(), o.now.getMonth(), o.now.getDate());
	const capacity = Math.max(1, Math.round(o.minutesPerDay));
	const jobs: Job[] = [];
	let unestimated = 0;
	const finishFor = (due: Date): Date => {
		const d = new Date(due.getFullYear(), due.getMonth(), due.getDate() - o.bufferDays);
		return d.getTime() < today.getTime() ? today : d;
	};
	for (const item of deadlines) {
		if (item.done) continue;
		const plan = item.plan;
		if (!plan || plan.remainingMinutes <= 0) {
			unestimated++;
			continue;
		}
		const own = finishFor(item.due.at);
		for (const step of plan.steps) {
			if (step.state === 'done' || step.state === 'waiting' || step.remainingMinutes <= 0) continue;
			const finishBy = step.finishBy ? (step.finishBy.getTime() < today.getTime() ? today : step.finishBy) : own;
			jobs.push({ path: step.path, title: step.title, parentTitle: item.title, finishBy, minutes: step.remainingMinutes, today: 0, slack: 0 });
		}
		if (plan.unsplitMinutes > 0) jobs.push({ path: item.path, title: item.title || basename(item.path), unsplit: plan.steps.length > 0, finishBy: own, minutes: plan.unsplitMinutes, today: 0, slack: 0 });
	}
	jobs.sort((a, b) => a.finishBy.getTime() - b.finishBy.getTime() || a.minutes - b.minutes || a.title.localeCompare(b.title));

	let total = 0;
	let need = 0;
	let left = capacity;
	for (const job of jobs) {
		const days = dayDiff(today, job.finishBy) + 1;
		total += job.minutes;
		job.slack = days * capacity - total;
		need = Math.max(need, Math.ceil(total / days));
		job.today = Math.min(left, job.minutes);
		left -= job.today;
	}
	return { capacity, need, jobs, unestimated };
}

/** Today shows only once at least one piece of work has an estimate; before that there is nothing to plan. */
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
