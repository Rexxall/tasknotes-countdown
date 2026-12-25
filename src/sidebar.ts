import { ItemView, Keymap, setIcon, type WorkspaceLeaf } from 'obsidian';
import { parseTagList, pickHero } from './core';
import { redrawInto, renderEmpty, renderHero, renderSections, renderToday, type RenderOptions, type Section } from './render';
import { deadlineRoots, recentlyFinished } from './model';
import { access } from './tasknotes';
import type { Strings } from './i18n';
import type TaskNotesCountdown from './main';

export const SIDEBAR_TYPE = 'tasknotes-countdown-sidebar';

/** "Next deadlines": the soonest open TaskNotes deadlines, how much is left, who you are waiting on. Read-only. */
export class CountdownSidebar extends ItemView {
	private body: HTMLElement | null = null;
	private fig: HTMLElement | null = null;

	constructor(leaf: WorkspaceLeaf, private plugin: TaskNotesCountdown) {
		super(leaf);
	}

	getViewType(): string {
		return SIDEBAR_TYPE;
	}

	getDisplayText(): string {
		return this.plugin.strings().t('sidebarTitle');
	}

	getIcon(): string {
		return 'hourglass';
	}

	async onOpen(): Promise<void> {
		const root = this.contentEl;
		root.empty();
		root.addClass('ap', 'ap-view', 'tcd', 'tcd-sidebar');
		const head = root.createDiv({ cls: 'ap-head tcd-head' });
		const headMain = head.createDiv({ cls: 'ap-head-main' });
		this.fig = headMain.createDiv({ cls: 'ap-fig' });
		headMain.createEl('h2', { cls: 'ap-title', text: this.getDisplayText() });
		const open = head.createDiv({ cls: 'ap-head-actions' }).createEl('button', { cls: 'clickable-icon tcd-open-base', attr: { 'aria-label': this.plugin.strings().t('openBase') } });
		setIcon(open, 'table-2');
		open.addEventListener('click', () => void this.plugin.openCountdownBase());
		this.body = root.createDiv({ cls: 'tcd-body' });
		if (this.plugin.index.loaded) this.render();
		else await this.plugin.reload();
	}

	async onClose(): Promise<void> {
		if (this.body) this.plugin.forgetNotice(this.body);
		this.body = null;
		this.contentEl.empty();
	}

	render(): void {
		const body = this.body;
		if (!body) return;
		const strings = this.plugin.strings();
		this.plugin.applyLook(this.contentEl);
		const found = access(this.app);
		if (found.state !== 'ready') {
			body.empty();
			this.plugin.renderNotReady(body, found.state, true);
			return;
		}
		if (!this.plugin.index.loaded) {
			body.empty();
			return;
		}
		redrawInto(body, to => this.draw(to, strings));
	}

	private draw(body: HTMLElement, strings: Strings): void {
		const now = new Date();
		const tags = parseTagList(this.plugin.settings.tags);
		const { main, waiting } = this.plugin.upcoming(now, tags);
		const items = main.slice(0, this.plugin.settings.limit);
		this.fig?.setText(`FIG. TNC · ${String(main.length).padStart(2, '0')}`);
		const finished = recentlyFinished(this.plugin.index, { now, completed: this.plugin.completed(), tags, days: 3 });
		if (items.length === 0 && waiting.length === 0 && finished.length === 0) {
			const empty = renderEmpty(body, 'hourglass', strings.t('emptyTitle'), strings.t(tags.length ? 'emptyFiltered' : 'emptyText'));
			if (!tags.length) this.sampleButton(empty);
			return;
		}
		const o: RenderOptions = { strings, now, open: (path, evt) => void this.app.workspace.openLinkText(path, '', Keymap.isModEvent(evt)) };
		// Today first: it plans across every deadline, not only the ones that fit the list. Waiting steps are its chase rows.
		const today = this.plugin.today(main, now, deadlineRoots(this.plugin.index, { tags, now, completed: this.plugin.completed() }));
		const shown = renderToday(body, today, waiting, o);
		const boarded = shown !== null;
		const hero = pickHero(items);
		if (hero) renderHero(body, hero, o, () => void this.plugin.share(hero), shown ?? undefined);
		const rest = items.filter(i => i !== hero);
		const sections: Section[] = [
			{ label: strings.band('overdue'), items: rest.filter(i => i.countdown.band === 'overdue') },
			{ label: strings.t('waitingSection'), items: boarded ? waiting.slice(3) : waiting },
			{ label: strings.t(hero ? 'after' : 'sidebarTitle'), items: rest.filter(i => i.countdown.band !== 'overdue') },
			{ label: strings.t('justFinished'), items: finished },
		];
		renderSections(body, sections.filter(x => x.items.length > 0), o);
		// The list stops at the setting's limit; say how many more there are and where they all are.
		const hidden = main.length - items.length;
		if (hidden > 0) {
			const more = body.createEl('button', { cls: 'tcd-list-more', text: `${strings.moreJobs(hidden)} · ${strings.t('openBase')}` });
			more.addEventListener('click', () => void this.plugin.openCountdownBase());
		}
	}

	/** One way out of an empty panel: made-up dated notes after a confirm, or the ones already made. */
	private sampleButton(parent: HTMLElement): void {
		this.plugin.sampleButton(parent, true);
	}
}
