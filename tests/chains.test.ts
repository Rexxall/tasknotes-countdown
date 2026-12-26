// Late or not, with work that waits for other work. "Late": finished after its own due moment even working round the clock.
// The best order leaves as few late as possible; between those, the plan with the least work in it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TaskIndex, arrange, sidebarItems } from '../src/model';
import type { App } from 'obsidian';
import type { PlanOptions, TaskDetail } from '../src/plan';
import { planToday, type TodayPlan } from '../src/today';

const NOW = new Date(2026, 11, 11, 9, 0);
interface Piece { title: string; due: string; minutes: number; after?: string[] }
const P = (title: string, due: string, minutes: number, ...after: string[]): Piece => ({ title, due: due.length < 6 ? `2026-12-11T${due}` : due, minutes, after });

const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
function itemsOf(pieces: Piece[], now = NOW) {
	const index = new TaskIndex(app);
	index.set(pieces.map((p): TaskDetail => ({ path: `T/${p.title}.md`, title: p.title, status: 'open', due: p.due, timeEstimate: p.minutes, blockedBy: p.after?.map(a => ({ uid: `[[${a}]]`, reltype: 'FINISHTOSTART' })) })));
	const plan: PlanOptions = { now, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
	return arrange(sidebarItems(index, { now, urgentDays: 3, completed: ['done'], tags: [] }), index, plan).main;
}
const today = (pieces: Piece[], bufferDays = 1, now = NOW): TodayPlan => planToday(itemsOf(pieces, now), { now, minutesPerDay: 180, bufferDays });
const late = (p: TodayPlan) => p.jobs.filter(j => j.late).map(j => j.title).sort();
const titles = (p: TodayPlan) => p.jobs.map(j => j.title);

test('a deadline given up on does not make what it waits for late', () => {
	// A and B fit by 10:00, and so do C and then A: one of B and C has to give, never two. The longer one does.
	const p = today([P('A', '2026-12-12', 50), P('B', '10:00', 10, 'A'), P('C', '09:50', 40)]);
	assert.deepEqual([titles(p), late(p)], [['A', 'B', 'C'], ['C']]);
	// B cannot be met at all: A keeps its own date, after C.
	const q = today([P('A', '2026-12-12', 50), P('B', '09:55', 10, 'A'), P('C', '09:50', 40)]);
	assert.deepEqual([titles(q), late(q)], [['C', 'A', 'B'], ['B']]);
});

test('three in a row: only the one that is really late', () => {
	const p = today([P('A', '2026-12-12', 60), P('B', '2026-12-12', 60, 'A'), P('C', '10:30', 30, 'B'), P('D', '10:00', 60)]);
	assert.deepEqual([titles(p), late(p)], [['D', 'A', 'B', 'C'], ['C']]);
});

test('work that waits for a late task is on time when its own date allows it', () => {
	const p = today([P('A', '10:00', 60), P('B', '2026-12-20', 60, 'A'), P('C', '10:00', 30), P('D', '10:00', 30)]);
	assert.deepEqual([titles(p), late(p)], [['C', 'D', 'A', 'B'], ['A']]);
	assert.ok(p.jobs.find(j => j.title === 'B')!.slack > 0);
});

test('a buffer that is already over does not put work behind what waits for it', () => {
	const p = today([P('First', '2026-12-12', 50), P('Then', '2026-12-13T05:20', 10, 'First')], 2);
	assert.deepEqual(p.jobs.map(j => `${j.title}:${j.today}`), ['First:50', 'Then:10']);
});

function dice(seed: number) {
	return (n: number) => {
		seed = (seed * 1103515245 + 12345) % 2147483648;
		return Math.floor(seed / 2147483648 * n);
	};
}
const pad = (n: number) => String(n).padStart(2, '0');
function vault(roll: (n: number) => number, size: number, span: number, links: number): Piece[] {
	return Array.from({ length: size }, (_, k) => {
		const at = new Date(NOW.getTime() + (roll(span) - 6) * 10 * 60000);
		const day = `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;
		const after = new Set<string>();
		for (let i = 0; i < 2; i++) if (k > 0 && roll(100) < links) after.add(`J${roll(k)}`);
		return { title: `J${k}`, due: roll(4) ? `${day}T${pad(at.getHours())}:${pad(at.getMinutes())}` : day, minutes: 10 * (1 + roll(18)), after: [...after] };
	});
}
const dueOf = (p: Piece) => p.due.length > 10 ? new Date(p.due) : new Date(2026, 11, Number(p.due.slice(8)) + 1);

/** Every order that keeps what waits behind: the fewest late, and the least work done up to the last one on time. */
function best(pieces: Piece[]): { late: number; work: number } {
	let found = { late: Infinity, work: Infinity };
	const walk = (left: Piece[], t: number, lateSoFar: number, onTimeUntil: number) => {
		if (lateSoFar > found.late) return;
		if (left.length === 0) {
			if (lateSoFar < found.late || onTimeUntil < found.work) found = { late: lateSoFar, work: onTimeUntil };
			return;
		}
		for (const p of left) {
			if (p.after?.some(a => left.some(x => x.title === a))) continue;
			const done = t + p.minutes, ok = NOW.getTime() + done * 60000 <= dueOf(p).getTime();
			walk(left.filter(x => x !== p), done, lateSoFar + (ok ? 0 : 1), ok ? done : onTimeUntil);
		}
	};
	walk(pieces, 0, 0, 0);
	return found;
}

test('brute force: as few late as any order allows, and each mark is true in the order shown', () => {
	const roll = dice(77);
	let withLate = 0, linked = 0;
	for (let i = 0; i < 1500; i++) {
		const pieces = vault(roll, 2 + roll(5), [40, 80, 160][roll(3)], 50);
		const p = today(pieces, roll(4)), ref = best(pieces), say = `case ${i}: ${JSON.stringify(pieces)}`;
		assert.equal(p.late, ref.late, say);
		let t = 0, work = 0;
		const done = new Set<string>();
		for (const j of p.jobs) {
			const piece = pieces.find(x => x.title === j.title)!;
			t += j.minutes;
			assert.equal(j.late, NOW.getTime() + t * 60000 > dueOf(piece).getTime(), `${j.title}, ${say}`);
			assert.ok(piece.after!.every(a => done.has(a)), `${j.title} before what it waits for, ${say}`);
			assert.ok(!j.late || j.slack < 0, say);
			done.add(j.title);
			if (!j.late) work = t;
		}
		assert.equal(work, ref.work, `work, ${say}`);
		if (ref.late) withLate++;
		if (pieces.some(x => x.after!.length)) linked++;
	}
	assert.ok(withLate > 500 && linked > 800, `${withLate} ${linked}`);
});

test('the order of the notes in the vault changes nothing', () => {
	const roll = dice(5);
	for (let i = 0; i < 200; i++) {
		const pieces = vault(roll, 8, 80, 50);
		assert.deepEqual(today([...pieces].reverse()), today(pieces));
	}
});

test('a mark only changes when the plan said it would', () => {
	const roll = dice(9);
	for (let i = 0; i < 150; i++) {
		const pieces = vault(roll, 6, 60, 50), p = today(pieces, 0);
		const until = Math.min(p.nextChange!.getTime() - 60000, NOW.getTime() + 60 * 60000);
		for (let t = NOW.getTime(); t <= until; t += 5 * 60000) assert.deepEqual(late(today(pieces, 0, new Date(t))), late(p), `case ${i}`);
	}
});

test('hundreds of tasks, far too many to finish: still worked out at once', () => {
	const roll = dice(3);
	for (const [size, span] of [[100, 300], [100, 900], [300, 900]]) for (const links of [0, 10, 50]) {
		const items = itemsOf(vault(roll, size, span, links));
		let fastest = Infinity;
		for (let n = 0; n < 3; n++) {
			const from = performance.now();
			planToday(items, { now: NOW, minutesPerDay: 180, bufferDays: 1 });
			fastest = Math.min(fastest, performance.now() - from);
		}
		if (process.env.TIMES) console.log(`${size} tasks, links ${links}%, span ${span}: ${fastest.toFixed(1)} ms`);
		assert.ok(fastest < 250, `${size} tasks, links ${links}%: ${fastest} ms`);
	}
});
