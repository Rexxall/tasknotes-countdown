// Which due moments to keep when not all of them can be. Pure logic, no Obsidian imports.

/** One piece of work, as far as this choice goes. */
export interface Piece<T> {
	minutes: number;
	/** Its own due moment, and how many minutes there are until then, round the clock. */
	due: number;
	fits: number;
	/** What must be finished first, and what waits for this. */
	before: readonly T[];
	after: readonly T[];
	/** Cannot be on time in any order. */
	missed: boolean;
}

/**
 * The pieces to finish by their own due moments: as many as any order of work allows. Between equals, the plan with the
 * least work in it, so the longest piece is the one given up. What a kept piece waits for is worked in time for it, on
 * time itself or not; a due moment that was given up hurries nothing.
 *
 * `order` has the pieces by due moment, and what must come first ahead of what waits when those are the same.
 * `topo` has them with what must come first ahead, always.
 *
 * Without links this is Moore–Hodgson: take the pieces by due moment, and whenever one no longer fits, give up the
 * longest so far. Pieces that have to stay are passed over (Sidney). With links the problem is hard in general, so
 * linked pieces are decided one by one, kept or given up, and that rule does the rest and tells when a branch cannot
 * be better than what was found. It ends at once when everything fits, and is exact for the few linked tasks a person
 * has; past `EFFORT` it settles for the best found so far, in which every piece given up is still really late.
 */
export function keepOnTime<T extends Piece<T>>(order: readonly T[], topo: readonly T[]): Set<T> {
	const n = order.length;
	const at = new Map(order.map((d, i) => [d, i]));
	const minutes = order.map(d => d.minutes), fits = order.map(d => d.fits);
	const linked = order.map(d => d.before.length + d.after.length > 0);
	const last = topo.map(d => at.get(d)!).reverse();
	const after = order.map(d => d.after.map(x => at.get(x)!)), before = order.map(d => d.before.map(x => at.get(x)!));

	const OPEN = 0, KEPT = 1, GIVEN_UP = 2;
	/** For each piece, the place in `order` whose due moment it is worked by; `n` when nothing kept needs it. */
	const needed = (state: ArrayLike<number>): number[] => {
		const by = new Array<number>(n).fill(n);
		for (const i of last) {
			let first = state[i] === KEPT ? i : n;
			for (const j of after[i]) if (by[j] < first) first = by[j];
			by[i] = first;
		}
		return by;
	};

	/** The best that may come of the choices made so far, taking the open pieces as if they waited for nothing. Null: they do not fit. */
	const relaxed = (state: ArrayLike<number>): { kept: number[]; work: number } | null => {
		const by = needed(state);
		const due: number[][] = Array.from({ length: n }, () => []);
		for (let i = 0; i < n; i++) {
			if (by[i] < n) due[by[i]].push(i);
			else if (state[i] === OPEN) due[i].push(i);
		}
		// On top: the longest, then the latest due.
		const heap = new Heap<number>((x, y) => minutes[x] > minutes[y] || (minutes[x] === minutes[y] && order[x].due > order[y].due));
		const dropped = new Set<number>();
		let work = 0;
		for (let k = 0; k < n; k++) {
			for (const i of due[k]) {
				work += minutes[i];
				if (by[i] === n) heap.push(i);
			}
			while (due[k].length && work > fits[k]) {
				const longest = heap.pop();
				if (longest === undefined) return null;
				work -= minutes[longest];
				dropped.add(longest);
			}
		}
		const kept: number[] = [];
		for (let i = 0; i < n; i++) if (state[i] === KEPT || (state[i] === OPEN && !dropped.has(i))) kept.push(i);
		return { kept, work };
	};
	/** Minutes in the plan that keeps exactly these, with all they wait for; null when that does not fit. */
	const planned = (kept: readonly number[]): number | null => {
		const state = new Uint8Array(n).fill(GIVEN_UP);
		for (const i of kept) state[i] = KEPT;
		return relaxed(state)?.work ?? null;
	};

	let best: number[] = [], bestWork = 0;
	const better = (count: number, work: number) => count > best.length || (count === best.length && work < bestWork);
	const start = new Uint8Array(n);
	order.forEach((d, i) => { if (d.missed) start[i] = GIVEN_UP; });
	let effort = EFFORT;
	const branch = (state: Uint8Array): void => {
		effort -= n;
		const r = relaxed(state);
		if (!r || !better(r.kept.length, r.work)) return;
		const work = planned(r.kept);
		if (work !== null && better(r.kept.length, work)) [best, bestWork] = [r.kept, work];
		if (work === r.work || effort < 0) return;
		// Not that good in truth: something open waits for work this left out. Decide on that one first.
		const kept = new Set(r.kept);
		const open = r.kept.filter(i => state[i] === OPEN && linked[i]);
		const next = open.find(i => before[i].some(b => !kept.has(b))) ?? open[0];
		if (next === undefined) return;
		for (const choice of [KEPT, GIVEN_UP]) {
			const then = state.slice();
			then[next] = choice;
			branch(then);
		}
	};
	branch(start);

	if (effort < 0) {
		// Not all looked at: also try them one by one, shortest first, and keep whatever still fits.
		const fill = (from: number[]) => {
			const kept = [...from], has = new Set(from);
			let work = planned(kept) ?? 0;
			for (const i of [...minutes.keys()].filter(j => start[j] === OPEN && !has.has(j)).sort((x, y) => minutes[x] - minutes[y] || x - y)) {
				const w = planned([...kept, i]);
				if (w === null) continue;
				kept.push(i);
				work = w;
			}
			if (better(kept.length, work)) [best, bestWork] = [kept, work];
		};
		fill(best);
		fill([]);
	}
	return new Set(best.map(i => order[i]));
}

/** Pieces looked at before settling: a few milliseconds. */
const EFFORT = 100_000;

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
