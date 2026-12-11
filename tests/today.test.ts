import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countdown, parseDue, type CountdownItem } from '../src/core';
import { Strings } from '../src/i18n';
import { planFor, type PlanOptions, type TaskDetail } from '../src/plan';
import { planToday, showsToday, visibleJobs } from '../src/today';

const NOW = new Date(2026, 11, 7, 9, 0); // Mon 7 Dec 2026
const PLAN: PlanOptions = { now: NOW, minutesPerDay: 180, bufferDays: 1, completed: ['done'], defaultStatus: 'open', waitingMarker: 'waiting' };
const OPTS = { now: NOW, minutesPerDay: 180, bufferDays: 1 };

function deadline(title: string, due: string, estimate?: number, steps: TaskDetail[] = [], plan: PlanOptions = PLAN): CountdownItem {
	const task: TaskDetail = { path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate };
	const d = parseDue(due)!;
	return { path: task.path, title, due: d, done: false, countdown: countdown(d, NOW, 3), plan: planFor(task, steps, plan) };
}
const LARGER: PlanOptions = { ...PLAN, largerEstimate: true };
const sum = (plan: ReturnType<typeof planToday>) => plan.jobs.reduce((n, j) => n + j.minutes, 0);
const step = (title: string, due: string, estimate: number, extra: Partial<TaskDetail> = {}): TaskDetail => ({ path: `${title}.md`, title, status: 'open', due, timeEstimate: estimate, projects: ['[[App]]'], ...extra });

test('by default the steps are the work left, as in 0.4.0: the deadline\'s own larger estimate is not added', () => {
	const steps = [step('Essay', '2026-12-10', 360), step('Upload', '2026-12-11', 60)];
	const app = deadline('App', '2026-12-11', 900, steps);
	assert.equal(app.plan!.remainingMinutes, 420);
	assert.equal(app.plan!.unsplitMinutes, 0);
	// Today plans the same 7 hours the card shows.
	const plan = planToday([app], OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['Essay', 'Upload']);
	assert.equal(sum(plan), app.plan!.remainingMinutes);
});

test('with the setting on, a deadline estimated above its steps keeps the rest as unsplit work, on the card and in Today', () => {
	const app = deadline('App', '2026-12-11', 900, [step('Essay', '2026-12-10', 360), step('Upload', '2026-12-11', 60)], LARGER);
	assert.equal(app.plan!.remainingMinutes, 900);
	assert.equal(app.plan!.unsplitMinutes, 480);
	const plan = planToday([app], OPTS);
	assert.equal(sum(plan), app.plan!.remainingMinutes);
	assert.ok(plan.jobs.some(j => j.unsplit && j.minutes === 480));
	const small = deadline('App', '2026-12-11', 300, [step('Essay', '2026-12-10', 360)], LARGER);
	assert.equal(small.plan!.remainingMinutes, 360, 'the larger of the two, never both');
	assert.equal(small.plan!.unsplitMinutes, 0);
});

test('a deadline without steps counts its own estimate whether the setting is on or off', () => {
	assert.equal(deadline('Form', '2026-12-21', 240).plan!.remainingMinutes, 240);
	assert.equal(deadline('Form', '2026-12-21', 240, [], LARGER).plan!.remainingMinutes, 240);
});

test('Today is hidden until something has an estimate', () => {
	const bare = planToday([deadline('Ink', '2026-12-08'), deadline('Trip', '2026-12-20')], OPTS);
	assert.equal(showsToday(bare), false);
	// Only waiting work estimated: nothing to do today either.
	const waitingOnly = planToday([deadline('App', '2026-12-11', undefined, [step('Letter', '2026-12-09', 60, { contexts: ['waiting'] })])], OPTS);
	assert.equal(showsToday(waitingOnly), false);
	assert.equal(showsToday(planToday([deadline('Ink', '2026-12-08'), deadline('Essay', '2026-12-10', 30)], OPTS)), true);
});

test('today goes to the job with the earliest finish day, and everything fits', () => {
	const plan = planToday([
		deadline('Exam', '2027-01-05', 3000),
		deadline('Form', '2026-12-21', 240),
		deadline('Essay', '2026-12-10', 120),
	], OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['Essay', 'Form', 'Exam']);
	assert.deepEqual(plan.jobs.map(j => j.today), [120, 60, 0]);
	assert.ok(plan.jobs.every(j => j.slack >= 0));
	// Essay by Dec 9 (3 days): 120 of 540. Exam by Jan 4 (29 days): 3360 → 116 a day decides.
	assert.equal(plan.need, Math.ceil(3360 / 29));
	assert.ok(plan.need <= plan.capacity);
});

test('a deadline that cannot fit is short by the exact amount, even when each pace alone looks fine', () => {
	// Each alone needs under 3 h a day; together by the end of Dec 9 they need 12 h in 9 h, even without the buffer.
	const plan = planToday([deadline('A', '2026-12-09', 360), deadline('B', '2026-12-09', 360)], OPTS);
	assert.equal(plan.jobs[1].slack, 3 * 180 - 720);
	assert.equal(plan.need, 240);
	assert.ok(plan.need > plan.capacity);
});

test('waiting and finished steps are not work; deadlines without estimates are counted apart', () => {
	const app = deadline('App', '2026-12-11', undefined, [
		step('Letter', '2026-12-09', 60, { contexts: ['waiting'] }),
		step('Photo', '2026-12-09', 30, { status: 'done' }),
		step('Essay', '2026-12-10', 120),
	]);
	const plan = planToday([app, deadline('Ink', '2026-12-08')], OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['Essay']);
	assert.equal(plan.jobs[0].parentTitle, 'App');
	assert.equal(plan.unestimated, 1);
});

test('overdue work is marked overdue, not on time, and gets today\'s hours after work that can still be on time', () => {
	const plan = planToday([deadline('Soon', '2026-12-09', 60), deadline('Late', '2026-12-01', 90)], OPTS);
	assert.deepEqual(plan.jobs.map(j => j.title), ['Soon', 'Late']);
	assert.equal(plan.jobs[1].overdue, true);
	assert.deepEqual(plan.jobs.map(j => j.today), [60, 90]);
	assert.ok(plan.jobs[1].slack < 0);
	assert.equal(plan.late, 1);
	// Soon by the end of Dec 8: two days of 3 h. Overdue work does not count against it.
	assert.equal(plan.jobs[0].slack, 2 * 180 - 60);
});

test('visible rows: today\'s work, the first that will not fit, then the next up to the limit', () => {
	const many = Array.from({ length: 60 }, (_, i) => deadline(`T${String(i).padStart(2, '0')}`, `2027-0${1 + (i % 9)}-15`, 600));
	const plan = planToday([deadline('Soon', '2026-12-09', 120), deadline('Clash', '2026-12-09', 600), ...many], OPTS);
	const rows = visibleJobs(plan, 5);
	assert.equal(rows.length, 5);
	assert.equal(rows[0].title, 'Soon');
	assert.ok(rows.some(r => r.slack < 0), 'the first short job is always shown');
	assert.ok(plan.jobs.length > 60);
});

test('Today wording in three languages', () => {
	const en = new Strings('en'), zh = new Strings('zh'), ja = new Strings('ja');
	assert.equal(en.slack(-180), '3 h short');
	assert.equal(zh.slack(90), '余 1.5 小时');
	assert.equal(ja.slack(-30), '30分不足');
	assert.equal(en.flap(45), '45m');
	const now = new Date(2026, 11, 10);
	assert.deepEqual([en.flapDay(new Date(2026, 11, 13), now), zh.flapDay(new Date(2026, 11, 13), now), ja.flapDay(new Date(2026, 11, 13), now)], ['Sun', '周日', '日曜']);
	assert.equal(en.flapDay(new Date(2026, 11, 24), now), '12/24');
	assert.equal(en.flapDay(now, now), 'Today');
	assert.equal(en.unestimated(2), '2 deadlines without an estimate are not counted');
	assert.equal(zh.unestimated(2), '另有 2 个截止项没估时，未计入');
	assert.equal(en.flap(150), '2h30');
	assert.equal(en.flap(75), '1h15');
	assert.equal(en.flap(120), '2h');
	assert.equal(zh.need(225, 180), '全部按时要每天 3\u00a0小时 45\u00a0分，你只有 3\u00a0小时');
	assert.equal(en.need(120, 180), 'All on time at 2\u00a0h a day; you have 3\u00a0h');
	assert.equal(en.need(0, 180, 1), '1 can no longer be on time');
	assert.equal(en.need(240, 180, 2), '2 can no longer be on time; the rest needs 4\u00a0h a day; you have 3\u00a0h');
	assert.equal(zh.need(60, 180, 1), '1 件已赶不上；其余只需每天 1\u00a0小时，你有 3\u00a0小时');
	assert.equal(ja.need(240, 180, 1), '1件はもう間に合いません。ほかを間に合わせるには1日4時間、使えるのは3時間');
	assert.equal(en.todayRow('Fee', 30, -30, undefined, true), 'Fee, 30 min today, Overdue');
});
