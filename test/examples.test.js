const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { Qonto } = require('../dist/nodes/Qonto/Qonto.node.js');
const { QontoPollingTrigger } = require('../dist/nodes/Qonto/QontoPollingTrigger.node.js');
const { QontoTrigger } = require('../dist/nodes/Qonto/QontoTrigger.node.js');

const folder = join(__dirname, '../examples');

const getProperties = ({ type, typeVersion }) =>
	({
		qonto: () => new Qonto().getNodeType(typeVersion).description.properties,
		qontoPollingTrigger: () => new QontoPollingTrigger().description.properties,
		qontoTrigger: () => new QontoTrigger().description.properties,
	})[type.replace('n8n-nodes-qonto.', '')]();

const isVisible = ({ displayOptions }, values) =>
	Object.entries(displayOptions?.show ?? {}).every(([name, allowed]) => allowed.includes(values[name]));

/** Check that the editor offers each parameter and each selected option. */
function checkParameters(properties, parameters) {
	const visible = properties.filter((property) => isVisible(property, parameters));
	for (const [name, value] of Object.entries(parameters)) {
		// n8n adds this field to every polling trigger
		if (name === 'pollTimes') continue;
		const property = visible.find((candidate) => candidate.name === name);
		assert.ok(property, `The field "${name}" does not exist`);
		if (property.type === 'collection') checkParameters(property.options, value);
		if (!['options', 'multiOptions'].includes(property.type) || !property.options) continue;
		for (const selected of [value].flat()) {
			assert.ok(
				property.options.some((option) => option.value === selected),
				`"${selected}" is not an option of "${name}"`,
			);
		}
	}
	for (const { name, required, default: fallback } of visible) {
		assert.ok(!required || fallback || parameters[name], `The required field "${name}" is empty`);
	}
}

for (const file of readdirSync(folder)) {
	test(`the example ${file} fits the current nodes`, () => {
		const { nodes, connections } = JSON.parse(readFileSync(join(folder, file), 'utf8'));
		const qontoNodes = nodes.filter(({ type }) => type.startsWith('n8n-nodes-qonto.'));
		assert.ok(qontoNodes.length > 0);
		for (const node of nodes) assert.equal(node.credentials, undefined);
		for (const node of qontoNodes) checkParameters(getProperties(node), node.parameters);

		const names = nodes.map(({ name }) => name);
		for (const [source, { main }] of Object.entries(connections)) {
			for (const name of [source, ...main.flat().map((target) => target.node)]) {
				assert.ok(names.includes(name), `The node "${name}" does not exist`);
			}
		}
	});
}
