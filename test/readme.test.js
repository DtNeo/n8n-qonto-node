const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { QontoPollingTrigger } = require('../dist/nodes/Qonto/QontoPollingTrigger.node.js');
const { QontoTrigger } = require('../dist/nodes/Qonto/QontoTrigger.node.js');
const { resources } = require('../dist/nodes/Qonto/v3/resources');

const readme = readFileSync(join(__dirname, '../README.md'), 'utf8');

/** Rows of the first table after a heading whose header starts with the given cell. */
function readTable(heading, firstCell) {
	const section = readme.slice(readme.indexOf(`\n${heading}\n`));
	const lines = section.slice(section.indexOf(`| ${firstCell} |`)).split('\n');
	const rows = lines.slice(2, lines.findIndex((line) => !line.startsWith('|')));
	return rows.map((row) => row.split('|').slice(1, -1).map((cell) => cell.trim()));
}

const split = (cell) => cell.split(', ');
const getEvents = (node, name) =>
	node.description.properties.find((property) => property.name === name).options.map((option) => option.name);

test('the README lists every operation of version 3', () => {
	assert.deepEqual(
		readTable('### Version 3', 'Resource').map(([resource, operations]) => [resource, operations.split(', ')]),
		resources.map(({ name, operations }) => [
			name,
			operations.map((operation) => `${operation.name}${operation.needsOAuth2 ? ' ¹' : ''}`),
		]),
	);
});

test('the README lists every event of the polling trigger', () => {
	assert.deepEqual(
		readTable('## Polling trigger', 'Event').map(([event]) => event).sort(),
		getEvents(new QontoPollingTrigger(), 'event').sort(),
	);
});

test('the README lists every event of the webhook trigger', () => {
	assert.deepEqual(
		readTable('## Webhook trigger', 'Events').flatMap(([events]) => split(events)).sort(),
		getEvents(new QontoTrigger(), 'events').sort(),
	);
});
