import type { Band, Countdown } from './core';
import type { Plan, Step } from './plan';
import type { Job, TodayPlan } from './today';

export type Lang = 'en' | 'zh' | 'ja';

/** Follows Settings → General → Language: Chinese, Japanese, otherwise English. */
export function langFrom(code: string): Lang {
	const c = code.toLowerCase();
	return c.startsWith('zh') ? 'zh' : c.startsWith('ja') ? 'ja' : 'en';
}

type Text = Record<Lang, string>;
const T = {
	viewName: { en: 'Countdown', zh: '倒计时', ja: 'カウントダウン' },
	sidebarTitle: { en: 'Next deadlines', zh: '最近截止', ja: '次の締め切り' },
	nextUp: { en: 'Next up', zh: '下一件', ja: '次はこれ' },
	after: { en: 'After that', zh: '接下来', ja: 'その次' },
	today: { en: 'Today', zh: '今天', ja: '今日' },
	tomorrow: { en: 'Tomorrow', zh: '明天', ja: '明日' },
	overdue: { en: 'Overdue', zh: '已过期', ja: '期限切れ' },
	done: { en: 'Done', zh: '已完成', ja: '完了' },
	due: { en: 'Due', zh: '截止', ja: '締め切り' },
	emptyTitle: { en: 'Nothing due', zh: '没有待截止的任务', ja: '締め切りのあるタスクはありません' },
	emptyText: { en: 'Give a task a due date and it shows up here.', zh: '给任务填上截止日，就会出现在这里。', ja: 'タスクに締め切り日を入れると、ここに表示されます。' },
	emptyFiltered: { en: 'No open task with these tags has a due date. Change the tags in settings.', zh: '带这些标签的未完成任务都没有截止日。可以在设置里换标签。', ja: 'このタグの未完了タスクに締め切りがありません。設定でタグを変えられます。' },
	offTitle: { en: 'TaskNotes is off', zh: 'TaskNotes 未启用', ja: 'TaskNotes が無効です' },
	offText: { en: 'Turn on TaskNotes in community plugins to see your deadlines here.', zh: '在第三方插件里启用 TaskNotes，截止日就会出现在这里。', ja: 'コミュニティプラグインで TaskNotes を有効にすると、ここに締め切りが表示されます。' },
	oldTitle: { en: 'TaskNotes needs an update', zh: 'TaskNotes 需要更新', ja: 'TaskNotes の更新が必要です' },
	oldText: { en: 'This view reads tasks through the API of TaskNotes 4 or later. Update TaskNotes, then reopen this panel.', zh: '这个面板通过 TaskNotes 4 或更新版本的接口读取任务。请更新 TaskNotes 后重新打开。', ja: 'このパネルは TaskNotes 4 以降の API でタスクを読みます。TaskNotes を更新してから開き直してください。' },
	openBase: { en: 'Open countdown base', zh: '打开倒计时视图', ja: 'カウントダウンのベースを開く' },
	cmdOpen: { en: 'Open next deadlines', zh: '打开最近截止', ja: '次の締め切りを開く' },
	cmdBase: { en: 'Create or open countdown base', zh: '新建或打开倒计时视图', ja: 'カウントダウンのベースを作成または開く' },
	optDate: { en: 'Date property', zh: '日期属性', ja: '日付プロパティ' },
	optStatus: { en: 'Status property', zh: '状态属性', ja: 'ステータスプロパティ' },
	optUrgent: { en: 'Highlight within days', zh: '几天内标为紧急', ja: '何日前から強調' },
	optDone: { en: 'Show completed', zh: '显示已完成', ja: '完了済みを表示' },
	setTags: { en: 'Only these tags', zh: '只看这些标签', ja: 'このタグだけ' },
	setTagsDesc: { en: 'For the sidebar card. Separate with commas, for example exam, application. Leave empty for every task.', zh: '用于侧栏卡片。用逗号分隔，例如 exam, application。留空则显示全部任务。', ja: 'サイドバー用。カンマ区切り、例：exam, application。空欄ならすべてのタスク。' },
	setLimit: { en: 'Tasks in the sidebar', zh: '侧栏显示几件', ja: 'サイドバーの件数' },
	setUrgent: { en: 'Highlight within days', zh: '几天内标为紧急', ja: '何日前から強調' },
	setUrgentDesc: { en: 'Deadlines this close turn orange. Bases views have their own setting.', zh: '离截止这么近的显示为橙色。Bases 视图在视图选项里单独设置。', ja: 'この日数以内はオレンジで表示。Bases ビューはビューの設定で個別に変えられます。' },
	hoursRange: { en: 'Enter a number of hours from 0.5 to 16.', zh: '请输入 0.5 到 16 之间的小时数。', ja: '0.5〜16 の時間数を入力してください。' },
	wholeNumber: { en: 'Enter a whole number from 0 to 60.', zh: '请输入 0 到 60 的整数。', ja: '0〜60 の整数を入力してください。' },
	justFinished: { en: 'Just finished', zh: '刚完成', ja: '最近完了' },
	share: { en: 'Share as image', zh: '生成分享图', ja: '画像で共有' },
	copied: { en: 'Image copied.', zh: '图片已复制。', ja: '画像をコピーしました。' },
	saved: { en: 'Image saved to', zh: '图片已存到', ja: '画像を保存しました：' },
	dataUnreadable: { en: 'TaskNotes Countdown could not read its settings file (data.json) and runs on the default settings. A copy is kept before anything is saved over it.', zh: '读不出 TaskNotes Countdown 的设置文件（data.json），暂时用默认设置。覆盖它之前会先留一份副本。', ja: 'TaskNotes Countdown の設定ファイル（data.json）を読み込めないため、初期設定で動いています。上書きする前にコピーを残します。' },
	dataNotSaved: { en: 'Not saved: the settings file (data.json) can be neither read nor copied.', zh: '没有保存：设置文件（data.json）既读不出，也无法复制。', ja: '保存していません。設定ファイル（data.json）を読み込むこともコピーすることもできません。' },
	dataBack: { en: 'The settings file can be read again. Your saved settings are back; please make your last change once more.', zh: '设置文件又能读取了，已恢复原来的设置。刚才的改动请再做一次。', ja: '設定ファイルを再び読み込めました。保存済みの設定に戻したので、直前の変更をもう一度行ってください。' },
	dataCopied: { en: 'The unreadable settings file was kept as:', zh: '读不出的设置文件已另存为：', ja: '読み込めなかった設定ファイルの保存先：' },
	cmdShare: { en: 'Share next deadline as image', zh: '把最近的截止生成分享图', ja: '直近の締め切りを画像で共有' },
	waitingSection: { en: 'Waiting on others', zh: '等别人', ja: '他の人待ち' },
	tight: { en: 'Tight', zh: '很紧', ja: 'きつい' },
	statusBarLabel: { en: 'Next deadline. Click to open the list.', zh: '最近的截止日。点击打开列表。', ja: '直近の締め切り。クリックで一覧を開く。' },
	setHours: { en: 'Hours a day for deadlines', zh: '每天能投入几小时', ja: '1日に使える時間' },
	setHoursDesc: { en: 'Used to say whether the work left fits in the days left, and when each step should start.', zh: '用来判断剩下的活能不能在剩下的天数里干完，以及每一步最晚哪天开始。', ja: '残りの作業が残りの日数に収まるか、各ステップをいつまでに始めるかの計算に使います。' },
	setBuffer: { en: 'Buffer days', zh: '留出缓冲天数', ja: '余裕を持たせる日数' },
	setBufferDesc: { en: 'Each step is planned to finish this many days before its due date.', zh: '每一步都按提前这么多天完成来排。', ja: '各ステップを締め切りのこの日数前に終える前提で計算します。' },
	setWaiting: { en: 'Waiting marker', zh: '“等别人”标记', ja: '「待ち」の目印' },
	setWaitingDesc: { en: 'A context, tag or status that means you are waiting on someone, such as a recommender.', zh: '表示在等别人（比如推荐人）的上下文、标签或状态。', ja: '推薦者など、他の人を待っていることを表すコンテキスト、タグ、ステータス。' },
	setLarger: { en: 'Count the deadline’s own estimate if larger', zh: '截止任务自己的估时更大时按它算', ja: '締め切りタスク自体の見積もりが大きければそれで計算' },
	setLargerDesc: { en: 'Off: work left is what its steps add up to. On: if the deadline’s own estimate is larger, the difference counts as not split into steps yet, so the hours shown go up.', zh: '关：剩下的活按各步骤估时相加。开：截止任务自己的估时更大时，多出的部分算作“还没拆成步骤的部分”，显示的小时数会变多。', ja: 'オフ：残りはステップの見積もりの合計。オン：締め切りタスク自体の見積もりの方が大きければ、差を「まだステップに分けていない分」として足すので、表示される時間が増えます。' },
	setSerif: { en: 'Serif numbers', zh: '数字用衬线', ja: '数字をセリフ体に' },
	setLook: { en: 'Look', zh: '外观', ja: '外観' },
	lookStandard: { en: 'Standard', zh: '标准', ja: '標準' },
	lookJournal: { en: 'Journal', zh: '手账', ja: '手帳' },
	setStatusBar: { en: 'Show the next deadline in the status bar', zh: '在状态栏显示最近的截止日', ja: 'ステータスバーに直近の締め切りを表示' },
	settingsCard: { en: 'Sidebar and status bar', zh: '侧栏和状态栏', ja: 'サイドバーとステータスバー' },
	settingsPlan: { en: 'Planning', zh: '排期', ja: '計画' },
	settingsHelp: { en: 'Help', zh: '帮助', ja: 'ヘルプ' },
	reportProblem: { en: 'Report a problem', zh: '报告问题', ja: '問題を報告' },
	reportProblemDesc: { en: 'Opens the GitHub bug form with the plugin and Obsidian versions, the operating system name and the TaskNotes version (if installed) filled in. Nothing from your tasks is sent.', zh: '打开 GitHub 问题表单，自动填入插件和 Obsidian 的版本号、操作系统名称。如果已安装 TaskNotes，还会填入它的版本号。不会附上任何任务内容。', ja: 'GitHub の不具合報告フォームを開きます。プラグインと Obsidian のバージョン、OS 名が自動で入力されます。TaskNotes をインストールしている場合は、そのバージョンも入力されます。タスクの内容は送られません。' },
	groupNoDate: { en: 'No date', zh: '无日期', ja: '日付なし' },
	cmdSample: { en: 'Create sample tasks', zh: '创建示例任务', ja: 'サンプルタスクを作成' },
	sampleTry: { en: 'Try it with sample tasks', zh: '用示例任务试试', ja: 'サンプルで試す' },
	sampleAsk: { en: 'Create made-up sample tasks, dated from today, in the folder “Countdown sample”? Existing files are left alone.', zh: '在“Countdown sample”文件夹里创建几条从今天起算日期的虚构示例任务？已有的文件不会改动。', ja: '「Countdown sample」フォルダに、今日を基準にした架空のサンプルタスクを作成しますか？既存のファイルは変更しません。' },
	sampleOpen: { en: 'Open the sample countdown', zh: '打开示例倒计时', ja: 'サンプルのカウントダウンを開く' },
	sampleCreate: { en: 'Create', zh: '创建', ja: '作成' },
	cancel: { en: 'Cancel', zh: '取消', ja: 'キャンセル' },
	sampleMade: { en: 'Sample tasks created in', zh: '示例任务已建在', ja: 'サンプルタスクを作成しました：' },
	sampleThere: { en: 'The sample tasks are already there.', zh: '示例任务已经在了。', ja: 'サンプルタスクはすでにあります。' },
	sampleBases: { en: 'Turn on the core Bases plugin to see the sample countdown.', zh: '打开核心插件 Bases，就能看到示例倒计时。', ja: 'コアプラグイン Bases を有効にすると、サンプルのカウントダウンが表示されます。' },
	sampleNameTaken: { en: 'One of your files already has the sample countdown’s name, so it was left alone and not opened. Rename it to see the sample:', zh: '你自己的一个文件占用了示例倒计时的文件名，没有改动也没有打开它。改名后就能看到示例：', ja: 'サンプルのカウントダウンと同じ名前のファイルがあるため、変更も表示もしていません。名前を変えるとサンプルを開けます：' },
	todayTitle: { en: 'Today', zh: '今天', ja: '今日' },
	chase: { en: 'Chase', zh: '催', ja: '催促' },
	unsplit: { en: 'Not split into steps yet', zh: '还没拆成步骤的部分', ja: 'まだステップに分けていない分' },
	installTaskNotes: { en: 'Install TaskNotes', zh: '安装 TaskNotes', ja: 'TaskNotes をインストール' },
	missingTitle: { en: 'TaskNotes is not installed', zh: '还没装 TaskNotes', ja: 'TaskNotes が入っていません' },
	missingText: { en: 'Deadlines, steps and estimates come from TaskNotes. Install it, or try the countdown on sample notes first.', zh: '截止日、步骤和估时都来自 TaskNotes。先装上它，或者先用示例笔记看看倒计时。', ja: '締め切り・ステップ・見積もりは TaskNotes から読みます。インストールするか、まずサンプルでカウントダウンを試せます。' },
	depends: { en: 'Depends', zh: '看前一步', ja: '前の作業次第' },
	openPlugins: { en: 'Open community plugins', zh: '打开第三方插件设置', ja: 'コミュニティプラグインを開く' },
} satisfies Record<string, Text>;

export type Key = keyof typeof T;

const BAND: Record<Band, Text> = {
	overdue: T.overdue,
	today: T.today,
	week: { en: 'Next 7 days', zh: '7 天内', ja: '7日以内' },
	month: { en: 'Next 30 days', zh: '30 天内', ja: '30日以内' },
	later: { en: 'Later', zh: '以后', ja: 'それ以降' },
};

export class Strings {
	constructor(readonly lang: Lang) {}

	t(key: Key): string {
		return T[key][this.lang];
	}

	band(band: Band): string {
		return BAND[band][this.lang];
	}

	/** Short label for a row: Today, Tomorrow, 5 days, 2 days late. */
	pill(c: Countdown): string {
		const { lang } = this;
		if (c.band === 'overdue') {
			const n = -c.days;
			if (n <= 0) return this.t('overdue');
			return lang === 'zh' ? `过期 ${n} 天` : lang === 'ja' ? `${n}日超過` : `${n} ${n === 1 ? 'day' : 'days'} late`;
		}
		if (c.days === 0) return c.hours !== null ? (lang === 'zh' ? `${c.hours} 小时` : lang === 'ja' ? `${c.hours}時間` : `${c.hours} h`) : this.t('today');
		if (c.days === 1) return this.t('tomorrow');
		return lang === 'zh' ? `${c.days} 天` : lang === 'ja' ? `${c.days}日` : `${c.days} days`;
	}

	/** The big number and its unit; text instead of a number for today. */
	hero(c: Countdown): { value: string; unit: string } {
		const { lang } = this;
		if (c.days === 0 && c.hours !== null) return { value: String(c.hours), unit: lang === 'zh' ? '小时' : lang === 'ja' ? '時間' : c.hours === 1 ? 'hour left' : 'hours left' };
		if (c.days === 0) return { value: this.t('today'), unit: '' };
		return { value: String(c.days), unit: lang === 'zh' ? '天' : lang === 'ja' ? '日' : c.days === 1 ? 'day left' : 'days left' };
	}

	/** "50 min", "4.5 h" / "50 分钟", "4.5 小时" / "50分", "4.5時間". */
	duration(minutes: number): string {
		const { lang } = this;
		if (minutes < 60) return lang === 'zh' ? `${minutes} 分钟` : lang === 'ja' ? `${minutes}分` : `${minutes} min`;
		const h = Math.round((minutes / 60) * 2) / 2;
		return lang === 'zh' ? `${h} 小时` : lang === 'ja' ? `${h}時間` : `${h} h`;
	}

	/** "3 of 5 steps left · about 4 h · 50 min a day" — only the parts the data supports. */
	pace(p: Plan): string[] {
		const { lang } = this;
		const parts: string[] = [];
		if (p.openSteps + p.doneSteps > 0) {
			const total = p.openSteps + p.doneSteps;
			parts.push(lang === 'zh' ? `还剩 ${p.openSteps} 步，共 ${total} 步` : lang === 'ja' ? `残り${p.openSteps}ステップ（全${total}）` : `${p.openSteps} of ${total} ${total === 1 ? 'step' : 'steps'} left`);
		}
		if (p.remainingMinutes > 0) {
			const d = this.duration(p.remainingMinutes);
			parts.push(lang === 'zh' ? `约 ${d}` : lang === 'ja' ? `約${d}` : `about ${d}`);
			const day = this.duration(p.minutesPerDay);
			parts.push(lang === 'zh' ? `每天 ${day}` : lang === 'ja' ? `1日${day}` : `${day} a day`);
		}
		return parts;
	}

	/** Short form for a row: "3 steps left" / "还剩 3 步" / "残り3ステップ". */
	stepsShort(p: Plan): string {
		const { lang } = this;
		if (p.openSteps === 0) return '';
		return lang === 'zh' ? `还剩 ${p.openSteps} 步` : lang === 'ja' ? `残り${p.openSteps}ステップ` : `${p.openSteps} ${p.openSteps === 1 ? 'step' : 'steps'} left`;
	}

	/** "62% of the time gone" / "时间已过 62%" / "期間の62%が経過". */
	elapsed(f: number): string {
		const p = Math.round(f * 100);
		return this.lang === 'zh' ? `时间已过 ${p}%` : this.lang === 'ja' ? `期間の${p}%が経過` : `${p}% of the time gone`;
	}

	/** "3 days early" / "On the day" / "2 days late". */
	finished(days: number): string {
		const { lang } = this;
		if (days === 0) return lang === 'zh' ? '当天完成' : lang === 'ja' ? '当日に完了' : 'On the day';
		const n = Math.abs(days);
		if (days > 0) return lang === 'zh' ? `提前 ${n} 天` : lang === 'ja' ? `${n}日前に完了` : `${n} ${n === 1 ? 'day' : 'days'} early`;
		return lang === 'zh' ? `晚 ${n} 天` : lang === 'ja' ? `${n}日遅れ` : `${n} ${n === 1 ? 'day' : 'days'} late`;
	}

	more(n: number): string {
		return this.lang === 'zh' ? `还有 ${n} 步` : this.lang === 'ja' ? `ほか${n}ステップ` : `${n} more ${n === 1 ? 'step' : 'steps'}`;
	}

	moreJobs(n: number): string {
		return this.lang === 'zh' ? `还有 ${n} 件` : this.lang === 'ja' ? `ほか${n}件` : `${n} more`;
	}

	waiting(days: number | null | undefined): string {
		const { lang } = this;
		if (days === null || days === undefined) return this.t('waitingSection');
		return lang === 'zh' ? `已等 ${days} 天` : lang === 'ja' ? `${days}日待ち` : `Waiting ${days} ${days === 1 ? 'day' : 'days'}`;
	}

	/** "3h", "45m", "1h15": the figure on a split-flap tile, the same in every language. Exact, so the tiles add up. */
	flap(minutes: number): string {
		const m = Math.max(1, Math.round(minutes));
		if (m < 60) return `${m}m`;
		const h = Math.floor(m / 60), r = m % 60;
		return r ? `${h}h${String(r).padStart(2, '0')}` : `${h}h`;
	}

	/** Exact: "1 h 15 min" / "1 小时 15 分" / "1時間15分", "45 min" / "45 分钟" / "45分". */
	minutes(minutes: number): string {
		const { lang } = this;
		const m = Math.max(0, Math.round(minutes));
		const h = Math.floor(m / 60), r = m % 60;
		if (h === 0) return this.duration(r);
		if (r === 0) return lang === 'zh' ? `${h} 小时` : lang === 'ja' ? `${h}時間` : `${h} h`;
		return lang === 'zh' ? `${h} 小时 ${r} 分` : lang === 'ja' ? `${h}時間${r}分` : `${h} h ${r} min`;
	}

	/** To five minutes, for a daily figure compared with another: "3 h 45 min" / "3 小时 45 分" / "3時間45分". */
	exact(minutes: number): string {
		const { lang } = this;
		const m = Math.ceil(minutes / 5) * 5;
		const h = Math.floor(m / 60), r = m % 60;
		if (h === 0) return this.duration(r);
		if (r === 0) return lang === 'zh' ? `${h} 小时` : lang === 'ja' ? `${h}時間` : `${h} h`;
		return lang === 'zh' ? `${h} 小时 ${r} 分` : lang === 'ja' ? `${h}時間${r}分` : `${h} h ${r} min`;
	}

	/**
	 * The line under Today: what finishing everything on time takes a day, against what you have.
	 * `late` jobs cannot be on time whatever the hours (overdue, or due sooner than the work takes): said first.
	 * `unsure` jobs wait for work with no hours to count: said last, and then nothing claims "all on time".
	 * `known`: some other job can be promised; without one there is no pace to give.
	 */
	need(need: number, capacity: number, late = 0, unsure = 0, known = true): string {
		const { lang } = this;
		if (unsure === 0) return this.needLine(need, capacity, late, true);
		const first = known ? this.needLine(need, capacity, late, false) : late > 0 ? this.needLine(0, capacity, late, false) : '';
		if (lang === 'zh') return `${first ? `${first}；另有 ` : ''}${unsure} 件要看前一步`;
		if (lang === 'ja') return `${first ? `${first}。ほか` : ''}${unsure}件は前の作業次第です`;
		return `${first ? `${first}; ` : ''}${unsure}${first ? ' more' : ''} ${unsure === 1 ? 'depends' : 'depend'} on an earlier task`;
	}

	/** The line on top of Today for this plan. */
	todayLine(plan: Pick<TodayPlan, 'need' | 'capacity' | 'late' | 'unsure' | 'jobs'>): string {
		return this.need(plan.need, plan.capacity, plan.late, plan.unsure, plan.jobs.some(j => !j.late && !j.unsure));
	}

	private needLine(need: number, capacity: number, late: number, all: boolean): string {
		const { lang } = this;
		// Keep "3 h" together so a narrow panel never leaves the unit alone on the next line.
		const glue = (t: string) => t.replace(/(\d) (?=\S)/g, '$1\u00a0');
		const n = glue(this.exact(need)), c = glue(this.exact(capacity));
		if (late > 0) {
			const head = lang === 'zh' ? `${late} 件已赶不上` : lang === 'ja' ? `${late}件はもう間に合いません` : `${late} can no longer be on time`;
			if (need === 0) return head;
			if (need <= capacity) return lang === 'zh' ? `${head}；其余只需每天 ${n}，你有 ${c}` : lang === 'ja' ? `${head}。ほかは1日${n}で間に合います（使えるのは${c}）` : `${head}; the rest at ${n} a day; you have ${c}`;
			return lang === 'zh' ? `${head}；其余要每天 ${n}，你只有 ${c}` : lang === 'ja' ? `${head}。ほかを間に合わせるには1日${n}、使えるのは${c}` : `${head}; the rest needs ${n} a day; you have ${c}`;
		}
		if (!all) {
			if (need <= capacity) return lang === 'zh' ? `按时只需每天 ${n}，你有 ${c}` : lang === 'ja' ? `1日${n}で間に合います（使えるのは${c}）` : `On time at ${n} a day; you have ${c}`;
			return lang === 'zh' ? `按时要每天 ${n}，你只有 ${c}` : lang === 'ja' ? `間に合わせるには1日${n}、使えるのは${c}` : `On time needs ${n} a day; you have ${c}`;
		}
		if (need <= capacity) return lang === 'zh' ? `全部按时只需每天 ${n}，你有 ${c}` : lang === 'ja' ? `1日${n}で全部間に合います（使えるのは${c}）` : `All on time at ${n} a day; you have ${c}`;
		return lang === 'zh' ? `全部按时要每天 ${n}，你只有 ${c}` : lang === 'ja' ? `全部間に合わせるには1日${n}、使えるのは${c}` : `All on time needs ${n} a day; you have ${c}`;
	}

	/** "3 h spare" / "余 3 小时" / "余裕3時間", or "4 h short" / "差 4 小时" / "4時間不足". */
	slack(minutes: number): string {
		const { lang } = this;
		const d = this.duration(Math.abs(minutes));
		if (minutes < 0) return lang === 'zh' ? `差 ${d}` : lang === 'ja' ? `${d}不足` : `${d} short`;
		return lang === 'zh' ? `余 ${d}` : lang === 'ja' ? `余裕${d}` : `${d} spare`;
	}

	/** The right column of a row in Today: overdue, hours to spare or short, or that it hangs on the task before it. */
	jobStatus(job: Pick<Job, 'overdue' | 'unsure' | 'slack'>): string {
		if (job.overdue) return this.t('overdue');
		return job.unsure ? this.t('depends') : this.slack(job.slack);
	}

	/** Work that cannot start yet: "After Draft" / "先等：Draft" / "Draft の後". */
	after(titles: readonly string[]): string {
		const { lang } = this;
		const list = titles.join(lang === 'en' ? ', ' : '、');
		return lang === 'zh' ? `先等：${list}` : lang === 'ja' ? `${list} の後` : `After ${list}`;
	}

	/** Deadlines with no estimate anywhere, so not in the sums: "2 deadlines without an estimate are not counted". */
	unestimated(n: number): string {
		if (this.lang === 'zh') return `另有 ${n} 个截止项没估时，未计入`;
		if (this.lang === 'ja') return `見積もりのない締め切り${n}件は含みません`;
		return n === 1 ? '1 deadline without an estimate is not counted' : `${n} deadlines without an estimate are not counted`;
	}

	/** Tile for work that gets no time today: the day it should be finished by. "Thu" / "周四" / "木曜" within a week, else "12/20". */
	flapDay(at: Date, now: Date): string {
		const days = Math.round((Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
		if (days <= 0) return this.t('todayTitle');
		if (days < 7) {
			const locale = this.lang === 'zh' ? 'zh-CN' : this.lang === 'ja' ? 'ja-JP' : 'en-US';
			const w = new Intl.DateTimeFormat(locale, { weekday: this.lang === 'ja' ? 'narrow' : 'short' }).format(at);
			// A lone "日" reads as "day"; "日曜" cannot be misread.
			return this.lang === 'ja' ? `${w}曜` : w;
		}
		return `${at.getMonth() + 1}/${at.getDate()}`;
	}

	/** Accessible name of a row in Today. */
	todayRow(title: string, minutes: number, slack: number, finishBy?: string, overdue = false, unsure = false): string {
		const parts = [title];
		if (minutes <= 0 && finishBy && !overdue) parts.push(this.lang === 'zh' ? `${finishBy}前完成` : this.lang === 'ja' ? `${finishBy}までに完了` : `finish by ${finishBy}`);
		// The same minutes as the tile it stands for, not rounded to the half hour.
		if (minutes > 0) parts.push(this.lang === 'zh' ? `今天 ${this.minutes(minutes)}` : this.lang === 'ja' ? `今日${this.minutes(minutes)}` : `${this.minutes(minutes)} today`);
		parts.push(this.jobStatus({ overdue, unsure, slack }));
		return parts.join(', ');
	}

	step(step: Step, now: Date): string {
		const { lang } = this;
		// A step that waits for another one cannot be started, whatever its latest start day says.
		if (step.waitsFor?.length && (step.state === 'late' || step.state === 'start-now' || step.state === 'later')) return this.after(step.waitsFor.map(b => b.title));
		switch (step.state) {
			case 'done': return this.t('done');
			case 'waiting': return this.waiting(step.waitingDays);
			case 'started': return lang === 'zh' ? '进行中' : lang === 'ja' ? '進行中' : 'In progress';
			case 'late': return lang === 'zh' ? '该开始了' : lang === 'ja' ? '開始が遅れています' : 'Start overdue';
			case 'start-now': return lang === 'zh' ? '今天开始' : lang === 'ja' ? '今日開始' : 'Start today';
			case 'later': {
				if (!step.startBy) return '';
				const raw = this.shortDate(step.startBy, now);
				const d = lang === 'en' && raw === this.t('tomorrow') ? 'tomorrow' : raw;
				return lang === 'zh' ? `最晚${d}开始` : lang === 'ja' ? `${d}までに開始` : `Start by ${d}`;
			}
		}
	}

	/** "Mon" within a week, otherwise "Nov 20" / "周一" / "11月20日" / "月曜" / "11月20日". */
	shortDate(at: Date, now: Date): string {
		const locale = this.lang === 'zh' ? 'zh-CN' : this.lang === 'ja' ? 'ja-JP' : 'en-US';
		const days = Math.round((Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
		if (days === 1) return this.t('tomorrow');
		const opts: Intl.DateTimeFormatOptions = days > 1 && days < 7 ? { weekday: this.lang === 'zh' ? 'short' : 'long' } : { month: 'short', day: 'numeric' };
		return new Intl.DateTimeFormat(locale, opts).format(at);
	}

	/** "Fri, Nov 20" / "11月20日 周五" / "11月20日(金)", with the time when there is one. */
	date(at: Date, hasTime: boolean, now: Date): string {
		const locale = this.lang === 'zh' ? 'zh-CN' : this.lang === 'ja' ? 'ja-JP' : 'en-US';
		const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', weekday: 'short' };
		if (at.getFullYear() !== now.getFullYear()) opts.year = 'numeric';
		if (hasTime) {
			opts.hour = 'numeric';
			opts.minute = '2-digit';
		}
		return new Intl.DateTimeFormat(locale, opts).format(at);
	}
}
