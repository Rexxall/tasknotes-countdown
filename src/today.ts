// "What do I do today, and what will I miss?" across every deadline at once. Each deadline's own
// pace can look fine while together they need more hours than the day has. Pure logic, no Obsidian imports.
import { basename, type CountdownItem, type DueDate } from './core';
import { DAY_MINUTES, addDays, dueMoment, fewestPerDay, minutesBetween, minutesIn, momentLess, spanUntil, type Span } from './hours';
import type { Blocker, Plan, Step } from './plan';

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
	/** Titles of the open tasks this one can only start after. */
	waitsFor?: string[];
	/** Would fit if what it waits for were finished now, but that has no hours to count, so `slack` is not a promise. */
	unsure: boolean;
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
	/** Jobs that fit only if work without hours to count is finished in time. */
	unsure: number;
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

/** `at`: the moment to plan by, buffer included. `due`: the real one. */
interface Target {
	at: Date;
	due: Date;
}

/** One piece of work found under the deadlines, before it is put in order. */
interface Work {
	path: string;
	title: string;
	parentTitle?: string;
	unsplit?: boolean;
	target: Target;
	minutes: number;
	waitsFor: Blocker[];
}

/** A deadline or a listed step reached from the deadlines, with the listed parents it was reached through. */
interface Place {
	item: CountdownItem;
	root: boolean;
	parents: Place[];
	target?: Target;
	held?: Blocker[];
}

const min = (a: Date, b: Date): Date => (b.getTime() < a.getTime() ? b : a);
const combine = (a: Target, b: Target): Target => ({ at: min(a.at, b.at), due: min(a.due, b.due) });
const sooner = (a: Target, b: Target): boolean => a.at.getTime() < b.at.getTime() || (a.at.getTime() === b.at.getTime() && a.due.getTime() < b.due.getTime());
const isOpen = (st: Step): boolean => st.state !== 'done' && st.state !== 'waiting';

/**
 * Every piece of work under these deadlines, each once, whatever order they come in.
 * - A step of several deadlines goes by the earliest of them that can still be met; an expired one only
 *   counts when all of them are.
 * - A listed step without an estimate of its own is planned through its own steps. One with an estimate is
 *   one piece, as in 0.5.0, except that steps inside it due sooner stand on their own and come off it.
 * - Waiting steps are left out: you cannot work on them, only chase them.
 * `under(path)`: the work a task stands for, its own and everything below it.
 */
export function gatherWork(deadlines: readonly CountdownItem[], o: { now: Date; bufferDays: number }): { work: Map<string, Work>; under: (path: string) => Work[] } {
	const buffer = Math.max(0, Math.round(o.bufferDays));
	const targetOf = (d: DueDate): Target => {
		const due = dueMoment(d);
		// The buffer counts whole days: finished by the end of the day `buffer` days before the due day.
		return { at: buffer === 0 ? due : min(due, addDays(d.at, 1 - buffer)), due };
	};
	const live = (t: Target) => t.due.getTime() > o.now.getTime();
	const better = (a: Target, b: Target) => (live(a) !== live(b) ? live(a) : sooner(a, b));
	/** The best of several dates; the same date from two parents goes to the first by title. */
	const best = <X extends { target: Target; title: string }>(xs: X[]): X =>
		xs.reduce((a, b) => (better(b.target, a.target) || (!better(a.target, b.target) && b.title.localeCompare(a.title) < 0) ? b : a));

	// 1. The listed notes in reach.
	const places = new Map<string, Place>();
	const reach = (item: CountdownItem, from: Place | null) => {
		if (item.done || item.waitingDays !== undefined) return;
		let p = places.get(item.path);
		const seen = p !== undefined;
		if (!p) places.set(item.path, (p = { item, root: false, parents: [] }));
		if (!from) p.root = true;
		else if (!p.parents.includes(from)) p.parents.push(from);
		if (seen) return;
		const open = new Set((item.plan?.steps ?? []).filter(isOpen).map(st => st.path));
		for (const sub of item.inner ?? []) if (open.has(sub.path)) reach(sub, p);
	};
	for (const d of deadlines) reach(d, null);

	// 2. When each is planned for, parents first.
	const targetAt = (p: Place): Target => {
		if (p.target) return p.target;
		const own = targetOf(p.item.due);
		const from = p.parents.map(q => ({ title: q.item.title, target: p.item.dueFromParent ? targetAt(q) : combine(own, targetAt(q)) }));
		if (p.root) from.push({ title: '', target: own });
		return (p.target = best(from).target);
	};
	/** What a note waits for, and what it waits for through its deadline when every deadline it is in waits. */
	const heldAt = (p: Place): Blocker[] => {
		if (p.held) return p.held;
		const own = (p.item.waitsFor ?? []).filter(b => !within(b.path, p.item.path));
		return (p.held = merge(own, p.root ? [] : through(p.parents)));
	};
	const through = (parents: Place[]): Blocker[] => {
		const all = parents.map(heldAt);
		return all.every(h => h.length > 0) ? merge(...all) : [];
	};
	/** Is `path` somewhere below the listed note `top`? A deadline that waits for its own steps does not hold them back. */
	const within = (path: string, top: string, seen = new Set<string>()): boolean => {
		const p = places.get(top);
		if (!p || seen.has(top)) return false;
		seen.add(top);
		return (p.item.plan?.steps ?? []).some(st => st.path === path || within(path, st.path, seen));
	};

	// 3. Steps that are a piece of work: all but the listed ones without an estimate of their own.
	const passes = (st: Step): Place | undefined => {
		const p = places.get(st.path);
		return p && !p.item.ownEstimate ? p : undefined;
	};
	interface Spot { step: Step; from: Place[]; options: Array<{ target: Target; title: string }>; target: Target; title: string }
	const chosen = new Map<string, Spot>();
	for (const p of places.values()) {
		for (const step of p.item.plan?.steps ?? []) {
			if (!isOpen(step) || passes(step)) continue;
			const target = step.due ? combine(targetOf(step.due), targetAt(p)) : targetAt(p), title = p.item.title;
			let s = chosen.get(step.path);
			if (!s) chosen.set(step.path, (s = { step, from: [], options: [], target, title }));
			s.from.push(p);
			s.options.push({ target, title });
		}
	}
	for (const s of chosen.values()) if (s.options.length > 1) ({ target: s.target, title: s.title } = best(s.options));

	// 4. Which of them stand on their own: outside an estimated step always, inside one when due sooner.
	const stands = new Set<string>();
	const inside = new Map<string, Set<string>>();
	const walked = new Set<string>();
	const walk = (p: Place, within: string | null) => {
		const key = `${p.item.path}\n${within ?? ''}`;
		if (walked.has(key)) return;
		walked.add(key);
		for (const st of p.item.plan?.steps ?? []) {
			if (!isOpen(st)) continue;
			const pass = passes(st);
			if (pass) {
				walk(pass, within);
				continue;
			}
			if (within === null || sooner(chosen.get(st.path)!.target, chosen.get(within)!.target)) stands.add(st.path);
			if (within !== null) inside.get(within)!.add(st.path);
			const sub = places.get(st.path);
			if (sub) {
				if (!inside.has(st.path)) inside.set(st.path, new Set());
				walk(sub, st.path);
			}
		}
	};
	for (const p of places.values()) if (p.root) walk(p, null);

	/** Everything inside an estimated step, at any depth. */
	const allInside = (path: string, out = new Set<string>()): Set<string> => {
		for (const x of inside.get(path) ?? []) {
			if (out.has(x)) continue;
			out.add(x);
			allInside(x, out);
		}
		return out;
	};
	const minutes = new Map<string, number>();
	const minutesOf = (path: string): number => {
		if (!stands.has(path)) return 0;
		let m = minutes.get(path);
		if (m === undefined) minutes.set(path, (m = Math.max(0, chosen.get(path)!.step.remainingMinutes - insideOf(path))));
		return m;
	};
	const insideOf = (path: string): number => [...allInside(path)].reduce((n, x) => n + minutesOf(x), 0);

	const work = new Map<string, Work>();
	for (const path of stands) {
		const { step, title, target, from } = chosen.get(path)!;
		const m = minutesOf(path);
		if (m > 0) work.set(path, { path, title: step.title, parentTitle: title, target, minutes: m, waitsFor: merge(step.waitsFor ?? [], through(from)).filter(b => b.path !== path) });
	}

	// 5. A deadline's own work beyond its steps. planFor took its direct steps off; what is below those comes off here.
	for (const p of places.values()) {
		const plan = p.item.plan;
		const exact = plan ? plan.unsplitExact ?? plan.unsplitMinutes : 0;
		if (!p.root || !plan || exact === 0 || work.has(p.item.path)) continue;
		const counted = new Set(plan.steps.map(st => st.path));
		const seen = new Set<string>();
		const deep = new Set<string>();
		let below = 0;
		const cover = (steps: readonly Step[]) => {
			for (const st of steps) {
				const pass = isOpen(st) ? passes(st) : undefined;
				if (pass) {
					if (!seen.has(st.path)) {
						seen.add(st.path);
						cover(pass.item.plan?.steps ?? []);
					}
					continue;
				}
				// Finished and waiting steps have nothing to schedule, but still cover their part of the estimate.
				if (!counted.has(st.path)) {
					counted.add(st.path);
					below += st.coveredMinutes;
				}
				// An estimated step covers what is planned for it and for the steps inside it, each of those once:
				// more than its estimate when they add up to more, less when another one shares them.
				if (stands.has(st.path) && inside.has(st.path) && !deep.has(st.path)) {
					deep.add(st.path);
					let planned = minutesOf(st.path);
					for (const x of allInside(st.path)) {
						if (!deep.has(x)) planned += minutesOf(x);
						deep.add(x);
					}
					below += planned - st.remainingMinutes;
				}
			}
		};
		cover(plan.steps);
		const unsplit = exact - below;
		if (unsplit > 0) work.set(p.item.path, { path: p.item.path, title: p.item.title || basename(p.item.path), unsplit: plan.steps.length > 0, target: targetAt(p), minutes: unsplit, waitsFor: p.item.waitsFor ?? [] });
	}

	const under = (path: string, seen = new Set<string>()): Work[] => {
		if (seen.has(path)) return [];
		seen.add(path);
		const own = work.get(path);
		return [...(own ? [own] : []), ...(places.get(path)?.item.plan?.steps ?? []).flatMap(st => under(st.path, seen))];
	};
	return { work, under: path => under(path) };
}

/** Blockers from several places, each once, in a fixed order. */
function merge(...lists: Blocker[][]): Blocker[] {
	if (lists.every(l => l.length === 0)) return [];
	const out = new Map(lists.flat().map(b => [b.path, b]));
	return [...out.values()].sort((a, b) => a.title.localeCompare(b.title) || a.path.localeCompare(b.path));
}

/** A piece of work with its place in the order: what must be finished first, and the target it is planned by. */
interface Draft extends Work {
	/** Its own target, or an earlier one of work that waits for it. */
	plan: Target;
	before: Draft[];
	/** Waits for something Today cannot plan: a waiting task, one without an estimate, or one not listed. */
	held: boolean;
	/** Held, or waits for work that is. */
	unsure: boolean;
	/** Longest chain of work before it. */
	level: number;
	/** Too late for its own due moment. Still planned with the rest when others that can be on time wait for it. */
	missed: boolean;
}

/** Minutes the figure `slack` can lose before its text reads differently (minutes under an hour, half hours above). */
function minutesToNextText(slack: number): number {
	const m = Math.abs(slack);
	if (m < 60) return 1;
	const half = Math.round(m / 30) * 30;
	return slack > 0 ? Math.min(m - 59, m - (half - 15) + 1) : half + 15 - m;
}

/**
 * Earliest finish first (Jackson's rule): with one person and fixed hours a day, working in this
 * order misses as little as possible, so its running totals tell which deadline cannot fit and by how much.
 * Every figure for a job uses one moment, its `finishBy`. Work that cannot be on time whatever the hours
 * (overdue, or due sooner than it takes) is set apart: it is not in the running totals and gets today's
 * hours only after the work that still can be on time.
 * Work that waits for other work comes after it, and what it waits for is planned by its date when that is
 * the earlier. It gets hours today only once everything before it is finished today.
 * What counts as a piece of work is `gatherWork`'s to say.
 */
export function planToday(deadlines: readonly CountdownItem[], o: TodayOptions): TodayPlan {
	const now = o.now;
	const endOfToday = addDays(now, 1);
	const capacity = Math.max(1, Math.round(o.minutesPerDay));
	const worked = Math.max(0, Math.round(o.workedToday ?? 0));

	const unestimated = deadlines.filter(item => !item.done && !hasEstimate(item, new Set())).length;
	// Asked again and again for the same moments while the buffers are chosen, so each is worked out once.
	const spans = new Map<number, Span>();
	const spanOf = (at: Date): Span => {
		let s = spans.get(at.getTime());
		if (!s) spans.set(at.getTime(), (s = spanUntil(at, now)));
		return s;
	};
	/** Minutes of work from now until `at`, at `perDay` minutes a day, today's minus what is already worked. */
	const available = (at: Date, perDay: number): number => minutesIn(spanOf(at), perDay, worked);
	const drafts = inOrder(gatherWork(deadlines, o), now, at => available(at, DAY_MINUTES));

	// 1. Who can still be on time is decided by real due moments only, across all the work: earliest due
	// first, and when the work so far no longer fits before a due moment even working round the clock, the
	// longest piece so far is set apart (Moore–Hodgson). That marks the fewest pieces late, and never one that
	// could be on time. Overdue work is set apart from the start.
	const order = [...drafts].sort((x, y) => x.plan.due.getTime() - y.plan.due.getTime() || x.level - y.level || x.minutes - y.minutes || x.title.localeCompare(y.title) || x.path.localeCompare(y.path));
	const setApart = new Set<Draft>();
	// The longest piece kept so far sits on top of a heap, so each removal is O(log n).
	const longer = (x: Draft, y: Draft) => x.minutes > y.minutes || (x.minutes === y.minutes && x.plan.due.getTime() > y.plan.due.getTime());
	const heap = new Heap<Draft>(longer);
	let sum = 0;
	for (const d of order) {
		if (d.missed && d.plan === d.target) {
			setApart.add(d);
			continue;
		}
		heap.push(d);
		sum += d.minutes;
		if (sum > available(d.plan.due, DAY_MINUTES)) {
			const longest = heap.pop()!;
			sum -= longest.minutes;
			setApart.add(longest);
		}
	}
	// Whatever waits for work set apart cannot be on time either.
	for (const d of drafts) if (d.before.some(b => setApart.has(b))) setApart.add(d);
	const kept = order.filter(d => !setApart.has(d));

	// 2. Buffers are a wish, applied across all the work at once. Keep the buffer for the k earliest-due pieces
	// (the rest go by their real due), with k as large as both fits round the clock and fits in the hours a day.
	// Fewer buffers never need more hours, so the largest such k is found by halving. With none kept, this is
	// the pace for the real due moments, which always has an answer.
	// Each plan is worked earliest target first. A plan that meets its targets meets the real due moments too.
	type Target2 = { d: Draft; at: Date; s: Span };
	const targetsFor = (k: number): Target2[] => kept
		.map((d, i) => {
			const at = i < k && d.plan.at.getTime() > now.getTime() ? d.plan.at : d.plan.due;
			return { d, at, s: spanOf(at) };
		})
		.sort((x, y) => x.at.getTime() - y.at.getTime() || x.d.plan.due.getTime() - y.d.plan.due.getTime());
	const runningTotals = (targets: Target2[]) => {
		let t = 0;
		return targets.map(x => ({ d: x.d, at: x.at, s: x.s, total: (t += x.d.minutes) }));
	};
	const fits = (targets: Target2[], perDay: number) => {
		let total = 0;
		for (const x of targets) {
			total += x.d.minutes;
			if (minutesIn(x.s, perDay, worked) < total) return false;
		}
		return true;
	};
	const needFor = (targets: Target2[]): number => fewestPerDay(m => fits(targets, m));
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
	const toJob = (d: Draft, finishBy: Date, late: boolean): Job => ({ path: d.path, title: d.title, parentTitle: d.parentTitle, unsplit: d.unsplit, finishBy, due: d.target.due, overdue: d.target.due.getTime() <= now.getTime(), late, unsure: false, minutes: d.minutes, today: 0, slack: 0, waitsFor: d.waitsFor.length ? d.waitsFor.map(b => b.title) : undefined });
	// Moments the text can change by the clock alone. `turns`: a due moment or a buffer passes. `ticks`: a figure
	// loses a minute that shows; one of those can be this very minute.
	const turns: number[] = [endOfToday.getTime()];
	const ticks: number[] = [];
	const shownNeed = Math.ceil(need / 5) * 5;
	const live: Job[] = [];
	let liveTotal = 0;
	for (const { d, at, s, total } of runningTotals(targets)) {
		const spare = available(at, capacity) - total;
		// Too late itself, but others wait for it: worked in their time, measured by its own.
		const job = toJob(d, d.missed ? d.target.due : at, d.missed);
		job.slack = d.missed ? Math.min(-1, available(d.target.due, capacity) - total) : spare;
		job.unsure = d.unsure && job.slack >= 0;
		live.push(job);
		liveTotal = total;
		turns.push(d.target.due.getTime(), d.plan.due.getTime(), d.plan.at.getTime());
		if (!job.overdue && !job.unsure) ticks.push(momentLess(d.missed ? spanOf(d.target.due) : s, capacity, worked, minutesToNextText(job.slack)));
		// The plan no longer fits the hours a day, or the pace on the line on top goes up.
		if (spare >= 0) ticks.push(momentLess(s, capacity, worked, spare + 1));
		ticks.push(momentLess(s, shownNeed, worked, minutesIn(s, shownNeed, worked) - total + 1));
	}
	// The last minute everything kept still fits round the clock, and each chain of work on its own.
	let keptTotal = 0;
	for (const d of kept) ticks.push(d.plan.due.getTime() - (keptTotal += d.minutes) * 60000);
	for (const d of drafts) if (!d.missed && d.before.length) ticks.push(d.target.due.getTime() - chainMinutes(d) * 60000);

	// Work set apart goes after the plan. Its shortfall is what is still undone at its due moment, counting the
	// late work listed before it: the planned work takes its hours first, up to all there are.
	let lostAhead = 0;
	const lost = firstThingsFirst(order.filter(d => setApart.has(d))).map(d => {
		lostAhead += d.minutes;
		const job = toJob(d, d.target.due, true);
		const left = Math.max(0, available(d.target.due, capacity) - liveTotal);
		job.slack = Math.min(-1, left - lostAhead);
		turns.push(d.target.due.getTime());
		if (left > 0) ticks.push(momentLess(spanOf(d.target.due), capacity, worked, left - lostAhead >= 0 ? left - lostAhead + 2 : minutesToNextText(job.slack)));
		return job;
	});

	// Today's hours go first to what can still be on time, then to the rest; never past what is left of the day.
	const jobs = [...live, ...lost];
	const dayLeft = minutesBetween(now, endOfToday);
	let left = Math.min(Math.max(0, capacity - worked), dayLeft);
	const byPath = new Map(drafts.map(d => [d.path, d]));
	const finishedToday = new Set<Draft>();
	for (const job of jobs) {
		const d = byPath.get(job.path)!;
		if (d.held || !d.before.every(b => finishedToday.has(b))) continue;
		job.today = Math.min(left, job.minutes);
		left -= job.today;
		if (job.today === job.minutes) finishedToday.add(d);
	}
	// Late in the evening the day itself, not the hours a day, limits today: it shrinks by the minute.
	if (jobs.some(j => j.today > 0)) ticks.push(endOfToday.getTime() - Math.min(dayLeft, capacity - worked) * 60000);
	const next = Math.min(...turns.filter(t => t > now.getTime()), ...ticks.filter(t => t >= now.getTime()));
	return { capacity, need, jobs, unestimated, late: jobs.filter(j => j.late).length, unsure: jobs.filter(j => j.unsure).length, nextChange: new Date(next) };
}

/** Minutes of a piece of work and everything that must be finished before it. */
function chainMinutes(d: Draft): number {
	const chain = new Set<Draft>();
	const add = (x: Draft) => {
		if (chain.has(x)) return;
		chain.add(x);
		x.before.forEach(add);
	};
	add(d);
	return [...chain].reduce((n, x) => n + x.minutes, 0);
}

/** The same list with everything that must be finished first moved ahead of what waits for it. */
function firstThingsFirst(list: Draft[]): Draft[] {
	const wanted = new Set(list), out = new Set<Draft>();
	const seen = new Set<Draft>();
	const put = (d: Draft) => {
		if (seen.has(d)) return;
		seen.add(d);
		d.before.forEach(put);
		if (wanted.has(d)) out.add(d);
	};
	list.forEach(put);
	return [...out];
}

/**
 * Links work to the work it waits for, and gives each piece the target it is planned by, blockers before what
 * waits for them. `fitsBy(at)`: minutes until a moment, round the clock.
 */
function inOrder({ work, under }: ReturnType<typeof gatherWork>, now: Date, fitsBy: (at: Date) => number): Draft[] {
	const drafts = new Map<string, Draft>();
	for (const w of [...work.values()].sort((a, b) => a.target.due.getTime() - b.target.due.getTime() || a.path.localeCompare(b.path))) {
		drafts.set(w.path, Object.assign(w, { plan: w.target, before: [], held: false, unsure: false, level: 0, missed: false }));
	}
	const out: Draft[] = [];
	const state = new Map<Draft, 'open' | 'closed'>();
	const visit = (d: Draft) => {
		state.set(d, 'open');
		for (const b of d.waitsFor) {
			const first = under(b.path).map(w => drafts.get(w.path)!);
			if (first.length === 0) d.held = true;
			for (const f of first) {
				if (f === d || d.before.includes(f)) continue;
				if (!state.has(f)) visit(f);
				// Two that wait for each other: neither can hold the other up for good.
				if (state.get(f) === 'closed') d.before.push(f);
			}
		}
		d.unsure = d.held || d.before.some(b => b.unsure);
		d.level = d.before.reduce((n, b) => Math.max(n, b.level + 1), 0);
		state.set(d, 'closed');
		out.push(d);
	};
	for (const d of drafts.values()) if (!state.has(d)) visit(d);

	const after = new Map<Draft, Draft[]>();
	for (const d of out) for (const b of d.before) after.set(b, [...(after.get(b) ?? []), d]);
	// `out` has blockers first; going backwards, what waits already has its target.
	for (const d of [...out].reverse()) {
		d.missed = d.target.due.getTime() <= now.getTime() || (d.before.length > 0 ? chainMinutes(d) : d.minutes) > fitsBy(d.target.due);
		// Only dates that can still be met pull earlier work forward.
		const wanted = (after.get(d) ?? []).filter(x => !(x.missed && x.plan === x.target)).map(x => x.plan);
		if (!d.missed) wanted.push(d.target);
		if (wanted.length > 1 || d.missed) d.plan = wanted.length ? wanted.reduce(combine) : d.target;
	}
	return out;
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
