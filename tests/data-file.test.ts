// data.json that cannot be read: never written over unseen, and taken back once it is whole again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import TaskNotesCountdown from '../src/main';

const SAVED = JSON.stringify({ tags: 'exam', urgentDays: 9, look: 'journal' });

async function start(text: string | null, locked = false) {
	const files = new Map<string, string>(text === null ? [] : [['plug/data.json', text]]);
	Object.assign(globalThis, { window: { ...(globalThis as { window?: object }).window, setTimeout: (run: () => void) => setTimeout(run, 0) } });
	const app = { vault: { configDir: 'cfg', adapter: {
		exists: async (path: string) => files.has(path),
		readBinary: async (path: string) => {
			if (locked) throw new Error('EACCES');
			return new TextEncoder().encode(files.get(path)).buffer;
		},
		writeBinary: async (path: string, bytes: ArrayBuffer) => { files.set(path, new TextDecoder().decode(bytes)); },
	} } };
	const Plugin = TaskNotesCountdown as unknown as new (app: unknown, manifest: unknown) => TaskNotesCountdown;
	const plugin = new Plugin(app, { id: 'tasknotes-countdown', dir: 'plug' });
	plugin.loadData = async () => {
		const now = files.get('plug/data.json');
		if (now === undefined) return null;
		try { return locked ? undefined : JSON.parse(now) as unknown; } catch { return undefined; }
	};
	plugin.saveData = async data => { files.set('plug/data.json', JSON.stringify(data)); };
	Object.assign(plugin, { applyStatusBar: () => undefined, redraw: () => undefined });
	await plugin.loadSettings();
	return { plugin, files, copies: () => [...files].filter(([path]) => path.includes('unreadable')).map(([, kept]) => kept) };
}

test('a settings file that cannot be read is copied before the first save over it, once', async () => {
	const half = SAVED.slice(0, 20);
	const x = await start(half);
	assert.deepEqual([...x.files], [['plug/data.json', half]]);
	await x.plugin.saveSettings();
	await x.plugin.saveSettings();
	assert.deepEqual(x.copies(), [half]);
});

test('a settings file that can be neither read nor copied is left alone', async () => {
	const x = await start(SAVED, true);
	await x.plugin.saveSettings();
	assert.deepEqual([...x.files], [['plug/data.json', SAVED]]);
});

test('once the file is whole again its settings come back', async () => {
	const x = await start(SAVED.slice(0, 20));
	x.files.set('plug/data.json', SAVED);
	await x.plugin.saveSettings();
	assert.deepEqual([...x.files], [['plug/data.json', SAVED]]);
	assert.equal(x.plugin.settings.tags, 'exam');
	assert.equal(x.plugin.settings.urgentDays, 9);
});

test('a new install starts without a copy', async () => {
	const x = await start(null);
	await x.plugin.saveSettings();
	assert.deepEqual([...x.files.keys()], ['plug/data.json']);
});
