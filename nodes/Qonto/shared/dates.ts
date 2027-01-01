/**
 * Convert a date-time with an offset to UTC. Qonto rejected
 * "2027-01-01T00:00:00+01:00" as out of range while it was still 2026 in UTC.
 * Values without an offset are passed on unchanged.
 */
export function toUtcDateTime(value: unknown): string {
	const text = value instanceof Date ? value.toISOString() : String(value);
	return /T.*[+-]\d{2}:?\d{2}$/.test(text) && !isNaN(Date.parse(text))
		? new Date(text).toISOString()
		: text;
}
