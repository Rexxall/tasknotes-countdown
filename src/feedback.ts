/** Where "Report a problem" goes: the repository's bug form, with the versions filled in. */
export interface FeedbackEnvironment {
	pluginVersion: string;
	obsidianVersion: string;
	tasknotesVersion: string;
	os: string;
}

export const REPO = 'Rexxall/tasknotes-countdown';

/** The new-issue address for the bug form. Only the versions and the operating system name go in; nothing from tasks, notes or settings. */
export function feedbackUrl(repo: string, env: FeedbackEnvironment): string {
	const params = new URLSearchParams({
		template: 'bug.yml',
		'plugin-version': env.pluginVersion,
		'obsidian-version': env.obsidianVersion,
		'tasknotes-version': env.tasknotesVersion,
		os: env.os,
	});
	return `https://github.com/${repo}/issues/new?${params.toString()}`;
}

/** The operating system's name, from Obsidian's platform flags. */
export function platformName(flags: { isMacOS?: boolean; isWin?: boolean; isLinux?: boolean; isIosApp?: boolean; isAndroidApp?: boolean }): string {
	if (flags.isIosApp) return 'iOS';
	if (flags.isAndroidApp) return 'Android';
	if (flags.isMacOS) return 'macOS';
	if (flags.isWin) return 'Windows';
	if (flags.isLinux) return 'Linux';
	return '';
}
