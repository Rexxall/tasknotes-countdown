// Runs the real plugin, sidebar and Bases view against the obsidian stub (tests/stubs/obsidian.ts).
import { FakeEl, TFile, TFolder, timers } from 'obsidian';
import TaskNotesCountdown from '../src/main';
import { CountdownSidebar, SIDEBAR_TYPE } from '../src/sidebar';
import { createBasesView } from '../src/bases-view';
import type { TaskDetail } from '../src/plan';

export { FakeEl, TFile, timers };

export interface World {
	/** TaskNotes: 'ready' with tasks, 'off' (installed, not running) or 'missing'. */
	tasknotes: 'ready' | 'off' | 'missing';
	tasks: TaskDetail[];
	files: Map<string, { content: string; frontmatter?: Record<string, unknown> }>;
	opened: string[];
	/** Notes opened by clicking a link in a panel. */
	followed: string[];
}

export function day(n: number, time?: string): string {
	const d = new Date();
	d.setDate(d.getDate() + n);
	const s = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	return time ? `${s}T${time}` : s;
}

export async function start(partial: Partial<World> = {}) {
	timers.reset();
	const world: World = { tasknotes: 'ready', tasks: [], files: new Map(), opened: [], followed: [], ...partial };
	const leaves: Array<{ app: unknown; view: unknown; type: string }> = [];
	const api = {
		apiVersion: 1,
		hasCapability: () => true,
		tasks: { list: async () => world.tasks },
		catalog: { statuses: () => [{ value: 'done', isCompleted: true }] },
		settings: { snapshot: () => ({}) },
		events: { on: () => ({}), off: () => undefined },
	};
	const fileOf = (path: string) => (world.files.has(path) ? new TFile(path) : null);
	const app = {
		plugins: {
			getPlugin: (id: string) => (id === 'tasknotes' && world.tasknotes === 'ready' ? { api } : null),
			get manifests() {
				return world.tasknotes === 'missing' ? {} : { tasknotes: {} };
			},
		},
		workspace: {
			onLayoutReady: (cb: () => void) => cb(),
			getLeavesOfType: (type: string) => leaves.filter(l => l.type === type),
			getRightLeaf: () => null,
			revealLeaf: async () => undefined,
			getLeaf: () => ({ openFile: async (f: TFile) => void world.opened.push(f.path) }),
			openLinkText: async (path: string) => void world.followed.push(path),
		},
		vault: {
			getFolderByPath: (path: string) => {
				const kids = [...world.files.keys()].filter(p => p.startsWith(`${path}/`) && !p.slice(path.length + 1).includes('/'));
				if (!kids.length) return null;
				const folder = new TFolder(path);
				folder.children = kids.map(p => new TFile(p));
				return folder;
			},
			getFileByPath: fileOf,
			getAbstractFileByPath: fileOf,
			cachedRead: async (f: TFile) => world.files.get(f.path)?.content ?? '',
			read: async (f: TFile) => world.files.get(f.path)?.content ?? '',
			create: async (path: string, content: string) => {
				world.files.set(path, { content });
				return new TFile(path);
			},
			createFolder: async () => undefined,
		},
		metadataCache: {
			getFirstLinkpathDest: (link: string) => {
				const hit = world.tasks.find(t => t.path === link || t.path === `${link}.md` || t.path.endsWith(`/${link}.md`));
				return hit ? { path: hit.path } : null;
			},
			getFileCache: (f: TFile) => ({ frontmatter: world.files.get(f.path)?.frontmatter }),
		},
	};
	const plugin = new TaskNotesCountdown(app as never, { id: 'tasknotes-countdown' } as never);
	await plugin.onload();
	await plugin.reload();
	const openSidebar = async () => {
		const leaf = { app, view: null as unknown as CountdownSidebar, type: SIDEBAR_TYPE };
		leaf.view = new CountdownSidebar(leaf as never, plugin);
		leaves.push(leaf);
		await leaf.view.onOpen();
		const close = async () => {
			leaves.splice(leaves.indexOf(leaf), 1);
			await leaf.view.onClose();
		};
		return { view: leaf.view, el: leaf.view.contentEl as unknown as FakeEl, close };
	};
	/** A Bases view over the given notes (path → frontmatter), as a base with a due-date filter would pass them. */
	const openBase = (entries: Array<{ path: string; fm: Record<string, unknown> }>, options: Record<string, unknown> = {}) => {
		const container = new FakeEl();
		container.attached = true;
		const view = createBasesView({ app } as never, container as never, plugin);
		const value = (v: unknown) => (v === undefined || v === null ? null : { toString: () => String(v) });
		(view as unknown as { config: unknown }).config = { get: (key: string) => options[key], getAsPropertyId: () => null };
		(view as unknown as { data: unknown }).data = {
			groupedData: [{
				hasKey: () => false,
				key: null,
				entries: entries.map(e => ({ file: new TFile(e.path), getValue: (prop: string) => value(e.fm[prop.replace(/^note\./, '')]) })),
			}],
		};
		view.onDataUpdated();
		return Object.assign(container, { view });
	};
	/** A `tasknotes-countdown` block in a note. */
	const openBlock = (source = '') => {
		const el = new FakeEl();
		el.attached = true;
		const children: Array<{ onload(): void; onunload(): void }> = [];
		(plugin as unknown as { blockProcessor: (s: string, e: FakeEl, c: unknown) => void }).blockProcessor(source, el, { addChild: (c: { onload(): void; onunload(): void }) => { children.push(c); c.onload(); } });
		return { el, close: () => { for (const c of children) c.onunload(); el.remove(); } };
	};
	return { world, app, plugin, openSidebar, openBase, openBlock };
}

/** Lets pending promises settle. */
export async function flush(): Promise<void> {
	for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
}
