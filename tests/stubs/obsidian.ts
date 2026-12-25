// Just enough of Obsidian to run the plugin, its sidebar and its Bases view in Node: a tiny DOM, fake
// timers and a fake vault. Only the test runner uses it (esbuild alias), never the plugin build.
/* eslint-disable */

type Opts = string | { cls?: string | string[]; text?: string; attr?: Record<string, string> } | undefined;

export class FakeEl {
	tag: string;
	cls = new Set<string>();
	attrs: Record<string, string> = {};
	text = '';
	children: FakeEl[] = [];
	parent: FakeEl | null = null;
	/** A root (a view's content element) is attached until it is detached. */
	attached = false;
	listeners: Record<string, Array<(e: unknown) => void>> = {};
	constructor(tag = 'div') {
		this.tag = tag;
	}
	get isConnected(): boolean {
		return this.parent ? this.parent.isConnected : this.attached;
	}
	private make(tag: string, o: Opts): FakeEl {
		const el = new FakeEl(tag);
		const opts = typeof o === 'string' ? { cls: o } : o ?? {};
		const cls = Array.isArray(opts.cls) ? opts.cls : opts.cls ? opts.cls.split(/\s+/) : [];
		for (const c of cls) if (c) el.cls.add(c);
		if (opts.text !== undefined) el.text = opts.text;
		if (opts.attr) Object.assign(el.attrs, opts.attr);
		el.parent = this;
		this.children.push(el);
		return el;
	}
	createDiv(o?: Opts): FakeEl { return this.make('div', o); }
	createSpan(o?: Opts): FakeEl { return this.make('span', o); }
	createEl(tag: string, o?: Opts): FakeEl { return this.make(tag, o); }
	empty(): void {
		for (const c of this.children) c.parent = null;
		this.children = [];
		this.text = '';
	}
	remove(): void {
		if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this);
		this.parent = null;
		this.attached = false;
	}
	appendChild(el: FakeEl): void {
		el.remove();
		el.parent = this;
		this.children.push(el);
	}
	replaceWith(el: FakeEl): void {
		const parent = this.parent!;
		el.remove();
		parent.children = parent.children.map(c => (c === this ? el : c));
		el.parent = parent;
		this.parent = null;
	}
	isEqualNode(o: FakeEl): boolean {
		return this.tag === o.tag && this.text === o.text && [...this.cls].join(' ') === [...o.cls].join(' ') && JSON.stringify(this.attrs) === JSON.stringify(o.attrs)
			&& this.children.length === o.children.length && this.children.every((c, i) => c.isEqualNode(o.children[i]));
	}
	setText(t: string): void { this.text = t; }
	addClass(...c: string[]): void { for (const x of c) this.cls.add(x); }
	removeClass(...c: string[]): void { for (const x of c) this.cls.delete(x); }
	toggleClass(c: string, on: boolean): void { if (on) this.cls.add(c); else this.cls.delete(c); }
	hasClass(c: string): boolean { return this.cls.has(c); }
	setAttr(k: string, v: string): void { this.attrs[k] = String(v); }
	setAttrs(o: Record<string, string>): void { for (const [k, v] of Object.entries(o)) this.attrs[k] = String(v); }
	getAttr(k: string): string | undefined { return this.attrs[k]; }
	setCssProps(o: Record<string, string>): void { this.attrs.style = JSON.stringify(o); }
	addEventListener(type: string, fn: (e: unknown) => void): void { (this.listeners[type] ??= []).push(fn); }
	click(): void { for (const fn of this.listeners.click ?? []) fn({ metaKey: false, ctrlKey: false }); }
	focus(): void {}
	/** Every element below, depth first. */
	all(): FakeEl[] {
		return this.children.flatMap(c => [c, ...c.all()]);
	}
	find(cls: string): FakeEl[] {
		return this.all().filter(e => e.cls.has(cls));
	}
	get textContent(): string {
		return [this.text, ...this.children.map(c => c.textContent)].filter(Boolean).join(' ');
	}
}

// A fixed clock: `new Date()` and `Date.now()` read it, and timers.advance() moves it. TNC_CLOCK=HH:MM
// picks the time of day (default 09:00 on Fri 11 Dec 2026), so the suite can be run at any hour.
const RealDate = Date;
const [clockH, clockM] = (process.env.TNC_CLOCK ?? '09:00').split(':').map(Number);
const START = new RealDate(2026, 11, 11, clockH, clockM).getTime();
let clock = START;
class FakeDate extends RealDate {
	constructor(...args: unknown[]) {
		if (args.length === 0) super(clock);
		else super(...(args as [number]));
	}
	static now(): number {
		return clock;
	}
}
(globalThis as any).Date = FakeDate;

/** Fake window timers: nothing runs until advance(). Counts every interval callback. */
export const timers = {
	now: 0,
	next: 1,
	calls: 0,
	list: new Map<number, { fn: () => void; ms: number; at: number; repeat: boolean }>(),
	reset(): void {
		clock = START;
		this.now = 0;
		this.calls = 0;
		this.list.clear();
	},
	advance(ms: number): void {
		const end = this.now + ms;
		for (;;) {
			let soonest: [number, { fn: () => void; ms: number; at: number; repeat: boolean }] | null = null;
			for (const e of this.list) if (e[1].at <= end && (!soonest || e[1].at < soonest[1].at)) soonest = e;
			if (!soonest) break;
			const [id, t] = soonest;
			clock += t.at - this.now;
			this.now = t.at;
			if (t.repeat) {
				t.at += t.ms;
				this.calls++;
			} else this.list.delete(id);
			t.fn();
		}
		clock += end - this.now;
		this.now = end;
	},
	active(): number {
		return [...this.list.values()].filter(t => t.repeat).length;
	},
};

(globalThis as any).createDiv = () => new FakeEl();

(globalThis as any).window = {
	setInterval: (fn: () => void, ms: number) => {
		const id = timers.next++;
		timers.list.set(id, { fn, ms, at: timers.now + ms, repeat: true });
		return id;
	},
	clearInterval: (id: number) => void timers.list.delete(id),
	setTimeout: (fn: () => void, ms: number) => {
		const id = timers.next++;
		timers.list.set(id, { fn, ms, at: timers.now + ms, repeat: false });
		return id;
	},
	clearTimeout: (id: number) => void timers.list.delete(id),
	open: () => null,
};

export class TFile {
	basename: string;
	extension: string;
	name: string;
	constructor(public path: string) {
		this.name = path.split('/').pop()!;
		const dot = this.name.lastIndexOf('.');
		this.basename = dot < 0 ? this.name : this.name.slice(0, dot);
		this.extension = dot < 0 ? '' : this.name.slice(dot + 1);
	}
}
export class TFolder {
	children: Array<TFile | TFolder> = [];
	constructor(public path: string) {}
}

class Component {
	private cleanups: Array<() => void> = [];
	registerInterval(id: number): number { return id; }
	register(fn: () => void): void { this.cleanups.push(fn); }
	registerEvent(): void {}
	addChild<T>(c: T): T { return c; }
	unload(): void { for (const fn of this.cleanups) fn(); }
}

export class Plugin extends Component {
	statusItems: FakeEl[] = [];
	data: unknown = null;
	constructor(public app: any, public manifest: any) { super(); }
	registerBasesView(): boolean { return true; }
	registerView(): void {}
	blockProcessor: ((source: string, el: FakeEl, ctx: { addChild(c: { onload(): void }): void }) => void) | null = null;
	registerMarkdownCodeBlockProcessor(_: string, fn: Plugin['blockProcessor']): void {
		this.blockProcessor = fn;
	}
	addRibbonIcon(): FakeEl { return new FakeEl(); }
	addCommand(): void {}
	addSettingTab(): void {}
	addStatusBarItem(): FakeEl {
		const el = new FakeEl();
		el.attached = true;
		this.statusItems.push(el);
		return el;
	}
	async loadData(): Promise<unknown> { return this.data; }
	async saveData(d: unknown): Promise<void> { this.data = d; }
}

export class ItemView extends Component {
	app: any;
	contentEl = new FakeEl();
	constructor(public leaf: any) {
		super();
		this.app = leaf.app;
		this.contentEl.attached = true;
	}
}

export class BasesView extends Component {
	app: any;
	data: any;
	config: any;
	constructor(controller: any) {
		super();
		this.app = controller.app;
	}
}

export class MarkdownRenderChild extends Component {
	constructor(public containerEl: FakeEl) { super(); }
	onload(): void {}
	onunload(): void {}
}
export class Modal {
	contentEl = new FakeEl();
	modalEl = new FakeEl();
	static opened: Modal[] = [];
	constructor(public app: any) {}
	open(): void { Modal.opened.push(this); }
	close(): void {}
}
export class Notice {
	static shown: string[] = [];
	constructor(msg: string) { Notice.shown.push(msg); }
}
export class PluginSettingTab {
	containerEl = new FakeEl();
	constructor(public app: any, public plugin: any) {}
}
export class Setting {
	constructor(_: unknown) {}
}
export const Keymap = { isModEvent: () => false };
export const Platform = { isMacOS: true };
export const apiVersion = '1.13.0';
export function setIcon(): void {}
export function getLanguage(): string { return 'en'; }
export function normalizePath(p: string): string { return p.replace(/\/+/g, '/').replace(/^\/|\/$/g, ''); }
export function debounce<T extends (...a: any[]) => unknown>(fn: T): T { return fn; }
