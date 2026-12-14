import test from 'node:test';
import assert from 'node:assert/strict';
import { REPO, feedbackUrl, platformName } from '../src/feedback';
import { tasknotesVersion } from '../src/tasknotes';

test('the report link opens the bug form with only the four versions filled in', () => {
	const url = new URL(feedbackUrl(REPO, { pluginVersion: '0.5.1', obsidianVersion: '1.13.2', tasknotesVersion: '4.1.0', os: 'macOS' }));
	assert.equal(url.origin + url.pathname, 'https://github.com/Rexxall/tasknotes-countdown/issues/new');
	assert.deepEqual(Object.fromEntries(url.searchParams), {
		template: 'bug.yml', 'plugin-version': '0.5.1', 'obsidian-version': '1.13.2', 'tasknotes-version': '4.1.0', os: 'macOS',
	});
});

test('the TaskNotes version comes from its manifest, empty when it is not installed', () => {
	const app = (manifests?: Record<string, unknown>) => ({ plugins: { getPlugin: () => null, manifests } }) as never;
	assert.equal(tasknotesVersion(app({ tasknotes: { version: '4.1.0' } })), '4.1.0');
	assert.equal(tasknotesVersion(app({})), '');
	assert.equal(tasknotesVersion(app(undefined)), '');
	assert.equal(tasknotesVersion({} as never), '');
});

test('the platform name prefers the mobile app over the desktop system', () => {
	assert.equal(platformName({ isMacOS: true, isIosApp: true }), 'iOS');
	assert.equal(platformName({ isAndroidApp: true, isLinux: true }), 'Android');
	assert.equal(platformName({ isWin: true }), 'Windows');
	assert.equal(platformName({}), '');
});
