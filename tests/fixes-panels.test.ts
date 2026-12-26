// The nine fixes as an open panel shows them, against the obsidian stub.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { day, start, timers, type FakeEl } from './harness';

afterEach(() => timers.reset());
const status = (el: FakeEl) => el.find('tcd-board-status').map(e => e.text);
const inMinutes = (m: number) => {
	const d = new Date(Date.now() + m * 60000);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

test('1 an open sidebar and base stop saying "on time" within the minute, and count on from there', async () => {
	const due = inMinutes(60);
	const { openSidebar, openBase } = await start({ tasks: [{ path: 'Form.md', title: 'Form', status: 'open', due, timeEstimate: 60 }] });
	const { el } = await openSidebar();
	const base = openBase([{ path: 'Form.md', fm: { due, status: 'open', title: 'Form' } }]);
	assert.deepEqual(status(el), ['0 min spare']);
	timers.advance(60000);
	for (const panel of [el, base]) assert.match(panel.find('tcd-load-label')[0].text, /1 can no longer/);
	timers.advance(50 * 60000);
	for (const panel of [el, base]) assert.deepEqual(status(panel), ['51 min short']);
});

/** These two follow a deadline later the same day. */
const crossesMidnight = (m: number) => new Date(Date.now() + m * 60000).getDate() !== new Date().getDate();

test('1 the refresh is light: no redraw while nothing changes, and only the changed block is replaced', async () => {
	if (crossesMidnight(230)) return;
	const { openSidebar, plugin } = await start({ tasks: [
		{ path: 'Form.md', title: 'Form', status: 'open', due: inMinutes(230), timeEstimate: 150 },
		{ path: 'Trip.md', title: 'Trip', status: 'open', due: day(9) },
	] });
	const { el, view } = await openSidebar();
	let redraws = 0;
	const render = view.render.bind(view);
	view.render = () => { redraws++; render(); };
	const hero = el.find('tcd-hero')[0], list = el.find('tcd-section').at(-1)!, today = el.find('tcd-today')[0];
	// 50 minutes until less than three hours are left. Only the hero's "3 hours" may change in between.
	timers.advance(49 * 60000);
	assert.ok(redraws <= 1, `${redraws} redraws in 49 minutes`);
	timers.advance(5 * 60000);
	assert.notEqual(el.find('tcd-today')[0], today, 'Today moved on');
	assert.deepEqual(status(el), ['26 min spare']);
	assert.equal(el.find('tcd-section').at(-1), list, 'the list was left alone');
	assert.equal(plugin.index.loaded, true);
	assert.ok(hero);
});

test('1 the hours on the nearest deadline count down in an open sidebar', async () => {
	if (crossesMidnight(210)) return;
	const { openSidebar } = await start({ tasks: [{ path: 'Call.md', title: 'Call', status: 'open', due: inMinutes(210) }] });
	const { el } = await openSidebar();
	const hours = () => el.find('tcd-hero-value')[0].text;
	assert.equal(hours(), '3');
	timers.advance(31 * 60000);
	assert.equal(hours(), '2');
});

test('2 a row that waits for another says so', async () => {
	const { openSidebar } = await start({ tasks: [
		{ path: 'Send.md', title: 'Send', status: 'open', due: day(2), timeEstimate: 60, blockedBy: [{ uid: '[[Letter]]', reltype: 'FINISHTOSTART' }] },
		{ path: 'Letter.md', title: 'Letter', status: 'open', due: day(2), contexts: ['waiting'] },
	] });
	const { el } = await openSidebar();
	assert.ok(el.find('tcd-board-sub').some(e => e.text === 'After Letter'), el.textContent);
	assert.equal(status(el)[0], 'Depends');
	assert.equal(el.find('tcd-load-label')[0].text, '1 depends on an earlier task');
	assert.match(el.find('tcd-board-row')[0].getAttr('aria-label') ?? '', /, Depends, After Letter$/);
});

test('3 a base does not call a finished round of a recurring task overdue', async () => {
	const due = day(-7);
	const { openBase } = await start({ tasks: [{ path: 'R.md', title: 'Report', status: 'open', due, scheduled: day(3), recurrence: 'FREQ=WEEKLY', complete_instances: [due], timeEstimate: 60 }] });
	const text = openBase([{ path: 'R.md', fm: { due, status: 'open', title: 'Report' } }]).textContent;
	assert.doesNotMatch(text, /Overdue|late/);
	assert.match(text, /3 days left/);
});

test('both sidebar and base put a deadline with a time ahead of a date-only deadline that same day', async () => {
	const tasks = [
		{ path: 'Day.md', title: 'Day', status: 'open', due: day(1) },
		{ path: 'Form.md', title: 'Form', status: 'open', due: day(1, '15:15') },
	];
	const { openSidebar, openBase } = await start({ tasks });
	const { el } = await openSidebar();
	const base = openBase(tasks.map(({ path, ...fm }) => ({ path, fm })));
	assert.deepEqual([el, base].map(panel => panel.find('tcd-hero-title')[0].text), ['Form', 'Form']);
});

test('a project link with a bare % does not stop the refresh', async () => {
	const { openSidebar } = await start({ tasks: [
		{ path: 'A.md', title: 'A', status: 'open', due: day(1), projects: ['[Progress](100%.md)'] },
		{ path: 'B.md', title: 'B', status: 'open', due: day(2) },
	] });
	const { el } = await openSidebar();
	assert.match(el.textContent, /A.*B/s);
});

test('showing finished tasks does not hide an open step of a finished deadline', async () => {
	const tasks = [
		{ path: 'Trip.md', title: 'Trip', status: 'done', due: day(2) },
		{ path: 'Visa.md', title: 'Visa', status: 'open', due: day(3), projects: ['[[Trip]]'], timeEstimate: 60 },
		{ path: 'Pack.md', title: 'Pack', status: 'done', due: day(1), projects: ['[[Trip]]'] },
	];
	const { openBase } = await start({ tasks });
	const base = openBase(tasks.map(({ path, ...fm }) => ({ path, fm })), { showDone: true });
	assert.deepEqual(base.find('tcd-hero-title').map(e => e.text), ['Visa']);
	assert.deepEqual(base.find('tcd-board-title').map(e => e.text), ['Visa']);
	assert.deepEqual(base.find('tcd-row-title').map(e => e.text), ['Trip'], 'a finished step stays folded');
});

test('a step moved to another folder opens at its new place', async () => {
	const step = { path: 'Old/Form.md', title: 'Form', status: 'open', projects: ['[[Trip]]'] };
	const { openSidebar, plugin, world } = await start({ tasks: [{ path: 'Trip.md', title: 'Trip', status: 'open', due: day(2) }, step] });
	const { el } = await openSidebar();
	world.tasks = [world.tasks[0], { ...step, path: 'New/Form.md' }];
	await plugin.reload();
	el.find('tcd-step')[0].click();
	assert.deepEqual(world.followed, ['New/Form.md']);
});
