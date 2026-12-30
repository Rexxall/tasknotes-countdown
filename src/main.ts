import { MarkdownRenderChild, Modal, Notice, Platform, Plugin, PluginSettingTab, Setting, TFile, apiVersion, debounce, getLanguage, normalizePath, type App, type EventRef, type SettingDefinitionItem } from 'obsidian';
import type { CountdownBasesView } from './bases-view';
import { VIEW_TYPE, createBasesView, viewOptions } from './bases-view';
import { localDay, readDataFile, setAside } from './dataFile';
import { countdownBase, isDone, nextTurn, parseBlock, parseDue, parseTagList, taskFilter } from './core';
import { Strings, langFrom } from './i18n';
import { TaskIndex, arrange, minutesWorkedToday, deadlineRoots, sidebarItems, type Arranged } from './model';
import { hasRunningTimer, type PlanOptions } from './plan';
import { redrawInto, renderEmpty, renderSections } from './render';
import { planToday, type TodayPlan } from './today';
import { SAMPLE_FOLDER, isSampleBase, isSampleBaseName, planSampleWrites, sampleFiles } from './sample';
import { drawCard } from './share';
import type { CountdownItem } from './core';
import { CountdownSidebar, SIDEBAR_TYPE } from './sidebar';
import { TASK_EVENTS, access, completedStatuses, settingsSnapshot, tasknotesVersion, viewsFolder, type Access, type TaskNotesApi } from './tasknotes';
import { REPO, feedbackUrl, platformName } from './feedback';

export interface Settings {
	tags: string;
	limit: number;
	urgentDays: number;
	hoursPerDay: number;
	bufferDays: number;
	waitingMarker: string;
	statusBar: boolean;
	/** Count a deadline's own estimate when it is larger than its steps' estimates together. */
	largerEstimate: boolean;
	/** The big countdown number in a high-contrast serif italic. */
	serifNumbers: boolean;
	/** Look of the panels: the standard one, or the journal look (paper, serif title, figure number). */
	look: 'standard' | 'journal';
}

type SettingKey = keyof Settings;

/** Tag names, so not sentence-cased. */
const EXAMPLE_TAGS = ['exam', 'application'].join(', ');
const DEFAULT_WAITING = ['waiting'].join('');

export const DEFAULT_SETTINGS: Settings = { tags: '', limit: 6, urgentDays: 3, hoursPerDay: 3, bufferDays: 1, waitingMarker: DEFAULT_WAITING, statusBar: true, largerEstimate: false, serifNumbers: false, look: 'standard' };

export const BLOCK = 'tasknotes-countdown';

export default class TaskNotesCountdown extends Plugin {
	settings: Settings = { ...DEFAULT_SETTINGS };
	readonly index = new TaskIndex(this.app);
	readonly basesViews = new Set<CountdownBasesView>();
	private blocks = new Set<CountdownBlock>();
	/** data.json is there but could not be read: the defaults in memory must not replace it unseen. */
	private dataUnreadable = false;
	private statusEl: HTMLElement | null = null;
	private connectedTo: TaskNotesApi | null = null;
	private refs: Array<{ ref: EventRef; off: (ref: EventRef) => void }> = [];
	private refreshSoon = debounce(() => void this.reload(), 250, true);
	/** Runs only while a panel says TaskNotes is not there, so turning it on shows up within seconds. */
	private watchTimer: number | null = null;
	/** Panels showing the "TaskNotes is not there" notice, each with the state its notice describes. */
	private notices = new Map<HTMLElement, Access['state']>();
	/** One timeout for the next moment a panel would read differently by the clock alone. */
	private wakeTimer: number | null = null;
	private wakeAtMs = Infinity;
	/** The arranged list, worked out once per redraw for every panel and the status bar. */
	private pass: Map<string, Arranged & { options: PlanOptions }> | null = null;

	// Startup stays light: settings and registrations. Tasks are read once TaskNotes is ready.
	async onload(): Promise<void> {
		await this.loadSettings();

		if (typeof this.registerBasesView === 'function') {
			this.registerBasesView(VIEW_TYPE, {
				name: this.strings().t('viewName'),
				icon: 'hourglass',
				factory: (controller, containerEl) => createBasesView(controller, containerEl, this),
				options: viewOptions(this),
			});
		}

		this.registerView(SIDEBAR_TYPE, leaf => new CountdownSidebar(leaf, this));
		this.registerMarkdownCodeBlockProcessor(BLOCK, (source, el, ctx) => ctx.addChild(new CountdownBlock(el, this, source)));
		this.addRibbonIcon('hourglass', this.strings().t('sidebarTitle'), () => void this.openSidebar());
		this.addCommand({ id: 'open-next-deadlines', name: this.strings().t('cmdOpen'), callback: () => void this.openSidebar() });
		this.addCommand({ id: 'open-countdown-base', name: this.strings().t('cmdBase'), callback: () => void this.openCountdownBase() });
		this.addCommand({ id: 'create-sample-tasks', name: this.strings().t('cmdSample'), callback: () => this.offerSampleTasks() });
		this.addCommand({
			id: 'share-next-deadline',
			name: this.strings().t('cmdShare'),
			checkCallback: checking => {
				const next = this.index.loaded ? this.upcoming(new Date()).main.find(i => i.countdown.band !== 'overdue') : undefined;
				if (!next) return false;
				if (!checking) void this.share(next);
				return true;
			},
		});
		this.addSettingTab(new CountdownSettingTab(this.app, this));
		this.applyStatusBar();

		this.app.workspace.onLayoutReady(() => {
			const found = access(this.app);
			if (found.state === 'ready') this.connect(found.api);
			else this.redraw();
		});
		// Once a minute: reconnect if TaskNotes was turned off and on, and redraw when the day changes or a
		// timer is running (its minutes come off the work left and today's hours).
		let day = new Date().toDateString();
		this.registerInterval(window.setInterval(() => {
			const found = access(this.app);
			if (found.state === 'ready' && found.api !== this.connectedTo) this.connect(found.api);
			const today = new Date().toDateString();
			if (today !== day || (this.index.loaded && this.index.tasks.some(hasRunningTimer))) {
				day = today;
				this.redraw();
			}
		}, 60_000));
	}

	onunload(): void {
		if (this.wakeTimer !== null) window.clearTimeout(this.wakeTimer);
		this.stopWatching();
		this.disconnect();
	}

	/**
	 * A panel is showing "TaskNotes is not there": look again every two seconds until it is, while that
	 * panel is open. A change from not installed to installed but off redraws the notice.
	 */
	watchForTaskNotes(): void {
		if (this.watchTimer !== null) return;
		this.watchTimer = window.setInterval(() => {
			if (!this.pruneNotices()) return;
			const found = access(this.app);
			if (found.state === 'ready') {
				this.stopWatching();
				this.connect(found.api);
			} else if ([...this.notices.values()].some(shown => shown !== found.state)) {
				this.redraw();
			}
		}, 2000);
		this.registerInterval(this.watchTimer);
	}

	/** A panel closed: it no longer needs the check. */
	forgetNotice(el: HTMLElement): void {
		this.notices.delete(el);
		this.pruneNotices();
	}

	/** Drops notices no longer on screen; stops the check when none is left. False when stopped. */
	private pruneNotices(): boolean {
		for (const el of [...this.notices.keys()]) if (!el.isConnected) this.notices.delete(el);
		if (this.notices.size > 0) return true;
		this.stopWatching();
		return false;
	}

	private stopWatching(): void {
		if (this.watchTimer === null) return;
		window.clearInterval(this.watchTimer);
		this.watchTimer = null;
	}

	/** What a panel shows when TaskNotes is missing, off or too old, with the one button that fixes it. */
	renderNotReady(parent: HTMLElement, state: Exclude<Access['state'], 'ready'>, withSample: boolean): void {
		const s = this.strings();
		this.notices.set(parent, state);
		this.watchForTaskNotes();
		const title = state === 'missing' ? 'missingTitle' : state === 'off' ? 'offTitle' : 'oldTitle';
		const text = state === 'missing' ? 'missingText' : state === 'off' ? 'offText' : 'oldText';
		const empty = renderEmpty(parent, 'plug-zap', s.t(title), s.t(text));
		const actions = empty.createDiv({ cls: 'tcd-empty-actions' });
		const fix = actions.createEl('button', { cls: 'mod-cta', text: s.t(state === 'missing' ? 'installTaskNotes' : 'openPlugins') });
		fix.addEventListener('click', () => {
			if (state === 'missing') window.open('obsidian://show-plugin?id=tasknotes');
			else this.openCommunityPlugins();
		});
		if (withSample) this.sampleButton(actions, false);
	}

	/**
	 * The sample countdown "Try it with sample tasks" wrote, by its file name, while a sample note is left.
	 * Any other .base in the folder is the user's own. Content is checked by `sampleBase`.
	 */
	private sampleBaseCandidate(): TFile | null {
		const folder = this.app.vault.getFolderByPath(SAMPLE_FOLDER);
		if (!folder) return null;
		const files = folder.children.filter((f): f is TFile => f instanceof TFile);
		const hasNotes = files.some(f => f.extension === 'md' && isSampleNote(this.app.metadataCache.getFileCache(f)?.frontmatter));
		return hasNotes ? files.find(f => f.extension === 'base' && isSampleBaseName(f.name)) ?? null : null;
	}

	/** The sample countdown, if it is still there and still the one this plugin wrote. */
	async sampleBase(): Promise<TFile | null> {
		const file = this.sampleBaseCandidate();
		return file && isSampleBase(await this.app.vault.cachedRead(file)) ? file : null;
	}

	/** "Try it with sample tasks", or, once the samples exist, a button that opens them instead of asking again. */
	sampleButton(parent: HTMLElement, cta: boolean): HTMLButtonElement {
		const s = this.strings();
		const btn = parent.createEl('button', { cls: [cta ? 'mod-cta' : '', 'tcd-sample'].filter(Boolean), text: s.t(this.sampleBaseCandidate() ? 'sampleOpen' : 'sampleTry') });
		// The name says it is the sample; its content confirms it a moment later.
		void this.sampleBase().then(file => btn.setText(s.t(file ? 'sampleOpen' : 'sampleTry')));
		btn.addEventListener('click', () => {
			void this.sampleBase().then(file => {
				if (file) void this.app.workspace.getLeaf(false).openFile(file);
				else this.offerSampleTasks();
			});
		});
		return btn;
	}

	private openCommunityPlugins(): void {
		const setting = (this.app as unknown as { setting?: { open(): void; openTabById(id: string): unknown } }).setting;
		if (!setting) return;
		setting.open();
		setting.openTabById('community-plugins');
	}

	/** Today across every listed deadline: what to work on first and which deadline will not fit. `o`: the options the cards were planned with. */
	today(main: CountdownItem[], o: PlanOptions): TodayPlan {
		const plan = planToday(main, o);
		this.wakeAt(plan.nextChange);
		return plan;
	}

	strings(): Strings {
		return new Strings(langFrom(getLanguage()));
	}

	/** Subscribes once to the TaskNotes events that can change a deadline. */
	connect(api: TaskNotesApi): void {
		if (this.connectedTo === api) return;
		this.notices.clear();
		this.stopWatching();
		this.disconnect();
		this.connectedTo = api;
		for (const name of TASK_EVENTS) this.refs.push({ ref: api.events.on(name, () => this.refreshSoon()), off: r => api.events.off(r) });
		const life = api.hasCapability('lifecycle.events') ? api.lifecycle : undefined;
		if (life) {
			for (const name of ['settings.changed', 'cache.rebuilt', 'unloading']) {
				this.refs.push({ ref: life.on(name, () => {
					if (name === 'unloading') this.disconnect();
					this.refreshSoon();
				}), off: r => life.off(r) });
			}
			void life.ready().then(() => this.refreshSoon());
		} else {
			this.refreshSoon();
		}
	}

	private disconnect(): void {
		for (const { ref, off } of this.refs) off(ref);
		this.refs = [];
		this.connectedTo = null;
	}

	/** Reads TaskNotes' tasks once, then redraws every view from that one read. */
	async reload(): Promise<void> {
		const found = access(this.app);
		if (found.state === 'ready') {
			this.connect(found.api);
			this.index.set((await found.api.tasks.list()));
		} else {
			this.index.set([]);
			this.index.loaded = false;
		}
		this.redraw();
	}

	redraw(): void {
		this.pass = new Map();
		try {
			this.drawAll();
		} finally {
			this.pass = null;
		}
	}

	private drawAll(): void {
		for (const leaf of this.app.workspace.getLeavesOfType(SIDEBAR_TYPE)) {
			if (leaf.view instanceof CountdownSidebar) leaf.view.render();
		}
		for (const view of this.basesViews) view.onDataUpdated();
		for (const block of this.blocks) block.render();
		this.updateStatusBar();
		this.wakeForDueTimes();
	}

	/**
	 * Redraws once at `at` (or at the earliest of several asks). A single timeout, set again by the redraw it
	 * causes; nothing polls.
	 */
	wakeAt(at: Date | null): void {
		if (!at) return;
		// A moment that went by while drawing counts too: the panel already shows the old reading.
		const ms = at.getTime();
		if (ms - Date.now() > 24 * 3600000 || ms >= this.wakeAtMs) return;
		if (this.wakeTimer !== null) window.clearTimeout(this.wakeTimer);
		this.wakeAtMs = ms;
		this.wakeTimer = window.setTimeout(() => {
			this.wakeTimer = null;
			this.wakeAtMs = Infinity;
			this.redraw();
		}, Math.max(0, ms - Date.now()) + 500);
	}

	/** The next moment an open task with a due time reads differently: its hours count down, then it turns overdue. */
	private wakeForDueTimes(): void {
		if (!this.index.loaded) return;
		const now = new Date();
		const completed = this.completed();
		let next = Infinity;
		for (const t of this.index.tasks) {
			if (t.archived || isDone(t.status, completed)) continue;
			const due = parseDue(t.due);
			next = Math.min(next, (due && nextTurn(due, now)) ?? Infinity);
		}
		if (next < Infinity) this.wakeAt(new Date(next));
	}

	completed(): string[] {
		const found = access(this.app);
		return completedStatuses(found.state === 'ready' ? found.api : null);
	}

	archiveTag(): string {
		const found = access(this.app);
		const mapping = settingsSnapshot(found.state === 'ready' ? found.api : null)?.fieldMapping as Record<string, unknown> | undefined;
		return typeof mapping?.archiveTag === 'string' ? mapping.archiveTag : 'archived';
	}

	/** `roots`: the deadlines in view, done or not; time tracked on them and their steps today is already spent. */
	planOptions(now: Date, roots: Iterable<string>): PlanOptions {
		const found = access(this.app);
		const snapshot = settingsSnapshot(found.state === 'ready' ? found.api : null);
		const def = snapshot?.defaultTaskStatus;
		return {
			now,
			minutesPerDay: Math.max(15, Math.round(this.settings.hoursPerDay * 60)),
			bufferDays: Math.max(0, this.settings.bufferDays),
			completed: this.completed(),
			defaultStatus: typeof def === 'string' && def ? def : 'open',
			waitingMarker: this.settings.waitingMarker,
			largerEstimate: this.settings.largerEstimate,
			workedToday: this.index.loaded ? minutesWorkedToday(this.index, roots, now) : 0,
		};
	}

	/** What the sidebar, the status bar and note blocks show. */
	upcoming(now: Date, tags = parseTagList(this.settings.tags)): Arranged & { options: PlanOptions } {
		const key = tags.join(',');
		const known = this.pass?.get(key);
		if (known) return known;
		const items = sidebarItems(this.index, { now, urgentDays: this.settings.urgentDays, completed: this.completed(), tags });
		const options = this.planOptions(now, deadlineRoots(this.index, { tags, now, completed: this.completed() }));
		const out = { ...arrange(items, this.index, options, this.settings.urgentDays), options };
		this.pass?.set(key, out);
		return out;
	}

	/** Signature layer: serif numbers and the optional journal look, as classes on a panel's root. */
	applyLook(el: HTMLElement): void {
		el.toggleClass('ap-signed', this.settings.serifNumbers);
		el.toggleClass('ap-look-journal', this.settings.look === 'journal');
	}

	private applyStatusBar(): void {
		if (this.settings.statusBar && !this.statusEl) {
			this.statusEl = this.addStatusBarItem();
			this.statusEl.addClass('tcd-status', 'mod-clickable');
			this.statusEl.setAttr('aria-label', this.strings().t('statusBarLabel'));
			this.statusEl.addEventListener('click', () => void this.openSidebar());
		} else if (!this.settings.statusBar && this.statusEl) {
			this.statusEl.remove();
			this.statusEl = null;
		}
		this.updateStatusBar();
	}

	/** "TOEFL · 12 days": the nearest open deadline, visible without opening anything. */
	private updateStatusBar(): void {
		const el = this.statusEl;
		if (!el) return;
		const next = this.index.loaded ? this.upcoming(new Date()).main.find(i => i.countdown.band !== 'overdue') : undefined;
		if (!next) {
			el.empty();
			el.toggleClass('is-hidden', true);
			return;
		}
		el.toggleClass('is-hidden', false);
		el.empty();
		el.createSpan({ cls: 'tcd-status-title', text: next.title });
		el.createSpan({ cls: ['tcd-status-left', next.countdown.tone === 'warn' ? 'is-warn' : ''].filter(Boolean), text: this.strings().pill(next.countdown) });
	}

	async openSidebar(): Promise<void> {
		const { workspace } = this.app;
		let leaf = workspace.getLeavesOfType(SIDEBAR_TYPE)[0];
		if (!leaf) {
			const right = workspace.getRightLeaf(false);
			if (!right) return;
			await right.setViewState({ type: SIDEBAR_TYPE, active: true });
			leaf = right;
		}
		await workspace.revealLeaf(leaf);
	}

	/** Opens Countdown.base next to TaskNotes' own views, creating it the first time. Never touches task notes. */
	async openCountdownBase(): Promise<void> {
		const found = access(this.app);
		const snapshot = settingsSnapshot(found.state === 'ready' ? found.api : null);
		const folder = normalizePath(viewsFolder(snapshot));
		const path = normalizePath(`${folder}/Countdown.base`);
		let file = this.app.vault.getFileByPath(path);
		if (!file) {
			if (!this.app.vault.getFolderByPath(folder)) await this.app.vault.createFolder(folder);
			const mapping = snapshot?.fieldMapping as Record<string, unknown> | undefined;
			const due = typeof mapping?.due === 'string' ? mapping.due : 'due';
			const status = typeof mapping?.status === 'string' ? mapping.status : 'status';
			file = await this.app.vault.create(path, countdownBase(taskFilter(snapshot), this.strings().t('viewName'), due, status));
		}
		if (file instanceof TFile) await this.app.workspace.getLeaf(false).openFile(file);
	}

	/** Asks once, then writes made-up dated notes into the sample folder and opens their countdown. */
	offerSampleTasks(): void {
		const s = this.strings();
		new ConfirmModal(this.app, s.t('sampleAsk'), s.t('sampleCreate'), s.t('cancel'), () => void this.createSampleTasks()).open();
	}

	/** Never overwrites: a sample whose path exists is skipped. */
	async createSampleTasks(): Promise<void> {
		const s = this.strings();
		const found = access(this.app);
		const api = found.state === 'ready' ? found.api : null;
		const snapshot = settingsSnapshot(api);
		const mapping = (snapshot?.fieldMapping ?? {}) as Record<string, unknown>;
		const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
		const byProperty = snapshot?.taskIdentificationMethod === 'property' && typeof snapshot.taskPropertyName === 'string' && snapshot.taskPropertyName.trim();
		const files = sampleFiles({
			today: new Date(),
			lang: s.lang,
			taskNotes: !!api,
			taskTag: str(snapshot?.taskTag),
			taskProperty: byProperty ? { name: String(snapshot.taskPropertyName), value: str(snapshot.taskPropertyValue) ?? '' } : null,
			fields: { title: str(mapping.title), status: str(mapping.status), due: str(mapping.due), scheduled: str(mapping.scheduled), projects: str(mapping.projects), timeEstimate: str(mapping.timeEstimate) },
			filterTag: parseTagList(this.settings.tags)[0],
		});
		const { vault } = this.app;
		const { create } = planSampleWrites(files, path => vault.getAbstractFileByPath(normalizePath(path)) !== null);
		if (create.length && !vault.getFolderByPath(SAMPLE_FOLDER)) await vault.createFolder(SAMPLE_FOLDER);
		for (const file of create) await vault.create(normalizePath(file.path), file.content);
		new Notice(create.length ? `${s.t('sampleMade')} ${SAMPLE_FOLDER}/` : s.t('sampleThere'));
		// Panels showing "Try it with sample tasks" switch to opening the samples.
		this.redraw();

		const base = files.find(f => f.path.endsWith('.base'));
		let baseFile = base ? vault.getFileByPath(normalizePath(base.path)) : null;
		// A file of the user's that happens to have the sample base's name was skipped above; never open it as the sample.
		if (baseFile && !isSampleBase(await vault.cachedRead(baseFile))) {
			new Notice(`${s.t('sampleNameTaken')} ${baseFile.path}`);
			baseFile = null;
		}
		const internal = (this.app as unknown as { internalPlugins?: { getPluginById(id: string): { enabled?: boolean } | null } }).internalPlugins;
		if (internal?.getPluginById('bases')?.enabled === false) new Notice(s.t('sampleBases'));
		else if (baseFile) await this.app.workspace.getLeaf(false).openFile(baseFile);
		if (api) {
			// TaskNotes indexes new notes on its own schedule; read again once it has had a moment.
			for (const ms of [600, 2000]) window.setTimeout(() => this.refreshSoon(), ms);
			await this.openSidebar();
		}
	}

	/** Draws the deadline as a 3:4 image. Copies it when the clipboard takes images; otherwise saves it as an attachment. */
	async share(item: CountdownItem): Promise<void> {
		const s = this.strings();
		const now = new Date();
		const blob = await drawCard(item, s, now);
		try {
			await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
			new Notice(s.t('copied'));
			return;
		} catch {
			// Mobile and some desktops refuse images on the clipboard; fall through to a file.
		}
		const name = `countdown-${item.title.replace(/[\\/:*?"<>|#^[\]]/g, '-').slice(0, 40)}-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.png`;
		const path = await this.app.fileManager.getAvailablePathForAttachment(name);
		await this.app.vault.createBinary(path, await blob.arrayBuffer());
		new Notice(`${s.t('saved')} ${path}`);
	}

	registerBlock(block: CountdownBlock, on: boolean): void {
		if (on) this.blocks.add(block);
		else this.blocks.delete(block);
	}

	async loadSettings(): Promise<void> {
		const read = await readDataFile(() => this.loadData(), false);
		this.dataUnreadable = read.state === 'unreadable';
		if (this.dataUnreadable) new Notice(this.strings().t('dataUnreadable'), 10_000);
		this.useSettings(read.state === 'ok' ? read.data : null);
	}

	private useSettings(raw: Partial<Settings> | null): void {
		this.settings = { ...DEFAULT_SETTINGS, ...(raw ?? {}) };
		if (this.settings.look !== 'journal') this.settings.look = 'standard';
	}

	/** Copies an unreadable data.json aside before the first save over it. Returns false when nothing may be saved. */
	private async mayOverwrite(): Promise<boolean> {
		const { vault } = this.app;
		const s = this.strings();
		const found = await setAside(vault.adapter, this.manifest.dir ?? `${vault.configDir}/plugins/${this.manifest.id}`, localDay());
		if (found.state === 'unreadable') {
			new Notice(s.t('dataNotSaved'), 10_000);
			return false;
		}
		this.dataUnreadable = false;
		if (found.state === 'ok') {
			// Whole again, for example once a sync has finished: what was saved comes back instead of being written over.
			this.useSettings(found.data);
			new Notice(s.t('dataBack'), 10_000);
			return false;
		}
		if (found.state === 'aside' && found.backup) new Notice(`${s.t('dataCopied')} ${found.backup}`, 10_000);
		return true;
	}

	async saveSettings(): Promise<void> {
		if (!this.dataUnreadable || await this.mayOverwrite()) await this.saveData(this.settings);
		this.applyStatusBar();
		this.redraw();
	}
}

class ConfirmModal extends Modal {
	constructor(app: App, private text: string, private yes: string, private no: string, private onYes: () => void) {
		super(app);
	}

	onOpen(): void {
		this.modalEl.addClass('ap', 'ap-modal', 'tcd');
		this.contentEl.createEl('p', { text: this.text });
		const foot = this.contentEl.createDiv({ cls: 'ap-modal-foot' });
		foot.createEl('button', { text: this.no }).addEventListener('click', () => this.close());
		const ok = foot.createEl('button', { cls: 'mod-cta', text: this.yes });
		ok.addEventListener('click', () => {
			this.close();
			this.onYes();
		});
		window.setTimeout(() => ok.focus(), 0);
	}

	onClose(): void {
		this.contentEl.empty();
	}
}

class CountdownBlock extends MarkdownRenderChild {
	private opts: { limit: number | null; tags: string[] | null };

	constructor(el: HTMLElement, private plugin: TaskNotesCountdown, source: string) {
		super(el);
		this.opts = parseBlock(source);
	}

	onload(): void {
		this.plugin.registerBlock(this, true);
		this.render();
	}

	onunload(): void {
		this.plugin.registerBlock(this, false);
		this.plugin.forgetNotice(this.containerEl);
	}

	render(): void {
		const el = this.containerEl;
		el.addClass('ap', 'tcd', 'tcd-block');
		this.plugin.applyLook(el);
		const strings = this.plugin.strings();
		if (!this.plugin.index.loaded) {
			el.empty();
			const found = access(this.plugin.app);
			if (found.state !== 'ready') this.plugin.renderNotReady(el, found.state, false);
			return;
		}
		const now = new Date();
		const { main } = this.plugin.upcoming(now, this.opts.tags ?? parseTagList(this.plugin.settings.tags));
		const items = main.slice(0, this.opts.limit ?? 3);
		if (items.length === 0) {
			redrawInto(el, to => to.createDiv({ cls: 'tcd-block-empty', text: strings.t('emptyTitle') }));
			return;
		}
		redrawInto(el, to => renderSections(to, [{ label: '', items }], { strings, now, open: (path, evt) => void this.plugin.app.workspace.openLinkText(path, '', evt.metaKey || evt.ctrlKey) }));
	}
}

function isSampleNote(fm: Record<string, unknown> | undefined): boolean {
	return fm?.sample === true || fm?.sample === 'true';
}

function validWhole(v: number, min: number, max: number): boolean {
	return Number.isInteger(v) && v >= min && v <= max;
}

class CountdownSettingTab extends PluginSettingTab {
	constructor(app: App, private plugin: TaskNotesCountdown) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem<SettingKey>[] {
		const s = this.plugin.strings();
		return [
			{
				type: 'group',
				heading: s.t('settingsCard'),
				items: [
					{ name: s.t('setTags'), desc: s.t('setTagsDesc'), aliases: ['exam', 'application', 'filter'], control: { type: 'text', key: 'tags', placeholder: EXAMPLE_TAGS } },
					{ name: s.t('setLimit'), control: { type: 'number', key: 'limit', min: 1, max: 20, step: 1, validate: v => (validWhole(v, 1, 20) ? undefined : s.t('wholeNumber')) } },
					{ name: s.t('setUrgent'), desc: s.t('setUrgentDesc'), control: { type: 'number', key: 'urgentDays', min: 0, max: 60, step: 1, validate: v => (validWhole(v, 0, 60) ? undefined : s.t('wholeNumber')) } },
					{ name: s.t('setStatusBar'), control: { type: 'toggle', key: 'statusBar' } },
					{ name: s.t('setSerif'), aliases: ['font', 'Didot'], control: { type: 'toggle', key: 'serifNumbers' } },
					{ name: s.t('setLook'), aliases: ['appearance', 'journal'], control: { type: 'dropdown', key: 'look', options: { standard: s.t('lookStandard'), journal: s.t('lookJournal') } } },
				],
			},
			{
				type: 'group',
				heading: s.t('settingsPlan'),
				items: [
					{ name: s.t('setHours'), desc: s.t('setHoursDesc'), control: { type: 'number', key: 'hoursPerDay', min: 0.5, max: 16, step: 0.5, validate: v => (v >= 0.5 && v <= 16 ? undefined : s.t('hoursRange')) } },
					{ name: s.t('setBuffer'), desc: s.t('setBufferDesc'), control: { type: 'number', key: 'bufferDays', min: 0, max: 30, step: 1, validate: v => (validWhole(v, 0, 30) ? undefined : s.t('wholeNumber')) } },
					{ name: s.t('setWaiting'), desc: s.t('setWaitingDesc'), aliases: ['recommender', 'blocked'], control: { type: 'text', key: 'waitingMarker', placeholder: DEFAULT_WAITING } },
					{ name: s.t('setLarger'), desc: s.t('setLargerDesc'), aliases: ['estimate', 'subtasks'], control: { type: 'toggle', key: 'largerEstimate' } },
				],
			},
			{
				type: 'group',
				heading: s.t('settingsHelp'),
				items: [
					{ name: s.t('reportProblem'), desc: s.t('reportProblemDesc'), aliases: ['bug', 'issue', 'feedback'], action: () => this.openReport() },
				],
			},
		];
	}

	/** Opens GitHub's bug form in the browser. Only the versions and OS name go into the link. */
	private openReport(): void {
		window.open(feedbackUrl(REPO, {
			pluginVersion: this.plugin.manifest.version,
			obsidianVersion: apiVersion,
			tasknotesVersion: tasknotesVersion(this.app),
			os: platformName(Platform),
		}));
	}

	getControlValue(key: string): unknown {
		return this.plugin.settings[key as SettingKey];
	}

	async setControlValue(key: string, value: unknown): Promise<void> {
		const st = this.plugin.settings;
		const k = key as SettingKey;
		if (k === 'tags' || k === 'waitingMarker') st[k] = typeof value === 'string' ? value : '';
		else if (k === 'statusBar' || k === 'serifNumbers' || k === 'largerEstimate') st[k] = value === true;
		else if (k === 'look') st.look = value === 'journal' ? 'journal' : 'standard';
		else if (typeof value === 'number' && Number.isFinite(value)) st[k] = value;
		await this.plugin.saveSettings();
	}

	/** Fallback for Obsidian versions before 1.13. */
	display(): void {
		const { containerEl } = this;
		containerEl.empty();
		const s = this.plugin.strings();
		const st = this.plugin.settings;
		const save = () => void this.plugin.saveSettings();
		new Setting(containerEl).setName(s.t('settingsCard')).setHeading();
		new Setting(containerEl).setName(s.t('setTags')).setDesc(s.t('setTagsDesc')).addText(t => t.setPlaceholder(EXAMPLE_TAGS).setValue(st.tags).onChange(v => {
			st.tags = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setLimit')).addSlider(sl => sl.setLimits(1, 20, 1).setValue(st.limit).onChange(v => {
			st.limit = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setUrgent')).setDesc(s.t('setUrgentDesc')).addSlider(sl => sl.setLimits(0, 60, 1).setValue(st.urgentDays).onChange(v => {
			st.urgentDays = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setStatusBar')).addToggle(t => t.setValue(st.statusBar).onChange(v => {
			st.statusBar = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setSerif')).addToggle(t => t.setValue(st.serifNumbers).onChange(v => {
			st.serifNumbers = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setLook')).addDropdown(d => d.addOptions({ standard: s.t('lookStandard'), journal: s.t('lookJournal') }).setValue(st.look).onChange(v => {
			st.look = v === 'journal' ? 'journal' : 'standard';
			save();
		}));
		new Setting(containerEl).setName(s.t('settingsPlan')).setHeading();
		new Setting(containerEl).setName(s.t('setHours')).setDesc(s.t('setHoursDesc')).addSlider(sl => sl.setLimits(0.5, 16, 0.5).setValue(st.hoursPerDay).onChange(v => {
			st.hoursPerDay = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setBuffer')).setDesc(s.t('setBufferDesc')).addSlider(sl => sl.setLimits(0, 30, 1).setValue(st.bufferDays).onChange(v => {
			st.bufferDays = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setWaiting')).setDesc(s.t('setWaitingDesc')).addText(t => t.setPlaceholder(DEFAULT_WAITING).setValue(st.waitingMarker).onChange(v => {
			st.waitingMarker = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('setLarger')).setDesc(s.t('setLargerDesc')).addToggle(t => t.setValue(st.largerEstimate).onChange(v => {
			st.largerEstimate = v;
			save();
		}));
		new Setting(containerEl).setName(s.t('settingsHelp')).setHeading();
		new Setting(containerEl).setName(s.t('reportProblem')).setDesc(s.t('reportProblemDesc')).addButton(b => b.setButtonText(s.t('reportProblem')).onClick(() => this.openReport()));
	}
}
