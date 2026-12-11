// Second review: the sidebar, the Bases view and the plugin's timers, against the obsidian stub at a fixed clock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Modal, Notice } from 'obsidian';
import { Strings } from '../src/i18n';
import { sampleFiles } from '../src/sample';
import { day, flush, start, timers, type FakeEl } from './harness';

const texts = (el: FakeEl) => el.all().map(e => e.text).filter(Boolean);
const tiles = (el: FakeEl) => el.find('tcd-flap').map(e => e.text);
/** The tile for `m` minutes of work today: never more than is left before midnight. */
const tileFor = (m: number) => {
	const now = new Date();
	const left = Math.floor((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime()) / 60000);
	return new Strings('en').flap(Math.min(m, left));
};
const inMinutes = (m: number) => {
	const d = new Date(Date.now() + m * 60000);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Medium 3
test('M3 a base\'s unrelated, undated rows do not use up a deadline\'s hours today', async () => {
	const { openBase } = await start({ tasks: [
		{ path: 'A.md', title: 'Essay', status: 'open', due: day(2), timeEstimate: 60 },
		{ path: 'X.md', title: 'Reading', status: 'open', timeEntries: [{ startTime: new Date(Date.now() - 3 * 3600000).toISOString(), endTime: new Date(Date.now() - 60000).toISOString() }] },
	] });
	const el = openBase([{ path: 'A.md', fm: { due: day(2), status: 'open', title: 'Essay' } }, { path: 'X.md', fm: { status: 'open', title: 'Reading' } }]);
	assert.ok(tiles(el).includes(tileFor(60)), tiles(el).join(' '));
});

// Medium 4
test('M4 an open panel and base turn "spare" into "Overdue" when the due minute passes', async () => {
	const due = inMinutes(15);
	const { openSidebar, openBase } = await start({ tasks: [{ path: 'Call.md', title: 'Call', status: 'open', due, timeEstimate: 10 }] });
	const { el } = await openSidebar();
	const base = openBase([{ path: 'Call.md', fm: { due, status: 'open', title: 'Call' } }]);
	assert.ok(!texts(el).includes('Overdue'));
	timers.advance(16 * 60000);
	assert.ok(texts(el).includes('Overdue'), texts(el).join(' | '));
	assert.ok(texts(base).includes('Overdue'), texts(base).join(' | '));
});

// Part of 3
test('3 in a base listing only the dated top deadline, work two levels down is still counted', async () => {
	const { openBase } = await start({ tasks: [
		{ path: 'A.md', title: 'Move', status: 'open', due: day(3) },
		{ path: 'B.md', title: 'Pack', status: 'open', projects: ['[[A]]'] },
		{ path: 'C.md', title: 'Kitchen', status: 'open', projects: ['[[B]]'], timeEstimate: 120 },
	] });
	const el = openBase([{ path: 'A.md', fm: { due: day(3), status: 'open', title: 'Move' } }]);
	assert.ok(el.find('tcd-today').length === 1, texts(el).join(' | '));
	assert.ok(tiles(el).includes(tileFor(120)), tiles(el).join(' '));
	assert.ok(el.find('tcd-board-title').some(e => e.text === 'Pack'), texts(el).join(' | '));
});

// Part of 5
test('5 an undated waiting step can be chased in a base even when its deadline is not the nearest', async () => {
	const { openBase } = await start({ tasks: [
		{ path: 'P.md', title: 'Pay rent', status: 'open', due: day(1), timeEstimate: 30 },
		{ path: 'A.md', title: 'Move', status: 'open', due: day(3) },
		{ path: 'Van.md', title: 'Book a van', status: 'open', projects: ['[[A]]'], timeEstimate: 60 },
		{ path: 'Reply.md', title: 'Landlord reply', status: 'open', projects: ['[[A]]'], contexts: ['waiting'] },
	] });
	const el = openBase([
		{ path: 'P.md', fm: { due: day(1), status: 'open', title: 'Pay rent' } },
		{ path: 'A.md', fm: { due: day(3), status: 'open', title: 'Move' } },
	]);
	assert.ok(texts(el).includes('Landlord reply'), texts(el).join(' | '));
});

// Part of 8
test('8 a user file with the sample base\'s name is never opened after "Create"', async () => {
	Modal.opened.length = 0;
	Notice.shown.length = 0;
	const enBase = sampleFiles({ today: new Date(), lang: 'en', taskNotes: true }).find(f => f.path.endsWith('.base'))!;
	const mine = 'views:\n  - type: table\n';
	const { openSidebar, world } = await start({ files: new Map([[enBase.path, { content: mine }]]) });
	const { el } = await openSidebar();
	await flush();
	el.find('tcd-sample')[0].click();
	await flush();
	const modal = Modal.opened[0] as unknown as { onOpen(): void; contentEl: FakeEl };
	modal.onOpen();
	modal.contentEl.find('mod-cta')[0].click();
	await flush();
	assert.deepEqual(world.opened, []);
	assert.equal(world.files.get(enBase.path)!.content, mine);
	assert.ok(Notice.shown.some(n => n.includes(enBase.path.split('/').pop()!)), Notice.shown.join(' | '));
});

// Part of 9
test('9 two panels: each notice follows TaskNotes, not the last one drawn', async () => {
	const { openSidebar, openBlock, world } = await start({ tasknotes: 'missing' });
	const { el } = await openSidebar();
	assert.ok(texts(el).includes('Install TaskNotes'));
	world.tasknotes = 'off';
	openBlock();
	timers.advance(6_000);
	assert.ok(texts(el).includes('TaskNotes is off'), texts(el).join(' | '));
});

// Low 2
test('L2 the load meter test holds at any hour: work well past the hours a day, due in three days', async () => {
	const { openSidebar } = await start({ tasks: [{ path: 'X.md', title: 'Thesis', status: 'open', due: day(3), timeEstimate: 1500 }] });
	const { el } = await openSidebar();
	const meter = el.all().find(e => e.attrs.role === 'meter')!;
	assert.equal(meter.attrs['aria-valuenow'], meter.attrs['aria-valuemax']);
	assert.match(meter.attrs['aria-valuetext'], /needs/);
});
