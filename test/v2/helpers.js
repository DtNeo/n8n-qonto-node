const { Qonto } = require('../../dist/nodes/Qonto/Qonto.node.js');

const node = new Qonto().getNodeType(2);
const { properties } = node.description;

const isVisible = (property, values) =>
	Object.entries(property.displayOptions?.show ?? {}).every(([name, allowed]) =>
		allowed.includes(values[name]),
	);

/** All resource/operation pairs a user can select in the n8n editor. */
function listOperations() {
	const resources = properties.find((property) => property.name === 'resource').options;
	return resources.flatMap(({ value: resource }) => {
		const operations = properties.find(
			(property) => property.name === 'operation' && isVisible(property, { resource }),
		);
		return operations.options.map(({ value: operation }) => ({ resource, operation }));
	});
}

/** Parameters as n8n would provide them, with "test-<name>" for fields without a default. */
function buildParameters({ resource, operation, ...overrides }) {
	const values = { authentication: 'logKey', resource, operation, ...overrides };
	let added = true;
	while (added) {
		added = false;
		for (const property of properties) {
			if (property.name in values || !isVisible(property, values)) continue;
			values[property.name] = property.default === '' ? `test-${property.name}` : property.default;
			added = true;
		}
	}
	return values;
}

const defaultResponse = (request) => {
	const endpoint = request.url.split('/v2/')[1];
	return { [endpoint]: [{ id: '1' }], meta: { current_page: 1, total_pages: 1 } };
};

/** Run the node with mocked HTTP. Returns the requests it sent and its output. */
async function runNode(itemParameters, { respond = defaultResponse, continueOnFail = false } = {}) {
	const parameters = [itemParameters].flat().map(buildParameters);
	const requests = [];
	const context = {
		getInputData: () => parameters.map(() => ({ json: {} })),
		getNode: () => ({ name: 'Qonto', type: 'qonto', typeVersion: 2, parameters: {} }),
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name, index, ...fallback) => {
			if (name in parameters[index]) return parameters[index][name];
			if (fallback.length) return fallback[0];
			throw new Error(`Could not get parameter "${name}"`);
		},
		getCredentials: async () => ({
			login: 'test-login',
			secretKey: 'test-secret',
			environment: 'production',
		}),
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				requests.push({ credentialType, ...options, qs: { ...options.qs } });
				return respond(options, requests.length);
			},
			assertBinaryData: () => ({ mimeType: 'application/pdf', fileName: 'invoice.pdf' }),
			getBinaryDataBuffer: async () => Buffer.from('test'),
			returnJsonArray: (data) => data.map((json) => ({ json })),
		},
	};

	const [output] = await node.execute.call(context);
	return { requests, output: output.map(({ json }) => json) };
}

module.exports = { listOperations, runNode };
