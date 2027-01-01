import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Check the "X-Qonto-Signature" header, which has the format "t={timestamp},v1={signature}".
 * The age is not checked, because Qonto repeats a failed webhook for some days.
 */
export function hasValidSignature(rawBody: Buffer, header: unknown, secret: string): boolean {
	if (typeof header !== 'string' || !secret) return false;

	const parts = new Map(
		header.split(',').map((part): [string, string] => {
			const separator = part.indexOf('=');
			return [part.slice(0, separator).trim(), part.slice(separator + 1).trim()];
		}),
	);
	const timestamp = parts.get('t');
	const signature = parts.get('v1');
	if (!timestamp || !signature) return false;

	const expected = createHmac('sha256', secret).update(`${timestamp}.`).update(rawBody).digest();
	const received = Buffer.from(signature, 'hex');
	return received.length === expected.length && timingSafeEqual(received, expected);
}
