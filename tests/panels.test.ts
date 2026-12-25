// The sidebar, the Bases view and the plugin's timers, run for real against the obsidian stub.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { Modal } from 'obsidian';
import { sampleFiles } from '../src/sample';
import { day, flush, start, timers, type FakeEl } from './harness';

// Each test builds its notes from the clock; start every test at the same moment.
afterEach(() => timers.reset());

const texts = (el: FakeEl) => el.all().map(e => e.text).filter(Boolean);

// 5
test('5 a step with no estimate stays visible on the nearest card while Today shows', async () => {
	const { openSidebar } = await start({ tasks: [
		{ path: 'A.md', title: 'Move', status: 'open', due: day(3) },
		{ path: 'Call.md', title: 'Call the landlord', status: 'open', projects: ['[[A]]'] },
		{ path: 'B.md', title: 'Visa', status: 'open', due: day(6) },
		{ path: 'Draft.md', title: 'Draft letter', status: 'open', projects: ['[[B]]'], timeEstimate: 30 },
	] });
	const { el } = await openSidebar();
	assert.ok(el.find('tcd-today').length === 1, 'Today is showing');
	assert.ok(texts(el).includes('Call the landlord'), texts(el).join(' | '));
});

test('5 a waiting step without its own date stays visible in a base that only lists dated notes', async () => {
	const { openBase } = await start({ tasks: [
		{ path: 'A.md', title: 'Move', status: 'open', due: day(3) },
		{ path: 'Van.md', title: 'Book a van', status: 'open', projects: ['[[A]]'], timeEstimate: 60 },
		{ path: 'Reply.md', title: 'Landlord reply', status: 'open', projects: ['[[A]]'], contexts: ['waiting'] },
	] });
	const el = openBase([{ path: 'A.md', fm: { due: day(3), status: 'open', title: 'Move' } }]);
	assert.ok(el.find('tcd-today').length === 1, 'Today is showing');
	assert.ok(texts(el).includes('Landlord reply'), texts(el).join(' | '));
});

// 7
test('7 the load meter never reports a value above its maximum', async () => {
	const { openSidebar } = await start({ tasks: [{ path: 'X.md', title: 'Report', status: 'open', due: day(3), timeEstimate: 1500 }] });
	const { el } = await openSidebar();
	const meter = el.all().find(e => e.attrs.role === 'meter')!;
	assert.ok(meter, 'meter drawn');
	assert.ok(Number(meter.attrs['aria-valuenow']) <= Number(meter.attrs['aria-valuemax']), JSON.stringify(meter.attrs));
	assert.match(meter.attrs['aria-valuetext'] ?? '', /needs/);
});

// 8
const sampleButton = (el: FakeEl) => el.find('tcd-sample')[0];
const enBase = sampleFiles({ today: new Date(), lang: 'en', taskNotes: true }).find(f => f.path.endsWith('.base'))!;

test('8 a user\'s own .base in the sample folder is not taken for the sample', async () => {
	Modal.opened.length = 0;
	const { openSidebar, world } = await start({ files: new Map([['Countdown sample/预算.base', { content: 'filters:\n  and:\n    - file.hasTag("budget")\nviews:\n  - type: table\n' }]]) });
	const { el } = await openSidebar();
	await flush();
	assert.equal(sampleButton(el).text, 'Try it with sample tasks');
	sampleButton(el).click();
	await flush();
	assert.deepEqual(world.opened, []);
	assert.equal(Modal.opened.length, 1, 'offers to create the samples');
});

test('8 a file named like the sample base but with other content is not the sample either', async () => {
	const { openSidebar } = await start({ files: new Map([[enBase.path, { content: 'views:\n  - type: table\n' }], ['Countdown sample/Pack.md', { content: '', frontmatter: { sample: true } }]]) });
	const { el } = await openSidebar();
	await flush();
	assert.equal(sampleButton(el).text, 'Try it with sample tasks');
});

test('8 the sample base with every sample note deleted goes back to "Try it with sample tasks"', async () => {
	const { openSidebar } = await start({ files: new Map([[enBase.path, { content: enBase.content }], ['Countdown sample/Notes.md', { content: '', frontmatter: {} }]]) });
	const { el } = await openSidebar();
	await flush();
	assert.equal(sampleButton(el).text, 'Try it with sample tasks');
});

test('8 the real sample base with its notes opens', async () => {
	const zhBase = sampleFiles({ today: new Date(), lang: 'zh', taskNotes: true }).find(f => f.path.endsWith('.base'))!;
	const { openSidebar, world } = await start({ files: new Map([[zhBase.path, { content: zhBase.content }], ['Countdown sample/搬到新家.md', { content: '', frontmatter: { sample: true } }]]) });
	const { el } = await openSidebar();
	await flush();
	assert.equal(sampleButton(el).text, 'Open the sample countdown');
	sampleButton(el).click();
	await flush();
	assert.deepEqual(world.opened, [zhBase.path]);
});

// 9
test('9 closing the panel stops the two-second check for TaskNotes', async () => {
	const { openSidebar } = await start({ tasknotes: 'off' });
	const { el, close } = await openSidebar();
	assert.ok(texts(el).includes('TaskNotes is off'));
	timers.calls = 0;
	timers.advance(10_000);
	const open = timers.calls;
	await close();
	timers.calls = 0;
	timers.advance(10_000);
	console.log(`# interval callbacks in 10 s: panel open ${open}, after closing ${timers.calls}`);
	assert.equal(timers.calls, 0);
});

test('the sidebar asks to update a running TaskNotes without an API', async () => {
	const { app, openSidebar } = await start({ tasknotes: 'off' });
	Object.assign(app.plugins, { getPlugin: () => ({}) });
	const { el } = await openSidebar();
	assert.ok(texts(el).includes('TaskNotes needs an update'), texts(el).join(' | '));
});

test('9 the notice follows TaskNotes from not installed to installed but off', async () => {
	const { openSidebar, world } = await start({ tasknotes: 'missing' });
	const { el } = await openSidebar();
	assert.ok(texts(el).includes('TaskNotes is not installed'));
	assert.ok(texts(el).includes('Install TaskNotes'));
	world.tasknotes = 'off';
	timers.advance(2_000);
	assert.ok(texts(el).includes('TaskNotes is off'), texts(el).join(' | '));
	assert.ok(texts(el).includes('Open community plugins'));
});
