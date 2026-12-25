import { setIcon } from 'obsidian';
import type { CountdownItem, Tone } from './core';
import type { Plan } from './plan';
import { finishDay, loadMeter, showsToday, visibleJobs, type TodayPlan } from './today';
import type { Strings } from './i18n';

export interface Section {
	label: string;
	items: CountdownItem[];
}

export interface RenderOptions {
	strings: Strings;
	now: Date;
	open: (path: string, evt: MouseEvent | KeyboardEvent) => void;
}

const TONE_CLASS: Record<Tone, string> = { normal: '', warn: 'is-warn', danger: 'is-danger', done: 'is-done' };

/** The soonest deadline, large. `shown`: notes Today above already lists, left out of the card's steps. */
export function renderHero(parent: HTMLElement, item: CountdownItem, o: RenderOptions, share?: () => void, shown: ReadonlySet<string> = new Set()): HTMLElement {
	const s = o.strings;
	const card = parent.createDiv({ cls: ['ap-card', 'tcd-hero', TONE_CLASS[item.countdown.tone]].filter(Boolean) });
	if (share) {
		const btn = card.createEl('button', { cls: 'clickable-icon tcd-share', attr: { 'aria-label': s.t('share') } });
		setIcon(btn, 'share');
		btn.addEventListener('click', share);
	}
	// The top half opens the deadline; the steps below open their own notes.
	const main = card.createDiv({ cls: 'tcd-hero-main' });
	link(main, item, o, s.t('nextUp'));
	main.createDiv({ cls: 'tcd-hero-title', text: item.title });
	const count = main.createDiv({ cls: 'tcd-hero-count' });
	const { value, unit } = s.hero(item.countdown);
	count.createSpan({ cls: ['tcd-hero-value', 'ap-num', /^\d+$/.test(value) ? 'ap-sig-num' : 'is-word'], text: value });
	if (unit) count.createSpan({ cls: 'tcd-hero-unit', text: unit });
	main.createDiv({ cls: 'tcd-hero-date', text: `${s.t('due')} ${s.date(item.due.at, item.due.hasTime, o.now)}` });
	if (typeof item.elapsed === 'number') {
		const time = main.createDiv({ cls: 'tcd-time' });
		const bar = time.createDiv({ cls: 'tcd-time-bar', attr: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(item.elapsed * 100)) } });
		bar.createDiv({ cls: 'tcd-time-fill' }).setCssProps({ '--tcd-elapsed': `${(item.elapsed * 100).toFixed(1)}%` });
		time.createDiv({ cls: 'tcd-time-label ap-num', text: s.elapsed(item.elapsed) });
	}
	if (item.plan) renderPlan(card, item.plan, o, shown);
	return card;
}

/** "Can I make it?": work left and pace, then the open steps with when each must start. */
function renderPlan(card: HTMLElement, plan: Plan, o: RenderOptions, shown: ReadonlySet<string>): void {
	const s = o.strings;
	const pace = s.pace(plan);
	if (pace.length) {
		const line = card.createDiv({ cls: ['tcd-pace', plan.tight ? 'is-tight' : ''].filter(Boolean) });
		if (plan.tight) line.createSpan({ cls: 'tcd-tight', text: s.t('tight') });
		line.createSpan({ text: pace.join(' · ') });
	}
	// Steps Today already shows are not repeated; the rest (no estimate, waiting, beyond Today's rows) stay here.
	const allOpen = plan.steps.filter(st => st.state !== 'done' && !shown.has(st.path));
	const open = allOpen.slice(0, 5);
	if (open.length === 0) return;
	const list = card.createDiv({ cls: 'tcd-steps' });
	for (const st of open) {
		const row = list.createDiv({ cls: ['tcd-step', `is-${st.state}`] });
		row.createSpan({ cls: 'tcd-step-dot' });
		row.createSpan({ cls: 'tcd-step-title', text: st.title });
		row.createSpan({ cls: 'tcd-step-when ap-num', text: s.step(st, o.now) });
		row.setAttrs({ role: 'link', tabindex: '0', 'aria-label': `${st.title}, ${s.step(st, o.now)}` });
		const go = (evt: MouseEvent | KeyboardEvent) => o.open(st.path, evt);
		row.addEventListener('click', go);
		row.addEventListener('keydown', evt => {
			if (evt.key === 'Enter' || evt.key === ' ') {
				evt.preventDefault();
				go(evt);
			}
		});
	}
	if (allOpen.length > open.length) list.createDiv({ cls: 'tcd-steps-more', text: s.more(allOpen.length - open.length) });
}

export function renderSections(parent: HTMLElement, sections: Section[], o: RenderOptions): void {
	for (const section of sections) {
		const wrap = parent.createDiv({ cls: 'ap-section tcd-section' });
		if (section.label) {
			const head = wrap.createDiv({ cls: 'ap-section-title tcd-section-title' });
			head.createSpan({ text: section.label });
			head.createSpan({ cls: 'tcd-count ap-num', text: String(section.items.length) });
		}
		const group = wrap.createDiv({ cls: 'ap-group' });
		for (const item of section.items) renderRow(group, item, o);
	}
}

function renderRow(group: HTMLElement, item: CountdownItem, o: RenderOptions): void {
	const s = o.strings;
	const tone = item.countdown.tone;
	const row = group.createDiv({ cls: ['ap-row', 'is-link', 'tcd-row', TONE_CLASS[tone]].filter(Boolean) });
	link(row, item, o);
	const main = row.createDiv({ cls: 'ap-row-main' });
	main.createDiv({ cls: 'ap-row-title tcd-row-title', text: item.title });
	const desc = [s.date(item.due.at, item.due.hasTime, o.now)];
	if (item.waitingDays !== undefined) desc.push(s.waiting(item.waitingDays));
	if (item.parentTitle) desc.push(item.parentTitle);
	if (item.plan) {
		const steps = s.stepsShort(item.plan);
		if (steps) desc.push(steps);
	}
	main.createDiv({ cls: 'ap-row-desc', text: desc.join(' · ') });
	const pill = row.createSpan({ cls: ['ap-pill', 'tcd-pill', 'ap-num', TONE_CLASS[tone]].filter(Boolean) });
	if (tone === 'done') {
		setIcon(pill.createSpan({ cls: 'tcd-pill-icon' }), 'check');
		pill.createSpan({ text: typeof item.finishedEarly === 'number' ? s.finished(item.finishedEarly) : s.t('done') });
	} else {
		pill.setText(s.pill(item.countdown));
	}
}

/** Click, Enter or Space opens the task note; Cmd/Ctrl-click opens it in a new tab. */
function link(el: HTMLElement, item: CountdownItem, o: RenderOptions, prefix = ''): void {
	el.setAttrs({ role: 'link', tabindex: '0', 'aria-label': `${prefix ? `${prefix}: ` : ''}${item.title}, ${item.countdown.tone === 'done' ? (typeof item.finishedEarly === 'number' ? o.strings.finished(item.finishedEarly) : o.strings.t('done')) : o.strings.pill(item.countdown)}`, 'data-path': item.path });
	el.addEventListener('click', evt => o.open(item.path, evt));
	el.addEventListener('keydown', evt => {
		if (evt.key === 'Enter' || evt.key === ' ') {
			evt.preventDefault();
			o.open(item.path, evt);
		}
	});
}

/**
 * Draws a panel aside and puts in only the blocks that came out different, so a redraw by the clock leaves
 * the rest of the panel, its scroll position and its focus alone.
 */
export function redrawInto(parent: HTMLElement, draw: (to: HTMLElement) => void): void {
	const fresh = createDiv();
	draw(fresh);
	const next = Array.from(fresh.children), old = Array.from(parent.children);
	next.forEach((el, i) => {
		if (i >= old.length) parent.appendChild(el);
		else if (!old[i].isEqualNode(el)) old[i].replaceWith(el);
	});
	for (const el of old.slice(next.length)) el.remove();
}

export function renderEmpty(parent: HTMLElement, icon: string, title: string, text: string): HTMLElement {
	const empty = parent.createDiv({ cls: 'ap-empty tcd-empty' });
	setIcon(empty.createDiv({ cls: 'tcd-empty-icon' }), icon);
	empty.createDiv({ cls: 'ap-empty-title', text: title });
	empty.createDiv({ cls: 'ap-empty-text', text });
	return empty;
}

/**
 * Today, as a departure board: one row per piece of work, earliest finish first. The tile on the
 * left is the time it gets today; the right column says whether it is on time or how much it is short.
 * The first three waiting tasks follow as "chase" rows. Nothing is drawn, and null returned, until some
 * work you can do now has an estimate. Otherwise returns the paths of the notes it lists.
 */
export function renderToday(parent: HTMLElement, plan: TodayPlan, waiting: CountdownItem[], o: RenderOptions, limit = 5): Set<string> | null {
	const s = o.strings;
	if (!showsToday(plan)) return null;
	const shown = new Set<string>();
	const rows = visibleJobs(plan, limit);
	const over = plan.need > plan.capacity || plan.late > 0;
	const wrap = parent.createDiv({ cls: ['ap-section', 'tcd-section', 'tcd-today', over ? 'is-over' : ''].filter(Boolean) });
	const head = wrap.createDiv({ cls: 'ap-section-title tcd-section-title tcd-today-head' });
	head.createSpan({ text: s.t('todayTitle') });

	const load = wrap.createDiv({ cls: 'tcd-load' });
	const meter = loadMeter(plan);
	const line = s.need(plan.need, plan.capacity, plan.late);
	const bar = load.createDiv({ cls: 'tcd-load-bar', attr: { role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(meter.max), 'aria-valuenow': String(meter.value), 'aria-valuetext': line, 'aria-label': s.t('todayTitle') } });
	bar.createDiv({ cls: 'tcd-load-fill' }).setCssProps({ '--tcd-load': `${(meter.ratio * 100).toFixed(1)}%` });
	load.createDiv({ cls: 'tcd-load-label', text: line });

	const group = wrap.createDiv({ cls: 'ap-group tcd-board' });
	for (const job of rows) {
		const late = job.slack < 0;
		shown.add(job.path);
		const row = group.createDiv({ cls: ['tcd-board-row', job.today > 0 ? 'is-now' : '', late ? 'is-late' : ''].filter(Boolean) });
		// No time today because something else comes first: say what.
		const after = job.today === 0 && job.waitsFor ? s.after(job.waitsFor) : '';
		boardLink(row, job.path, [s.todayRow(job.title, job.today, job.slack, s.shortDate(finishDay(job), o.now), job.overdue), after].filter(Boolean).join(', '), o);
		// No time today: the tile names the day it should be done by, so a row in Today never reads "Later".
		row.createSpan({ cls: 'tcd-flap ap-num', text: job.today > 0 ? s.flap(job.today) : s.flapDay(finishDay(job), o.now), attr: { 'aria-hidden': 'true' } });
		const main = row.createDiv({ cls: 'tcd-board-main' });
		main.createDiv({ cls: 'tcd-board-title', text: job.title });
		const sub = [job.parentTitle ?? (job.unsplit ? s.t('unsplit') : ''), after].filter(Boolean).join(' · ');
		if (sub) main.createDiv({ cls: 'tcd-board-sub', text: sub });
		row.createSpan({ cls: 'tcd-board-status ap-num', text: job.overdue ? s.t('overdue') : s.slack(job.slack) });
	}
	for (const item of waiting.slice(0, 3)) {
		shown.add(item.path);
		const row = group.createDiv({ cls: 'tcd-board-row is-chase' });
		const status = s.waiting(item.waitingDays);
		boardLink(row, item.path, `${s.t('chase')}: ${item.title}, ${status}`, o);
		row.createSpan({ cls: 'tcd-flap', text: s.t('chase'), attr: { 'aria-hidden': 'true' } });
		const main = row.createDiv({ cls: 'tcd-board-main' });
		main.createDiv({ cls: 'tcd-board-title', text: item.title });
		if (item.parentTitle) main.createDiv({ cls: 'tcd-board-sub', text: item.parentTitle });
		row.createSpan({ cls: 'tcd-board-status ap-num', text: status });
	}
	const notes: string[] = [];
	const hidden = plan.jobs.length - rows.length;
	if (hidden > 0) notes.push(s.moreJobs(hidden));
	if (plan.unestimated > 0) notes.push(s.unestimated(plan.unestimated));
	if (notes.length) wrap.createDiv({ cls: 'tcd-today-foot', text: notes.join(' · ') });
	return shown;
}

function boardLink(el: HTMLElement, path: string, label: string, o: RenderOptions): void {
	el.setAttrs({ role: 'link', tabindex: '0', 'aria-label': label, 'data-path': path });
	el.addEventListener('click', evt => o.open(path, evt));
	el.addEventListener('keydown', evt => {
		if (evt.key === 'Enter' || evt.key === ' ') {
			evt.preventDefault();
			o.open(path, evt);
		}
	});
}
