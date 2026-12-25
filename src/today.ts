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
	/** Plans a deadline's steps and returns what they cover of a larger estimate above them. */
	const visit = (item: CountdownItem, cap: Target | null, outerTitle?: string, covered?: Set<string>): number => {
		if (item.done || item.waitingDays !== undefined) return 0;
		// A date inherited from a parent says nothing here: the parent planning it gives the date.
		const own = item.dueFromParent && cap ? cap : combine(targetOf(item.due), cap);
		const prev = reached.get(item.path);
		if (prev && !sooner(own, prev)) return 0;
		reached.set(item.path, own);
		const inner = new Map((item.inner ?? []).map(i => [i.path, i]));
		const plan = item.plan;
		// planFor already deducted direct steps. Share their paths across this deadline's branches.
		if (plan && plan.unsplitMinutes > 0 && plan.steps.length > 0) covered = new Set(plan.steps.map(s => s.path));
		let added = 0, through = 0;
		for (const step of plan?.steps ?? []) {
			if (step.state === 'done' || step.state === 'waiting') {
				// Nothing to schedule, but its estimate still covers part of the larger one above it.
				if (covered && !covered.has(step.path)) {
					covered.add(step.path);
					added += step.coveredMinutes;
				}
				continue;
			}
			const sub = inner.get(step.path);
			if (sub && !sub.ownEstimate) {
				// A listed step with no estimate of its own: its work is its own steps'.
				const m = visit(sub, own, item.title, covered);
				through += m;
				added += m;
				continue;
			}
			if (covered && !covered.has(step.path)) {
				covered.add(step.path);
				added += step.coveredMinutes;
			}
			if (step.remainingMinutes <= 0) continue;
			const t = step.due ? combine(targetOf(step.due), own) : own;
			add({ path: step.path, title: step.title, parentTitle: item.title, target: t, minutes: step.remainingMinutes });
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
	// Asked again and again for the same moments while the buffers are chosen: the calendar part of each
	// moment is worked out once, and the hours a day are applied with plain arithmetic.
	interface Span { past: boolean; first: number; days: number; last: number; multi: boolean }
	const spans = new Map<number, Span>();
	const spanOf = (at: Date): Span => {
		const key = at.getTime();
		let s = spans.get(key);
		if (s === undefined) {
			const past = key <= now.getTime();
			const firstEnd = key < endOfToday.getTime() ? at : endOfToday;
			const multi = !past && key > endOfToday.getTime();
			const lastDay = startOfDay(at);
			s = {
				past,
				first: past ? 0 : minutesBetween(now, firstEnd),
				multi,
				days: multi ? Math.max(0, dayDiff(endOfToday, lastDay)) : 0,
				last: multi ? minutesBetween(lastDay, at) : 0
			};
			spans.set(key, s);
		}
		return s;
	};
	const availableIn = (s: Span, perDay: number): number => {
		if (s.past) return 0;
		const total = Math.min(Math.max(0, perDay - worked), s.first);
		return s.multi ? total + s.days * perDay + Math.min(perDay, s.last) : total;
	};
	const available = (at: Date, perDay: number): number => availableIn(spanOf(at), perDay);

	// 1. Who can still be on time is decided by real due moments only, across all the work: earliest due
	// first, and when the work so far no longer fits before a due moment even working round the clock, the
	// longest piece so far is set apart (Moore–Hodgson). That marks the fewest pieces late, and never one that
	// could be on time. Overdue work is set apart from the start.
	const order = [...byPath.values()].sort((x, y) => x.target.due.getTime() - y.target.due.getTime() || x.minutes - y.minutes || x.title.localeCompare(y.title));
	const setApart = new Set<Draft>();
	// The longest piece kept so far sits on top of a heap, so each removal is O(log n).
	const longer = (x: Draft, y: Draft) => x.minutes > y.minutes || (x.minutes === y.minutes && x.target.due.getTime() > y.target.due.getTime());
	const heap = new Heap<Draft>(longer);
	let sum = 0;
	for (const d of order) {
		if (d.target.due.getTime() <= now.getTime()) {
			setApart.add(d);
			continue;
		}
		heap.push(d);
		sum += d.minutes;
		if (sum > available(d.target.due, DAY_MINUTES)) {
			const longest = heap.pop()!;
			sum -= longest.minutes;
			setApart.add(longest);
		}
	}
	const kept = order.filter(d => !setApart.has(d));

	// 2. Buffers are a wish, applied across all the work at once. Keep the buffer for the k earliest-due pieces
	// (the rest go by their real due), with k as large as both fits round the clock and fits in the hours a day.
	// Fewer buffers never need more hours, so the largest such k is found by halving. With none kept, this is
	// the pace for the real due moments, which always has an answer.
	// Each plan is worked earliest target first. A plan that meets its targets meets the real due moments too.
	type Target2 = { d: Draft; at: Date; s: Span };
	const targetsFor = (k: number): Target2[] => kept
		.map((d, i) => {
			const at = i < k && d.target.at.getTime() > now.getTime() ? d.target.at : d.target.due;
			return { d, at, s: spanOf(at) };
		})
		.sort((x, y) => x.at.getTime() - y.at.getTime() || x.d.target.due.getTime() - y.d.target.due.getTime());
	const runningTotals = (targets: Target2[]) => {
		let t = 0;
		return targets.map(x => ({ d: x.d, at: x.at, total: (t += x.d.minutes) }));
	};
	const fits = (targets: Target2[], perDay: number) => {
		let total = 0;
		for (const x of targets) {
			total += x.d.minutes;
			if (availableIn(x.s, perDay) < total) return false;
		}
		return true;
	};
	const needFor = (targets: Target2[]): number => {
		let lo = 0, hi = DAY_MINUTES;
		while (lo < hi) {
			const mid = Math.floor((lo + hi) / 2);
			if (fits(targets, mid)) hi = mid;
			else lo = mid + 1;
		}
		return lo;
	};
	const tried = new Map<number, { targets: Target2[]; need: number | null }>();
	const tryK = (k: number) => {
		let r = tried.get(k);
		if (!r) {
			const targets = targetsFor(k);
			tried.set(k, (r = { targets, need: fits(targets, DAY_MINUTES) ? needFor(targets) : null }));
		}
		return r;
	};
	let lowK = 0, highK = kept.length;
	// Usually every buffer fits: one try settles it.
	const all = tryK(highK);
	if (all.need !== null && all.need <= capacity) lowK = highK;
	while (lowK < highK) {
		const mid = Math.ceil((lowK + highK) / 2);
		const r = tryK(mid);
		if (r.need !== null && r.need <= capacity) lowK = mid;
		else highK = mid - 1;
	}
	const { targets, need: chosen } = tryK(lowK);
	const need = chosen ?? needFor(targets);

	// 3. Rows, in the plan's order: the moment each piece is planned by (its buffer while kept) and what it has
	// to spare by then at the hours a day, so the rows and the line on top read the same. Today's hours follow
	// this order, then go to work set apart.
	const changes: number[] = [endOfToday.getTime()];
	const toJob = (d: Draft, finishBy: Date, late: boolean): Job => ({ path: d.path, title: d.title, parentTitle: d.parentTitle, unsplit: d.unsplit, finishBy, due: d.target.due, overdue: d.target.due.getTime() <= now.getTime(), late, minutes: d.minutes, today: 0, slack: 0 });
	const live: Job[] = [];
	for (const { d, at, total } of runningTotals(targets)) {
		const job = toJob(d, at, false);
		job.slack = available(at, capacity) - total;
		live.push(job);
		// Moments the reading can change by the clock alone: a due moment, a buffer, the last minute the work fits.
		changes.push(d.target.due.getTime(), d.target.at.getTime(), d.target.at.getTime() - total * 60000, d.target.due.getTime() - total * 60000);
	}
	// Work set apart goes after the plan. Its shortfall by its real due moment counts the work ahead of it:
	// planned work finishing by then, and work set apart that is due earlier. Both lists are in time order, so
	// one pass each way.
	const liveByFinish = live.map(j => ({ at: j.finishBy.getTime(), minutes: j.minutes }));
	let li = 0, liveAhead = 0, lostAhead = 0;
	const lost = order.filter(d => setApart.has(d)).map(d => {
		while (li < liveByFinish.length && liveByFinish[li].at <= d.target.due.getTime()) liveAhead += liveByFinish[li++].minutes;
		lostAhead += d.minutes;
		const job = toJob(d, d.target.due, true);
		job.slack = Math.min(-1, available(d.target.due, capacity) - liveAhead - lostAhead);
		return job;
	});
	const late = lost.length;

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
	return { capacity, need, jobs, unestimated, late, nextChange: future.length ? new Date(future.reduce((a, b) => Math.min(a, b))) : null };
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

/** A binary heap: `above(x, y)` true when x belongs nearer the top. */
class Heap<T> {
	private items: T[] = [];
	constructor(private above: (x: T, y: T) => boolean) {}
	push(x: T): void {
		const a = this.items;
		a.push(x);
		for (let i = a.length - 1; i > 0;) {
			const p = (i - 1) >> 1;
			if (!this.above(a[i], a[p])) break;
			[a[i], a[p]] = [a[p], a[i]];
			i = p;
		}
	}
	pop(): T | undefined {
		const a = this.items;
		const top = a[0];
		const last = a.pop();
		if (a.length && last !== undefined) {
			a[0] = last;
			for (let i = 0; ;) {
				const l = 2 * i + 1, r = l + 1;
				let m = i;
				if (l < a.length && this.above(a[l], a[m])) m = l;
				if (r < a.length && this.above(a[r], a[m])) m = r;
				if (m === i) break;
				[a[i], a[m]] = [a[m], a[i]];
				i = m;
			}
		}
		return top;
	}
}
