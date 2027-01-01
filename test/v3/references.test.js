const assert = require('node:assert/strict');
const { test } = require('node:test');
const { isSameReference } = require('../../dist/nodes/Qonto/v3/references');

const long = (length, end = '') => 'Invoice 2027 '.repeat(20).slice(0, length - end.length) + end;

/** What was sent, and what Qonto may have stored. */
const SAME = [
	['Rücklagen; März * 2027', 'Rucklagen Marz  2027'],
	['Rücklagen', 'Ruecklagen'],
	['Straße', 'Strasse'],
	['Straße', 'Strase'],
	['Straße', 'Strae'],
	['Nr. 5 ß 3', 'Nr. 5  3'],
	['Ærø Łódź', 'AEro Lodz'],
	['Ærø Łódź', 'r odz'],
	['Crème brûlée', 'Creme brulee'],
	['Cre\u0300me', 'Crème'],
	['Invoice #12', 'Invoice 12'],
	['Invoice_12', 'Invoice12'],
	['12;3', '123'],
	['2027_1_12', '2027 1 12'],
	['50 m² 🙂', '50 m'],
	[' invoice   1 ', 'Invoice 1'],
	['Аренда 12', '12'],
	['Аренда 12', 'Arenda 12'],
	['***', ''],
	['***', null],
	[long(140, ' 77'), long(140).slice(0, 99)],
];

const DIFFERENT = [
	['Invoice 1', 'Invoice 2'],
	['Invoice 1', 'Invoice 12'],
	['1.1', '11'],
	['2027-1-12', '2027-11-2'],
	['2027_1_12', '2027_11_2'],
	['2027;1;12', '2027;11;2'],
	['Invoice 1', ''],
	['***', 'Invoice 1'],
	['Invoice A', 'Invoice B'],
	['Ä 1', 'Ö 1'],
	['Müller 1', 'Müller 2'],
	['Аренда май', 'Аренда июнь'],
	['Аренда 12', 'Arenda 13'],
	[long(90, ' 77'), long(90).slice(0, 80)],
	[long(140, ' 77'), long(140, ' 78')],
];

for (const [expected, pairs] of [[true, SAME], [false, DIFFERENT]]) {
	for (const [a, b] of pairs) {
		test(`${JSON.stringify(a)} and ${JSON.stringify(b)} are ${expected ? 'the same' : 'different'}`, () => {
			assert.equal(isSameReference(a, b), expected);
			assert.equal(isSameReference(b, a), expected);
		});
	}
}

test('a long reference with many unclear letters is compared quickly', () => {
	const start = Date.now();
	assert.equal(isSameReference('ß'.repeat(255), `${'s'.repeat(255)}x`), false);
	assert.ok(Date.now() - start < 1000);
});
