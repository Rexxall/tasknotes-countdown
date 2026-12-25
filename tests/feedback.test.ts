import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { REPO, feedbackUrl, platformName } from '../src/feedback';
import { Strings } from '../src/i18n';
import { tasknotesVersion } from '../src/tasknotes';

test('the report link opens the bug form with only the versions and OS name filled in', () => {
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

const form = readFileSync('.github/ISSUE_TEMPLATE/bug.yml', 'utf8');

test('the bug form accepts a blank TaskNotes version for Bases users', () => {
	const version = tasknotesVersion({ plugins: { manifests: {} } } as never);
	const url = new URL(feedbackUrl(REPO, { pluginVersion: '0.5.1', obsidianVersion: '1.13.2', tasknotesVersion: version, os: 'macOS' }));
	assert.equal(url.searchParams.get('tasknotes-version'), '');
	const field = form.split('  - type: ').find(block => block.includes('id: tasknotes-version'));
	assert.ok(field);
	assert.doesNotMatch(field, /required:\s*true/);
});

test('report instructions describe the OS name and conditional TaskNotes version', () => {
	assert.equal(platformName({ isMacOS: true }), 'macOS');
	for (const [lang, file, name, installed] of [
		['en', 'README.md', /operating system name/i, /if installed/i],
		['zh', 'README_zh.md', /操作系统名称/, /已安装/],
		['ja', 'README.ja.md', /OS 名/, /インストール/],
	] as const) {
		const strings = new Strings(lang);
		const lines = readFileSync(file, 'utf8').split('\n').filter(line => line.includes(strings.t('reportProblem')));
		assert.equal(lines.length, 2, file);
		for (const text of [strings.t('reportProblemDesc'), ...lines]) {
			assert.match(text, name);
			assert.match(text, installed);
		}
	}
});

test('the bug form includes Japanese guidance and a privacy reminder', () => {
	assert.match(form, /^name: .*不具合/m);
	assert.match(form, /value: .*タスク.*個人情報/);
	const descriptions = form.match(/^\s*description: .+$/gm) ?? [];
	assert.equal(descriptions.length, 8);
	for (const line of descriptions) assert.match(line, /[ぁ-んァ-ン]/);
});
