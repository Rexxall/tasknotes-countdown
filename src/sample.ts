// Made-up sample notes, so an empty vault can see a countdown in one click. Pure, no Obsidian imports.
import { yamlText } from './core';
import type { Lang } from './i18n';

export const SAMPLE_FOLDER = 'Countdown sample';

export interface SampleFile {
	path: string;
	content: string;
}

export interface SampleOptions {
	today: Date;
	lang: Lang;
	/** TaskNotes is ready: tag the notes as tasks and add one deadline with two estimated steps. */
	taskNotes: boolean;
	/** TaskNotes identification and field names; defaults match a fresh TaskNotes. */
	taskTag?: string;
	taskProperty?: { name: string; value: string } | null;
	fields?: Partial<Record<'title' | 'status' | 'due' | 'scheduled' | 'projects' | 'timeEstimate', string>>;
	/** A tag from the sidebar filter, so the samples pass it. */
	filterTag?: string;
}

type Words = Record<Lang, string>;
const W = {
	move: { en: 'Move to a new flat', zh: '搬到新家', ja: '新居への引っ越し' },
	kitchen: { en: 'Pack the kitchen', zh: '打包厨房', ja: 'キッチンの荷造り' },
	address: { en: 'Change address online', zh: '网上改地址', ja: 'ネットで住所変更' },
	library: { en: 'Return library books', zh: '还图书馆的书', ja: '図書館の本を返す' },
	passport: { en: 'Renew passport', zh: '护照续期', ja: 'パスポート更新' },
	body: { en: 'Made-up sample from TaskNotes Countdown. When you are done, delete the notes marked sample: true.', zh: 'TaskNotes Countdown 生成的虚构示例。看完删掉标着 sample: true 的笔记即可。', ja: 'TaskNotes Countdown が作った架空のサンプルです。不要になったら sample: true の付いたノートを削除してください。' },
	base: { en: 'Countdown sample', zh: '倒计时示例', ja: 'カウントダウンのサンプル' },
} satisfies Record<string, Words>;

/** YYYY-MM-DD for today plus n days, in local time. */
export function dayFrom(today: Date, n: number): string {
	const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function key(raw: string | undefined, fallback: string): string {
	return raw?.trim() || fallback;
}

/** The sample notes and a Countdown base that shows only them. Dates move with today. */
export function sampleFiles(o: SampleOptions): SampleFile[] {
	const f = o.fields ?? {};
	const k = {
		title: key(f.title, 'title'), status: key(f.status, 'status'), due: key(f.due, 'due'),
		scheduled: key(f.scheduled, 'scheduled'), projects: key(f.projects, 'projects'), timeEstimate: key(f.timeEstimate, 'timeEstimate'),
	};
	const t = (w: Words) => w[o.lang];
	const day = (n: number) => dayFrom(o.today, n);
	const parent = t(W.move);
	const notes: Array<{ title: string; due: string; scheduled?: string; parent?: boolean; estimate?: number; deadline?: boolean }> = [
		{ title: parent, due: `${day(5)}T17:00`, scheduled: day(-14), deadline: true },
		{ title: t(W.library), due: day(9), deadline: true },
		{ title: t(W.passport), due: day(40), deadline: true },
	];
	if (o.taskNotes) {
		notes.push({ title: t(W.kitchen), due: day(2), parent: true, estimate: 180 });
		notes.push({ title: t(W.address), due: day(4), parent: true, estimate: 60 });
	}
	const files: SampleFile[] = notes.map(n => {
		const tags = o.taskNotes && !o.taskProperty ? [o.taskTag?.trim() || 'task'] : [];
		if (n.deadline && o.filterTag && !tags.includes(o.filterTag)) tags.push(o.filterTag);
		const fm = ['---', `${yamlText(k.title)}: ${JSON.stringify(n.title)}`, `${yamlText(k.status)}: open`, `${yamlText(k.due)}: ${n.due}`];
		if (n.scheduled) fm.push(`${yamlText(k.scheduled)}: ${n.scheduled}`);
		if (tags.length) fm.push('tags:', ...tags.map(x => `  - ${JSON.stringify(x)}`));
		if (o.taskNotes && o.taskProperty) fm.push(`${yamlText(key(o.taskProperty.name, 'type'))}: ${JSON.stringify(o.taskProperty.value || true)}`);
		if (n.parent) fm.push(`${yamlText(k.projects)}:`, `  - ${JSON.stringify(`[[${parent}]]`)}`);
		if (n.estimate) fm.push(`${yamlText(k.timeEstimate)}: ${n.estimate}`);
		fm.push('sample: true', '---', '', t(W.body), '');
		return { path: `${SAMPLE_FOLDER}/${fileName(n.title)}.md`, content: fm.join('\n') };
	});
	files.push({ path: `${SAMPLE_FOLDER}/${fileName(t(W.base))}.base`, content: sampleBase(t(W.base), k.due, k.status) });
	return files;
}

/** File names the sample base gets, in every interface language. */
export const SAMPLE_BASE_NAMES: readonly string[] = (['en', 'zh', 'ja'] as const).map(l => `${fileName(W.base[l])}.base`);

export function isSampleBaseName(name: string): boolean {
	return SAMPLE_BASE_NAMES.includes(name);
}

/** True for a base `sampleBase` wrote: limited to the sample folder and its notes, with the Countdown view. */
export function isSampleBase(content: string): boolean {
	// Quotes and spacing may change in YAML without changing the filter; the expressions themselves may not.
	const folder = new RegExp(`file\\.inFolder\\(\\\\?["']${SAMPLE_FOLDER.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\\\?["']\\)`);
	return folder.test(content) && /note\.sample\s*==\s*true/.test(content) && /^\s*- type:\s*["']?tasknotes-countdown["']?\s*$/m.test(content);
}

/** A base limited to the sample folder, with the Countdown view. */
export function sampleBase(viewName: string, due = 'due', status = 'status'): string {
	return [
		'filters:',
		'  and:',
		`    - ${JSON.stringify(`file.inFolder("${SAMPLE_FOLDER}")`)}`,
		'    - "note.sample == true"',
		'views:',
		'  - type: tasknotes-countdown',
		`    name: ${JSON.stringify(viewName)}`,
		'    order:',
		'      - file.name',
		`      - ${yamlText(`note.${due}`)}`,
		'    sort:',
		`      - property: ${yamlText(`note.${due}`)}`,
		'        direction: ASC',
		`    dateProperty: ${yamlText(`note.${due}`)}`,
		`    statusProperty: ${yamlText(`note.${status}`)}`,
		'',
	].join('\n');
}

/** Splits the samples into files to write and paths that already exist; existing files are never touched. */
export function planSampleWrites(files: SampleFile[], exists: (path: string) => boolean): { create: SampleFile[]; skipped: string[] } {
	const create: SampleFile[] = [], skipped: string[] = [];
	for (const file of files) {
		if (exists(file.path)) skipped.push(file.path);
		else create.push(file);
	}
	return { create, skipped };
}

function fileName(title: string): string {
	return title.replace(/[\\/:*?"<>|#^[\]]/g, '-');
}
