// How many minutes of work fit before a moment, at so many a day. The card's pace and Today both ask here,
// so they cannot give different answers for the same deadline. Pure logic, no Obsidian imports.
import { dayDiff, type DueDate } from './core';

export const DAY_MINUTES = 24 * 60;

/** The calendar part of "from now until a moment": worked out once, then any hours a day are plain arithmetic. */
export interface Span {
	past: boolean;
	/** Minutes left today before the moment (or before midnight). */
	first: number;
	/** Whole days in between. */
	days: number;
	/** Minutes of the last day before the moment. */
	last: number;
	/** When today's part ends. */
	todayEnds: number;
}

export function spanUntil(at: Date, now: Date): Span {
	const midnight = addDays(now, 1);
	if (at.getTime() <= now.getTime()) return { past: true, first: 0, days: 0, last: 0, todayEnds: at.getTime() };
	if (at.getTime() <= midnight.getTime()) return { past: false, first: minutesBetween(now, at), days: 0, last: 0, todayEnds: at.getTime() };
	const lastDay = addDays(at, 0);
	return { past: false, first: minutesBetween(now, midnight), days: Math.max(0, dayDiff(midnight, lastDay)), last: minutesBetween(lastDay, at), todayEnds: midnight.getTime() };
}

/** Minutes of work that fit at `perDay` minutes a day, today's less what is already worked. */
export function minutesIn(s: Span, perDay: number, worked = 0): number {
	if (s.past) return 0;
	return Math.min(Math.max(0, perDay - worked), s.first) + s.days * perDay + Math.min(perDay, s.last);
}

/**
 * The moment after which `minutesIn` is `less` minutes lower than now. Until the time left today is under
 * what is left of the hours a day, the clock takes nothing away.
 */
export function momentLess(s: Span, perDay: number, worked: number, less: number): number {
	const use = Math.max(0, perDay - worked);
	const left = s.first - Math.max(0, s.first - use) - less + 1;
	return s.past || left < 1 ? Infinity : s.todayEnds - left * 60000;
}

/** Fewest minutes a day for which `fits` holds, up to the whole day. */
export function fewestPerDay(fits: (perDay: number) => boolean): number {
	let lo = 0, hi = DAY_MINUTES;
	while (lo < hi) {
		const mid = Math.floor((lo + hi) / 2);
		if (fits(mid)) hi = mid;
		else lo = mid + 1;
	}
	return lo;
}

/** The moment a due date runs out: its time, or the end of its day. */
export function dueMoment(d: DueDate): Date {
	return d.hasTime ? d.at : addDays(d.at, 1);
}

/** Midnight at the start of the day `n` days after `d`. */
export function addDays(d: Date, n: number): Date {
	return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function minutesBetween(a: Date, b: Date): number {
	return Math.max(0, Math.floor((b.getTime() - a.getTime()) / 60000));
}
