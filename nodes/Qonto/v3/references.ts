/**
 * Compare references. Qonto does not store them as they were sent: "Rücklagen; März" becomes
 * "Rucklagen Marz". It does not document the rules, so everything that may have become of a
 * character counts as the same. If in doubt, two references are the same, because a payment that
 * was not sent does less harm than one that was sent twice. Digits are compared strictly, so that
 * "1-12" and "11-2" stay different.
 */

/** Letters that do not consist of a basic letter and an accent, and what may be stored for them. */
const SPECIAL_LETTERS: Record<string, string[]> = {
	ß: ['ss', 's', ''],
	æ: ['ae', 'a', 'e', ''],
	œ: ['oe', 'o', 'e', ''],
	ø: ['o', 'oe', ''],
	ł: ['l', ''],
	đ: ['d', ''],
	ð: ['d', ''],
	þ: ['th', 't', ''],
	ħ: ['h', ''],
	ı: ['i', ''],
	ä: ['a', 'ae'],
	ö: ['o', 'oe'],
	ü: ['u', 'ue'],
	å: ['a', 'aa'],
};

/** Characters between two digits that Qonto keeps. Others, such as ";" and "*", may be missing. */
const KEPT_BETWEEN_DIGITS = /[\s\-/.,:]/;

const SEPARATOR = '-';

/** Where Qonto may cut off a reference at the earliest: the limit of internal transfers. */
const MIN_LIMIT = 99;

interface Token {
	/** What may be stored. The first entry is the most faithful one. */
	variants: string[];
	/** Letters of another alphabet may also be stored as any number of Latin letters. */
	isForeign?: boolean;
	/** Number of characters up to the end of the token. */
	end: number;
}

const removeAccents = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

const isDigit = (token?: Pick<Token, 'variants'>): boolean => /^\d$/.test(token?.variants[0] ?? '');

function tokenize(reference: unknown): Token[] {
	const tokens: Token[] = [];
	let separators = '';
	let position = 0;

	const add = (token: Omit<Token, 'end'>) => {
		if (separators) {
			const isBetweenDigits = isDigit(tokens[tokens.length - 1]) && isDigit(token);
			const isKept = KEPT_BETWEEN_DIGITS.test(separators);
			const variants = !isBetweenDigits ? ['', SEPARATOR] : isKept ? [SEPARATOR] : [SEPARATOR, ''];
			tokens.push({ variants, end: position - 1 });
			separators = '';
		}
		tokens.push({ ...token, end: position });
	};

	for (const character of String(reference ?? '').normalize('NFC').toLowerCase()) {
		position += character.length;
		const basic = removeAccents(character);
		if (/^[a-z\d]$/.test(character)) add({ variants: [character] });
		else if (character in SPECIAL_LETTERS) add({ variants: SPECIAL_LETTERS[character] });
		else if (/^[a-z]$/.test(basic) && /\p{L}/u.test(character)) add({ variants: [basic] });
		// For example "²" and "№"
		else if (/^[a-z\d]+$/.test(basic)) add({ variants: [basic, ''] });
		else if (/\p{L}/u.test(character)) {
			const last = tokens[tokens.length - 1];
			if (last?.isForeign && !separators) {
				last.variants[0] += basic;
				last.end = position;
			} else add({ variants: [basic, ''], isForeign: true });
		} else separators += character;
	}
	return tokens;
}

/** Whether `stored` can be what Qonto made of the tokens of a reference. */
function canBecome(tokens: Token[], stored: string): boolean {
	let positions = new Set([0]);
	for (const { variants, isForeign, end } of tokens) {
		const next = new Set<number>();
		for (const position of positions) {
			for (const variant of variants) {
				if (stored.startsWith(variant, position)) next.add(position + variant.length);
			}
			if (isForeign) {
				for (let i = position; /[a-z]/.test(stored[i] ?? ''); i++) next.add(i + 1);
			}
		}
		if (next.size === 0) return false;
		positions = next;
		if (end >= MIN_LIMIT && stored !== '' && positions.has(stored.length)) return true;
	}
	return positions.has(stored.length);
}

const toText = (tokens: Token[]): string => tokens.map(({ variants }) => variants[0]).join('');

/** Whether two references are the same. Each of them can be the original or come from Qonto. */
export function isSameReference(a: unknown, b: unknown): boolean {
	const [first, second] = [tokenize(a), tokenize(b)];
	return canBecome(first, toText(second)) || canBecome(second, toText(first));
}
