// What an open panel shows as time passes, against the obsidian stub.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { start, timers } from './harness';

afterEach(() => timers.reset());
const inMinutes = (m: number) => {
	const d = new Date(Date.now() + m * 60000);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** It follows a deadline later the same day. */
const crossesMidnight = (m: number) => new Date(Date.now() + m * 60000).getDate() !== new Date().getDate();

test('1 the hours on the nearest deadline count down in an open sidebar', async () => {
	if (crossesMidnight(210)) return;
	const { openSidebar } = await start({ tasks: [{ path: 'Call.md', title: 'Call', status: 'open', due: inMinutes(210) }] });
	const { el } = await openSidebar();
	const hours = () => el.find('tcd-hero-value')[0].text;
	assert.equal(hours(), '3');
	timers.advance(31 * 60000);
	assert.equal(hours(), '2');
});
