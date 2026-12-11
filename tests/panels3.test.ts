// Third review: refresh of open panels, shared work per redraw, the TaskNotes check.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { day, start, timers, type FakeEl } from './harness';

// Each test builds its notes from the clock; start every test at the same moment.
afterEach(() => timers.reset());

const texts = (el: FakeEl) => el.all().map(e => e.text).filter(Boolean);
const tiles = (el: FakeEl) => el.find('tcd-flap').map(e => e.text);
const stamp = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const inMinutes = (m: number) => stamp(new Date(Date.now() + m * 60000));

test('G-M4 an open panel says "can no longer be on time" once there is not enough time left before the due time', async () => {
	const { openSidebar } = await start({ tasks: [{ path: 'Call.md', title: 'Call', status: 'open', due: inMinutes(60), timeEstimate: 30 }] });
	const { el } = await openSidebar();
	assert.ok(!texts(el).some(t => /can no longer/.test(t)), texts(el).join(' | '));
	timers.advance(31 * 60000);
	assert.ok(texts(el).some(t => /can no longer/.test(t)), texts(el).join(' | '));
});

test('G-M4 an open panel follows a running timer', async () => {
	const { openSidebar } = await start({ tasks: [{ path: 'Essay.md', title: 'Essay', status: 'open', due: day(5), timeEstimate: 600, timeEntries: [{ startTime: new Date().toISOString() }] }] });
	const { el } = await openSidebar();
	const before = texts(el).find(t => /about/.test(t));
	timers.advance(30 * 60000);
	const after = texts(el).find(t => /about/.test(t));
	assert.notEqual(after, before, `${before} -> ${after}`);
});

test('G-M4 an open panel shrinks today\'s time as midnight comes', async () => {
	const { openSidebar } = await start({ tasks: [{ path: 'Essay.md', title: 'Essay', status: 'open', due: day(5), timeEstimate: 600 }] });
	const { el } = await openSidebar();
	const now = new Date();
	const to2350 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 50).getTime() - now.getTime();
	if (to2350 <= 0) return; // the run starts after 23:50: nothing to wait for
	timers.advance(to2350);
	assert.deepEqual(tiles(el), ['10m']);
});

test('G-M4 a base without TaskNotes turns a timed date overdue on the minute', async () => {
	const { openBase } = await start({ tasknotes: 'off' });
	const due = inMinutes(15);
	const el = openBase([{ path: 'Call.md', fm: { due, status: 'open', title: 'Call' } }]);
	assert.ok(!texts(el).includes('Overdue'));
	timers.advance(16 * 60000);
	assert.ok(texts(el).includes('Overdue'), texts(el).join(' | '));
});

test('G-M5 one redraw works out the list once for the sidebar and the status bar', async () => {
	const { openSidebar, plugin } = await start({ tasks: [{ path: 'A.md', title: 'A', status: 'open', due: day(3), timeEstimate: 60 }] });
	const { view } = await openSidebar();
	let calls = 0;
	const index = plugin.index;
	const original = index.subtasks.bind(index);
	index.subtasks = (p: string) => { calls++; return original(p); };
	view.render();
	const sidebarAlone = calls;
	calls = 0;
	plugin.redraw();
	assert.ok(sidebarAlone > 0);
	assert.equal(calls, sidebarAlone, `sidebar alone ${sidebarAlone}, sidebar and status bar ${calls}`);
});

test('G-L3 connecting to TaskNotes forgets old notices', async () => {
	const { openBlock, plugin, world } = await start({ tasknotes: 'missing' });
	openBlock();
	assert.equal((plugin as unknown as { notices: Map<unknown, unknown> }).notices.size, 1);
	world.tasknotes = 'ready';
	await plugin.reload();
	assert.equal((plugin as unknown as { notices: Map<unknown, unknown> }).notices.size, 0);
});
