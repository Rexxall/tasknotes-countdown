// Nine wrong answers found in 0.5.2, each from a small made-up vault. Pure logic, fixed clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { App } from 'obsidian';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { TaskIndex, arrange, minutesWorkedToday, sidebarItems } from '../src/model';
import { trackedMinutes, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday, type Job, type TodayPlan } from '../src/today';
import { Strings } from '../src/i18n';

const NOW = new Date(2026, 11, 11, 9, 0); // Fri 11 Dec 2026, 9:00
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const at = (h: number, m = 0) => new Date(2026, 11, 11, h, m);
const T = (title: string, extra: Partial<TaskDetail> = {}): TaskDetail => ({ path: `T/${title}.md`, title, status: 'open', ...extra });
const inside = (...parents: string[]) => parents.map(p => `[[${p}]]`);
const after = (...titles: string[]) => titles.map(t => ({ uid: `[[${t}]]`, reltype: 'FINISHTOSTART' }));

function indexOf(tasks: TaskDetail[]): TaskIndex {
	const app = { metadataCache: { getFirstLinkpathDest: (link: string) => ({ path: `T/${link}.md` }) } } as unknown as App;
	const index = new TaskIndex(app);
	index.set(tasks);
	return index;
}
function sidebar(tasks: TaskDetail[], o: PlanOptions = PLAN) {
	const index = indexOf(tasks);
	const { main, waiting } = arrange(sidebarItems(index, { now: o.now, urgentDays: 3, completed: ['done'], tags: [] }), index, o);
	return { index, main, waiting, today: planToday(main, o) };
}
/** A base's rows in the order given, dated notes only. */
function base(tasks: TaskDetail[], o: PlanOptions = PLAN) {
	const index = indexOf(tasks);
	const items: CountdownItem[] = tasks.filter(t => parseDue(t.due)).map(t => {
		const d = parseDue(t.due)!;
		return { path: t.path, title: t.title!, due: d, done: false, countdown: countdown(d, o.now, 3) };
	});
	const { main } = arrange(items, index, o);
	return { main, today: planToday(main, o) };
}
const job = (p: TodayPlan, title: string): Job => {
	const j = p.jobs.find(x => x.title === title);
	assert.ok(j, `${title} is not in Today: ${p.jobs.map(x => x.title).join(', ')}`);
	return j;
};
const rows = (p: TodayPlan) => p.jobs.map(j => `${j.title}:${j.minutes}/${j.today}/${j.slack}`);
const sum = (p: TodayPlan) => p.jobs.reduce((n, j) => n + j.minutes, 0);

// 1. The next moment the text changes
test('1 with nothing to spare, the next change is now, not the due time', () => {
	const p = sidebar([T('Form', { due: '2026-12-11T10:00', timeEstimate: 60 })]).today;
	assert.equal(job(p, 'Form').slack, 0);
	assert.equal(p.nextChange?.getTime(), at(9).getTime());
});
test('1 minutes to spare shrink by the clock only once the time left is less than the hours a day', () => {
	const tasks = [T('Form', { due: '2026-12-11T17:00', timeEstimate: 60 })];
	const early = sidebar(tasks).today;
	assert.equal(job(early, 'Form').slack, 120);
	assert.ok(early.nextChange!.getTime() >= at(14).getTime(), `nothing changes before 14:00, got ${early.nextChange!.toString()}`);
	const o = { ...PLAN, now: at(15, 30) };
	const p = sidebar(tasks, o).today;
	assert.equal(job(p, 'Form').slack, 30);
	assert.equal(p.nextChange?.getTime(), at(15, 30).getTime());
});
test('1 property: between now and nextChange every figure on the panel stays the same', () => {
	let seed = 77;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	const s = new Strings('en');
	const text = (p: TodayPlan) => JSON.stringify([s.todayLine(p), p.jobs.map(j => [j.title, j.today, s.jobStatus(j), j.finishBy.getTime()])]);
	let checked = 0;
	for (let i = 0; i < 250; i++) {
		const now = at(Math.floor(r() * 24), Math.floor(r() * 60));
		const tasks = Array.from({ length: 1 + Math.floor(r() * 4) }, (_, k) => {
			const d = new Date(now.getTime() + Math.floor(r() * 40 * 60) * 60000);
			const iso = `2026-12-${String(d.getDate()).padStart(2, '0')}`;
			const due = r() < 0.7 ? `${iso}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : iso;
			return T(`J${k}`, { due, timeEstimate: k > 0 && r() < 0.2 ? undefined : 5 + Math.floor(r() * 300), blockedBy: r() < 0.3 ? after(`J${Math.floor(r() * 4)}`) : undefined });
		});
		const view = (when: Date) => sidebar(tasks, { ...PLAN, now: when }).today;
		const first = view(now), change = first.nextChange!.getTime();
		assert.ok(change >= now.getTime());
		for (let t = now.getTime() + 500; t <= change; t += Math.max(60000, Math.ceil((change - now.getTime()) / 40 / 60000) * 60000)) {
			assert.equal(text(view(new Date(t))), text(first), `case ${i}, ${now.toString()} → ${new Date(t).toString()}, promised ${new Date(change).toString()}\n${JSON.stringify(tasks)}`);
			checked++;
		}
	}
	assert.ok(checked > 1000, `${checked} moments`);
});

// 2. Dependencies
test('2 a step that waits for another comes after it, and gets time only once that one is finished', () => {
	const p = sidebar([
		T('App', { due: '2026-12-16' }),
		T('Draft', { projects: inside('App'), timeEstimate: 240 }),
		T('Submit', { projects: inside('App'), timeEstimate: 30, blockedBy: after('Draft') }),
	]).today;
	assert.deepEqual(p.jobs.map(j => `${j.title}:${j.today}`), ['Draft:180', 'Submit:0']);
	const short = sidebar([T('App', { due: '2026-12-16' }), T('Draft', { projects: inside('App'), timeEstimate: 60 }), T('Submit', { projects: inside('App'), timeEstimate: 30, blockedBy: after('Draft') })]).today;
	assert.deepEqual(short.jobs.map(j => `${j.title}:${j.today}`), ['Draft:60', 'Submit:30'], 'both fit today, in order');
});
test('2 what a dated step waits for is planned by that step\'s date', () => {
	const p = sidebar([
		T('Venue', { due: '2026-12-14', timeEstimate: 60, blockedBy: after('Budget') }),
		T('Budget', { due: '2026-12-20', timeEstimate: 300 }),
		T('Other', { due: '2026-12-16', timeEstimate: 60 }),
	]).today;
	assert.deepEqual(p.jobs.map(j => j.title), ['Budget', 'Venue', 'Other']);
	assert.ok(job(p, 'Budget').finishBy.getTime() <= job(p, 'Venue').finishBy.getTime());
	assert.equal(job(p, 'Budget').due.getDate(), 21, 'its own deadline is still the 20th');
});
test('2 nothing is given today to work held up by a waiting task or one without an estimate', () => {
	for (const letter of [T('Letter', { due: '2026-12-14', contexts: ['waiting'], timeEstimate: 30 }), T('Letter', { due: '2026-12-14' }), T('Letter')]) {
		const p = sidebar([T('Send', { due: '2026-12-14', timeEstimate: 60, blockedBy: after('Letter') }), T('Later', { due: '2026-12-18', timeEstimate: 90 }), letter]).today;
		assert.equal(job(p, 'Send').today, 0, JSON.stringify(letter));
		assert.deepEqual(job(p, 'Send').waitsFor, ['Letter']);
		assert.equal(job(p, 'Later').today, 90, 'the hours go to work that can be done');
	}
});
test('2 a finished blocker, one that is gone, or a softer link does not hold anything up', () => {
	const soft = [{ uid: '[[Draft]]', reltype: 'STARTTOSTART' }];
	for (const [blockedBy, status] of [[after('Draft'), 'done'], [after('Nowhere'), 'open'], [soft, 'open']] as const) {
		const p = sidebar([T('Submit', { due: '2026-12-12', timeEstimate: 30, blockedBy: [...blockedBy] }), T('Draft', { status, due: '2026-12-20', timeEstimate: 60 })]).today;
		assert.equal(job(p, 'Submit').today, 30);
		assert.equal(p.jobs[0].title, 'Submit');
	}
});
test('2 a deadline that waits for another deadline holds its steps back; steps of the other one come first', () => {
	const p = sidebar([
		T('Trip', { due: '2026-12-14', blockedBy: after('Visa') }), T('Pack', { projects: inside('Trip'), timeEstimate: 30 }),
		T('Visa', { due: '2026-12-18' }), T('Photos', { projects: inside('Visa'), timeEstimate: 200 }),
	]).today;
	assert.deepEqual(p.jobs.map(j => `${j.title}:${j.today}`), ['Photos:180', 'Pack:0']);
});
test('2 work that cannot start in time is late, and does not make the work before it late', () => {
	const p = sidebar([T('Submit', { due: '2026-12-11T10:00', timeEstimate: 30, blockedBy: after('Draft') }), T('Draft', { due: '2026-12-20', timeEstimate: 240 })]).today;
	assert.equal(p.late, 1);
	assert.equal(job(p, 'Submit').late, true);
	assert.equal(job(p, 'Draft').late, false);
	assert.equal(job(p, 'Draft').today, 180);
	assert.equal(job(p, 'Submit').today, 0);
});
test('2 an overdue task that others wait for is worked first and still reads overdue', () => {
	const p = sidebar([T('Submit', { due: '2026-12-13', timeEstimate: 30, blockedBy: after('Draft') }), T('Draft', { due: '2026-12-09', timeEstimate: 60 }), T('Next', { due: '2026-12-18', timeEstimate: 180 })]).today;
	assert.deepEqual(p.jobs.map(j => j.title), ['Draft', 'Submit', 'Next']);
	assert.equal(job(p, 'Draft').overdue, true);
	assert.equal(job(p, 'Submit').late, false);
	assert.equal(p.late, 1);
});
test('2 tasks that wait for each other are both still planned', () => {
	const p = sidebar([T('A', { due: '2026-12-13', timeEstimate: 30, blockedBy: after('B') }), T('B', { due: '2026-12-14', timeEstimate: 40, blockedBy: after('A') })]).today;
	assert.deepEqual(p.jobs.map(j => j.title).sort(), ['A', 'B']);
	assert.ok(p.jobs.every(j => j.today > 0));
});
test('2 a repeating task holds work up while its current round is open, not for good', () => {
	const send = T('Send', { due: '2026-12-13', timeEstimate: 30, blockedBy: after('Check') });
	const check = (scheduled: string) => T('Check', { recurrence: 'FREQ=DAILY', scheduled, complete_instances: ['2026-12-10'] });
	assert.equal(job(sidebar([send, check('2026-12-11')]).today, 'Send').today, 0, 'today\'s round is not done');
	assert.equal(job(sidebar([send, check('2026-12-12')]).today, 'Send').today, 30, 'done, the next one is tomorrow');
});
test('2 a repeating task with no round left holds nothing up', () => {
	const send = T('Send', { due: '2026-12-13', timeEstimate: 30, blockedBy: after('Check') });
	const last = (day: string) => T('Check', { recurrence: 'FREQ=DAILY;COUNT=3', due: day, scheduled: day, complete_instances: ['2026-12-10', day] });
	for (const day of ['2026-12-11', '2026-12-08']) {
		const { main, today } = sidebar([send, last(day)]);
		assert.deepEqual(main.map(i => [i.title, i.waitsFor]), [['Send', undefined]]);
		assert.equal(job(today, 'Send').today, 30);
	}
});
test('2 a tall stack of shared steps is walked once, not once per path', () => {
	const tasks = [T('P', { due: '2026-12-13', blockedBy: after('X') }), T('X')];
	for (let n = 0; n < 24; n++) for (const side of ['a', 'b']) tasks.push(T(`${side}${n}`, { due: '2026-12-13', projects: n ? inside(`a${n - 1}`, `b${n - 1}`) : inside('P'), timeEstimate: n === 23 ? 10 : undefined }));
	const from = performance.now();
	assert.equal(sidebar(tasks).today.jobs.length, 2);
	assert.ok(performance.now() - from < 1000);
});
test('2 the card does not say "start today" for a step that waits for another', () => {
	const { main } = sidebar([T('App', { due: '2026-12-12' }), T('Draft', { projects: inside('App'), timeEstimate: 60 }), T('Submit', { projects: inside('App'), timeEstimate: 30, blockedBy: after('Draft') })]);
	const step = main[0].plan!.steps.find(s => s.title === 'Submit')!;
	assert.equal(new Strings('en').step(step, NOW), 'After Draft');
	assert.equal(new Strings('zh').step(step, NOW), '先等：Draft');
	assert.equal(new Strings('ja').step(step, NOW), 'Draft の後');
});

test('2 property: nothing is worked before what it waits for, in 500 generated vaults without circles', () => {
	let seed = 31;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	let linked = 0;
	for (let i = 0; i < 500; i++) {
		const tasks = Array.from({ length: 6 }, (_, k) => T(`J${k}`, {
			due: `2026-12-${String(9 + Math.floor(r() * 9)).padStart(2, '0')}${r() < 0.4 ? 'T14:00' : ''}`, timeEstimate: 10 * (1 + Math.floor(r() * 40)),
			blockedBy: k > 0 && r() < 0.5 ? after(`J${Math.floor(r() * k)}`) : undefined,
		}));
		const p = sidebar(tasks).today;
		assert.equal(p.jobs.length, 6);
		p.jobs.forEach((j, n) => {
			for (const title of j.waitsFor ?? []) {
				const first = job(p, title);
				assert.ok(p.jobs.indexOf(first) < n, `case ${i}: ${title} before ${j.title}\n${JSON.stringify(tasks)}`);
				if (j.today > 0) assert.equal(first.today, first.minutes);
				linked++;
			}
		});
		assert.ok(p.jobs.reduce((n, j) => n + j.today, 0) <= 180);
	}
	assert.ok(linked > 500);
});

// 2, on top: what cannot be known. The task before it has no hours to count, so neither "2 h spare" nor "all on time" holds.
test('2 a row held up by a task with no hours to count says so instead of hours to spare', () => {
	const send = T('Send', { due: '2026-12-14', timeEstimate: 60, blockedBy: after('Letter') });
	for (const letter of [T('Letter'), T('Letter', { due: '2026-12-14', contexts: ['waiting'], timeEstimate: 30 })]) {
		const p = sidebar([send, letter, T('Other', { due: '2026-12-18', timeEstimate: 90 })]).today;
		assert.equal(job(p, 'Send').unsure, true);
		assert.equal(job(p, 'Other').unsure, false);
		assert.equal(p.unsure, 1);
		assert.equal(new Strings('zh').jobStatus(job(p, 'Send')), '看前一步');
		assert.match(new Strings('zh').todayLine(p), /^按时只需每天 .+，你有 3\u00a0小时；另有 1 件要看前一步$/);
		assert.doesNotMatch(new Strings('en').todayLine(p), /^All/);
	}
});
test('2 the same for work further down the chain, and not once the task before it has hours', () => {
	const chain = (estimate?: number) => sidebar([
		T('Letter', { timeEstimate: estimate, due: '2026-12-14' }), T('Send', { due: '2026-12-15', timeEstimate: 60, blockedBy: after('Letter') }), T('File', { due: '2026-12-16', timeEstimate: 30, blockedBy: after('Send') }),
	]).today;
	assert.deepEqual(chain().jobs.map(j => j.unsure), [true, true]);
	assert.equal(chain(30).unsure, 0);
	assert.match(new Strings('en').todayLine(chain(30)), /^All on time at/);
});
test('2 what is short or overdue even without that wait still says so', () => {
	const p = sidebar([
		T('Fee', { due: '2026-12-11T09:30', timeEstimate: 60, blockedBy: after('Letter') }), T('Old', { due: '2026-12-09', timeEstimate: 60, blockedBy: after('Letter') }),
		T('Big', { due: '2026-12-12', timeEstimate: 600, blockedBy: after('Letter') }), T('Letter'),
	]).today;
	const s = new Strings('en');
	assert.equal(p.unsure, 0);
	assert.match(s.jobStatus(job(p, 'Fee')), /short$/);
	assert.equal(s.jobStatus(job(p, 'Old')), 'Overdue');
	assert.match(s.jobStatus(job(p, 'Big')), /short$/);
});
test('2 the line on top in three languages, with and without other work', () => {
	const line = (lang: 'en' | 'zh' | 'ja', late: number, unsure: number, known: number, need = 60) => new Strings(lang).need(need, 180, late, unsure, known > 0);
	assert.equal(line('zh', 0, 1, 1), '按时只需每天 1\u00a0小时，你有 3\u00a0小时；另有 1 件要看前一步');
	assert.equal(line('zh', 0, 1, 0), '1 件要看前一步');
	assert.equal(line('zh', 1, 2, 0), '1 件已赶不上；另有 2 件要看前一步');
	assert.equal(line('zh', 1, 2, 1), '1 件已赶不上；其余只需每天 1\u00a0小时，你有 3\u00a0小时；另有 2 件要看前一步');
	assert.equal(line('zh', 0, 1, 1, 240), '按时要每天 4\u00a0小时，你只有 3\u00a0小时；另有 1 件要看前一步');
	assert.equal(line('en', 0, 1, 1), 'On time at 1\u00a0h a day; you have 3\u00a0h; 1 more depends on an earlier task');
	assert.equal(line('en', 0, 2, 0), '2 depend on an earlier task');
	assert.equal(line('ja', 0, 1, 1), '1日1時間で間に合います（使えるのは3時間）。ほか1件は前の作業次第です');
	assert.equal(line('ja', 0, 1, 0), '1件は前の作業次第です');
});

// 3. Recurring tasks
const week = (d: string, h = 9) => ({ startTime: `${d}T0${h}:00:00`, endTime: `${d}T${h + 1}:00:00` });
const weekly = (extra: Partial<TaskDetail> = {}) => T('Report', {
	due: '2026-12-11', scheduled: '2026-12-11', recurrence: 'DTSTART:20261002;FREQ=WEEKLY', timeEstimate: 60, totalTrackedTime: 600,
	complete_instances: ['2026-11-20', '2026-11-27', '2026-12-04'], timeEntries: [week('2026-11-20'), week('2026-11-27'), week('2026-12-04')], ...extra,
});
test('3 a recurring task counts only the time since its last finished round', () => {
	assert.equal(job(sidebar([weekly()]).today, 'Report').minutes, 60);
	const started = weekly({ timeEntries: [week('2026-12-04'), { startTime: '2026-12-10T09:00:00', endTime: '2026-12-10T09:20:00' }] });
	assert.equal(job(sidebar([started]).today, 'Report').minutes, 40);
	assert.equal(trackedMinutes({ ...started, recurrence: undefined }), 600, 'an ordinary task keeps TaskNotes\' total');
});
test('3 a finished round is not overdue: the next one is planned, keeping the days between scheduled and due', () => {
	const done = sidebar([weekly({ due: '2026-12-04' })]);
	assert.equal(done.today.late, 0);
	assert.equal(done.main[0].countdown.band, 'today');
	const gap = sidebar([weekly({ due: '2026-12-06T18:00', scheduled: '2026-12-11' })]).main[0];
	assert.equal(gap.due.at.getTime(), new Date(2026, 11, 13, 18, 0).getTime());
	const skipped = sidebar([weekly({ due: '2026-12-04', complete_instances: ['2026-11-27'], skipped_instances: ['2026-12-04'] })]).main[0];
	assert.equal(skipped.countdown.days, 0);
	const never = sidebar([weekly({ due: '2026-10-02', complete_instances: ['2026-10-02', '2026-10-09', '2026-12-04'] })]).main[0];
	assert.equal(never.countdown.days, 0, 'a due date left at the first round');
});
test('3 a round that was missed is still overdue', () => {
	const p = sidebar([weekly({ due: '2026-12-04', scheduled: '2026-12-04', complete_instances: ['2026-11-27'], timeEntries: [] })]);
	assert.equal(p.main[0].countdown.band, 'overdue');
	assert.equal(p.today.late, 1);
	const none = sidebar([weekly({ due: '2026-12-04', scheduled: '2026-12-11', complete_instances: [] })]);
	assert.equal(none.main[0].countdown.band, 'overdue');
});
test('3 work past midnight after a round finished late counts for the new one, timer running or not', () => {
	const now = new Date(2026, 11, 11, 0, 20);
	for (const endTime of ['2026-12-11T00:20:00', undefined]) {
		const p = sidebar([weekly({ due: '2026-12-11', scheduled: '2026-12-11', recurrence: 'FREQ=DAILY', complete_instances: ['2026-12-10'], timeEntries: [{ startTime: '2026-12-10T23:50:00', endTime }] })], { ...PLAN, now });
		assert.equal(job(p.today, 'Report').minutes, 40, String(endTime));
	}
});
test('3 a due time earlier than the scheduled time of the same day is the last round\'s', () => {
	const { main } = sidebar([weekly({ recurrence: 'FREQ=DAILY', due: '2026-12-11T08:00', scheduled: '2026-12-11T09:00', complete_instances: ['2026-12-10'] })]);
	assert.equal(main[0].due.at.getTime(), new Date(2026, 11, 12, 8, 0).getTime());
});
test('3 a series with no round left is not listed; one with no scheduled day is left as it is', () => {
	assert.equal(sidebar([weekly({ due: '2026-12-04', scheduled: '2026-12-04' })]).main.length, 0);
	assert.equal(sidebar([weekly({ due: '2026-12-04', scheduled: undefined })]).main[0].countdown.band, 'overdue');
});
test('3 time tracked today on the round just finished still comes off today\'s hours', () => {
	const now = at(14);
	const { index } = sidebar([weekly({ due: '2026-12-11', scheduled: '2026-12-18', complete_instances: ['2026-12-11'], timeEntries: [week('2026-12-11')] })], { ...PLAN, now });
	assert.equal(minutesWorkedToday(index, ['T/Report.md'], now), 60);
});

// 4. Steps inside a step that has its own estimate
test('4 an urgent step inside an estimated step is in Today', () => {
	const p = sidebar([
		T('A', { due: '2026-12-11' }),
		T('B', { projects: inside('A'), due: '2026-12-11', timeEstimate: 30 }),
		T('C', { projects: inside('B'), due: '2026-12-11T09:30', timeEstimate: 180 }),
	]);
	assert.equal(job(p.today, 'C').late, true);
	assert.equal(sum(p.today), 180, 'C is part of B, so B\'s 30 minutes are not added on top');
});
test('4 the rest of the middle estimate stays, once', () => {
	const p = sidebar([T('A', { due: '2026-12-20' }), T('B', { projects: inside('A'), due: '2026-12-18', timeEstimate: 200 }), T('C', { projects: inside('B'), due: '2026-12-13', timeEstimate: 120 })]);
	assert.deepEqual(p.today.jobs.map(j => `${j.title}:${j.minutes}`), ['C:120', 'B:80']);
	assert.equal(job(p.today, 'C').parentTitle, 'B');
});
test('4 four levels: the deepest dated step is found and nothing is counted twice', () => {
	const p = sidebar([
		T('A', { due: '2026-12-20' }), T('B', { projects: inside('A'), timeEstimate: 200 }),
		T('C', { projects: inside('B'), due: '2026-12-16', timeEstimate: 100 }), T('D', { projects: inside('C'), due: '2026-12-12', timeEstimate: 60 }),
	]);
	assert.deepEqual(p.today.jobs.map(j => `${j.title}:${j.minutes}`), ['D:60', 'C:40', 'B:100']);
});
test('4 with the larger estimate on, the total is the deadline\'s estimate', () => {
	const p = sidebar([T('A', { due: '2026-12-20', timeEstimate: 300 }), T('B', { projects: inside('A'), due: '2026-12-18', timeEstimate: 30 }), T('C', { projects: inside('B'), due: '2026-12-13', timeEstimate: 180 })], { ...PLAN, largerEstimate: true });
	assert.equal(sum(p.today), 300);
});

test('4 with the larger estimate on, a step shared by two estimated steps does not shrink the total', () => {
	for (const [estimate, total] of [[240, 240], [150, 150]]) {
		const p = sidebar([
			T('P', { due: '2026-12-20', timeEstimate: estimate }), T('A', { projects: inside('P'), due: '2026-12-20', timeEstimate: 60 }), T('B', { projects: inside('P'), due: '2026-12-20', timeEstimate: 120 }),
			T('S', { projects: inside('A', 'B'), due: '2026-12-15', timeEstimate: 90 }),
		], { ...PLAN, largerEstimate: true });
		assert.equal(sum(p.today), total, rows(p.today).join(' '));
	}
});

// 5. An expired parent
test('5 a step shared with an expired deadline is planned by the one that can still be met', () => {
	const tasks = [
		T('Gone', { due: '2026-12-10' }), T('Live', { due: '2026-12-11T10:00' }),
		T('Shared', { projects: inside('Gone', 'Live'), timeEstimate: 60 }), T('Next week', { due: '2026-12-18', timeEstimate: 180 }),
	];
	for (const order of [tasks, [...tasks].reverse()]) {
		const p = sidebar(order).today;
		assert.deepEqual(rows(p), ['Shared:60/60/0', 'Next week:180/120/1020']);
		assert.equal(job(p, 'Shared').parentTitle, 'Live');
		assert.equal(p.late, 0);
	}
});
test('5 the same through a step in between', () => {
	const tasks = [T('Gone', { due: '2026-12-10' }), T('Live', { due: '2026-12-12' }), T('Mid', { projects: inside('Gone', 'Live') }), T('Leaf', { projects: inside('Mid'), due: '2026-12-12', timeEstimate: 60 })];
	for (const order of [tasks, [...tasks].reverse()]) assert.equal(job(base(order).today, 'Leaf').late, false);
});

// 6. How late
test('6 the shortfall counts all the work done before it', () => {
	const p = sidebar([T('A', { due: '2026-12-11T10:30', timeEstimate: 90 }), T('B', { due: '2026-12-11T11:00', timeEstimate: 60 })]).today;
	assert.deepEqual(p.jobs.map(j => j.title), ['B', 'A']);
	assert.equal(job(p, 'A').slack, -60);
});
test('6 work far ahead does not inflate it past the work itself', () => {
	const p = sidebar([T('A', { due: '2026-12-11T10:00', timeEstimate: 90 }), T('Exam', { due: '2027-01-15', timeEstimate: 3000 })]).today;
	assert.equal(job(p, 'A').slack, -90);
});

// 7. The card and Today
test('7 the card\'s pace allows the due day up to its time, as Today does', () => {
	const { main, today } = sidebar([T('Report', { due: '2026-12-12T18:00', timeEstimate: 300 })]);
	assert.equal(main[0].plan!.minutesPerDay, 150);
	assert.equal(main[0].plan!.tight, false);
	assert.equal(today.need, 150);
	assert.equal(today.late, 0);
});
test('7 property: one deadline alone, no buffer: the card and Today give the same pace and the same verdict', () => {
	let seed = 9;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	for (let i = 0; i < 400; i++) {
		const now = at(Math.floor(r() * 24), Math.floor(r() * 60));
		const d = new Date(now.getTime() + (1 + Math.floor(r() * 4 * 24 * 60)) * 60000);
		const iso = `2026-12-${String(d.getDate()).padStart(2, '0')}`;
		const due = r() < 0.6 ? `${iso}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : iso;
		const o = { ...PLAN, now, bufferDays: 0 };
		const { main, today } = sidebar([T('X', { due, timeEstimate: 1 + Math.floor(r() * 900) })], o);
		const plan = main[0].plan!;
		assert.equal(plan.tight, today.late > 0 || today.need > today.capacity, `${now.toString()} due ${due} ${plan.remainingMinutes}m`);
		if (!today.late) assert.equal(plan.minutesPerDay, today.need, `${now.toString()} due ${due} ${plan.remainingMinutes}m`);
	}
});
test('7 hours already worked today come off on the card as in Today', () => {
	const o = { ...PLAN, minutesPerDay: 60, bufferDays: 0, workedToday: 30 };
	const { main, today } = sidebar([T('A', { due: '2026-12-11T12:00', timeEstimate: 90 })], o);
	assert.equal(today.need, 120);
	assert.equal(main[0].plan!.minutesPerDay, 120);
});
test('7 the card counts the hours Today counts, however deep the steps are', () => {
	const deep = sidebar([T('A', { due: '2026-12-13' }), T('B', { projects: inside('A'), due: '2026-12-13', timeEstimate: 30 }), T('C', { projects: inside('B'), due: '2026-12-12', timeEstimate: 180 })]);
	assert.equal(deep.main[0].plan!.remainingMinutes, sum(deep.today));
	const open = sidebar([T('A', { due: '2026-12-13' }), T('B', { projects: inside('A') }), T('C', { projects: inside('B'), due: '2026-12-12', timeEstimate: 180 })]);
	assert.equal(open.main[0].plan!.remainingMinutes, 180);
});
test('7 a base that counts down another date paces by that date', () => {
	const index = indexOf([T('X', { due: '2026-12-30', timeEstimate: 300 })]);
	const d = parseDue('2026-12-12')!;
	const { main } = arrange([{ path: 'T/X.md', title: 'X', due: d, done: false, countdown: countdown(d, NOW, 3) }], index, PLAN);
	assert.equal(main[0].plan!.minutesPerDay, 150);
});

// 8. Links in a circle
test('8 two deadlines that link to each other are both listed and planned', () => {
	const { main, today } = sidebar([T('A', { due: '2026-12-12', timeEstimate: 30, projects: inside('B') }), T('B', { due: '2026-12-11T10:30', timeEstimate: 60, projects: inside('A') })]);
	assert.deepEqual(main.map(i => i.title), ['B', 'A']);
	assert.deepEqual(today.jobs.map(j => `${j.title}:${j.minutes}`), ['B:60', 'A:30']);
});
test('8 a circle of three keeps its own steps and its real parent', () => {
	const { main, today } = sidebar([
		T('Top', { due: '2026-12-20' }), T('A', { due: '2026-12-15', projects: inside('C', 'Top') }), T('B', { due: '2026-12-16', projects: inside('A') }), T('C', { due: '2026-12-17', projects: inside('B') }),
		T('Leaf', { projects: inside('B'), timeEstimate: 45 }),
	]);
	assert.deepEqual(main.map(i => i.title), ['B', 'C', 'Top']);
	assert.deepEqual(today.jobs.map(j => `${j.title}:${j.minutes}`), ['Leaf:45']);
});

// 9. Row order
const orders = <X>(xs: X[]): X[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => orders([...xs.slice(0, i), ...xs.slice(i + 1)]).map(rest => [x, ...rest])));
test('9 the order of a base\'s rows does not change the answer', () => {
	const tasks = [
		T('A', { due: '2026-12-11T17:00', timeEstimate: 120 }), T('B', { due: '2026-12-11T18:00', timeEstimate: 120 }),
		T('M', { due: '2026-12-14', projects: inside('A', 'B') }), T('L', { due: '2026-12-14', projects: inside('M'), timeEstimate: 120 }),
	];
	for (const order of orders(tasks)) {
		const { today } = base(order, { ...PLAN, largerEstimate: true });
		assert.deepEqual(rows(today), ['L:120/120/60'], order.map(t => t.title).join(' '));
		assert.equal(today.need, 120);
	}
});
test('9 property: any order of rows, any mix of shared steps, gives the same Today and the same cards', () => {
	let seed = 5;
	const r = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
	for (let i = 0; i < 300; i++) {
		const n = 4 + Math.floor(r() * 5);
		const tasks = Array.from({ length: n }, (_, k) => {
			const t = T(`N${k}`);
			if (k < 2 || r() < 0.6) t.due = `2026-12-${String(9 + Math.floor(r() * 10)).padStart(2, '0')}${r() < 0.4 ? 'T15:00' : ''}`;
			if (k > 0 && r() < 0.8) t.projects = inside(...new Set(Array.from({ length: 1 + Math.floor(r() * 2) }, () => `N${Math.floor(r() * k)}`)));
			if (r() < 0.6) t.timeEstimate = 15 * (1 + Math.floor(r() * 16));
			if (r() < 0.1) t.status = 'done';
			if (r() < 0.1) t.contexts = ['waiting'];
			if (r() < 0.2) t.blockedBy = after(`N${Math.floor(r() * n)}`);
			return t;
		}).filter(t => t.due ? true : !!t.projects);
		const o = { ...PLAN, largerEstimate: i % 2 === 0 };
		const seen = (list: TaskDetail[]) => {
			const b = base(list, o);
			return JSON.stringify([b.today, b.main.map(m => [m.title, m.plan?.remainingMinutes, m.plan?.minutesPerDay]).sort()]);
		};
		const first = seen(tasks);
		for (let k = 0; k < 4; k++) {
			const mixed = [...tasks].sort(() => r() - 0.5);
			assert.equal(seen(mixed), first, `case ${i}\n${JSON.stringify(tasks)}`);
		}
	}
});
