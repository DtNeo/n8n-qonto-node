const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Qonto } = require('../dist/nodes/Qonto/Qonto.node.js');

test('existing workflows with version 1 or 2 keep the same node', () => {
	const node = new Qonto();
	assert.equal(node.getNodeType(1), node.getNodeType(2));
	assert.equal(node.getNodeType(2).description.name, 'qonto');
});

test('new nodes use the default version', () => {
	const node = new Qonto();
	assert.equal(node.currentVersion, node.description.defaultVersion);
	assert.equal(node.getNodeType(), node.getNodeType(node.description.defaultVersion));
});
