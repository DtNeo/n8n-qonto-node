/** Convert a value from a date field or an expression (string, Date or Luxon DateTime) to text. */
const toText = (value: unknown): string =>
	value instanceof Date ? value.toISOString() : String(value).trim();

const HAS_TIME = /T\d/;
const HAS_ZONE = /(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Convert a date-time with an offset to UTC. Qonto rejected
 * "2027-01-01T00:00:00+01:00" as out of range while it was still 2026 in UTC.
 * Values without an offset are passed on unchanged.
 */
export function toUtcDateTime(value: unknown): string {
	const text = toText(value);
	return /T.*[+-]\d{2}:?\d{2}$/.test(text) && !isNaN(Date.parse(text))
		? new Date(text).toISOString()
		: text;
}

/** Offset of a time zone from UTC at a given moment, in milliseconds. */
function getOffset(date: Date, timeZone: string): number {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		hourCycle: 'h23',
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		second: 'numeric',
	}).formatToParts(date);
	const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value);
	const local = Date.UTC(
		part('year'),
		part('month') - 1,
		part('day'),
		part('hour'),
		part('minute'),
		part('second'),
	);
	return local - Math.floor(date.getTime() / 1000) * 1000;
}

/**
 * Convert a date-time to UTC. A value without an offset, such as one picked in the editor,
 * is read in the time zone of the workflow.
 */
export function toUtc(value: unknown, timeZone: string): string {
	const text = toText(value);
	const hasTime = HAS_TIME.test(text);
	const date = new Date(hasTime && HAS_ZONE.test(text) ? text : `${text}${hasTime ? '' : 'T00:00:00'}Z`);
	if (isNaN(date.getTime())) {
		throw new Error(`"${text}" is not a valid date`);
	}
	if (hasTime && HAS_ZONE.test(text)) return date.toISOString();

	// The first offset can be off by an hour around a daylight saving change, so correct it once
	const estimate = new Date(date.getTime() - getOffset(date, timeZone));
	return new Date(date.getTime() - getOffset(estimate, timeZone)).toISOString();
}

/** Calendar date (YYYY-MM-DD) of a date-time in the time zone of the workflow. */
export function toCalendarDate(value: unknown, timeZone: string): string {
	const date = new Date(toUtc(value, timeZone));
	return new Date(date.getTime() + getOffset(date, timeZone)).toISOString().slice(0, 10);
}
