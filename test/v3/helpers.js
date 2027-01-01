const { Qonto } = require('../../dist/nodes/Qonto/Qonto.node.js');

const nodes = { 3: new Qonto().getNodeType(3), 3.1: new Qonto().getNodeType(3.1) };
const node = nodes[3.1];
const { properties } = node.description;

const isVisible = (property, values) =>
	Object.entries(property.displayOptions?.show ?? {}).every(([name, allowed]) =>
		allowed.includes(values[name]),
	);

/** All resource/operation pairs a user can select in the n8n editor. */
function listOperations() {
	const resources = properties.find((property) => property.name === 'resource').options;
	return resources.flatMap(({ value: resource }) =>
		properties
			.find((property) => property.name === 'operation' && isVisible(property, { resource }))
			.options.map(({ value: operation }) => ({ resource, operation })),
	);
}

/** Parameters as n8n would provide them, with "test-<name>" for required fields without a default. */
function buildParameters({ resource, operation, ...overrides }, { properties } = node.description) {
	const values = { authentication: 'logKey', resource, operation, ...overrides };
	for (let added = true; added; ) {
		added = false;
		for (const property of properties) {
			if (property.name in values || !isVisible(property, values)) continue;
			const isMissing = property.required && !(property.default?.value ?? property.default);
			values[property.name] = isMissing ? `test-${property.name}` : property.default;
			added = true;
		}
	}
	return values;
}

const wrapError = (status, errors) =>
	Object.assign(new Error(`Request failed with status code ${status}`), {
		response: { status, data: { errors, trace_id: 'trace-1' } },
	});

/** Run the node with mocked HTTP. Tests of version 3 show that saved nodes keep their behavior. Returns the requests it sent and its output items. */
async function runNode(itemParameters, { respond = () => ({}), continueOnFail = false, credentials, executionId = '1', runIndex = 0, version = 3, mode = 'manual', nodeType = 'n8n-nodes-qonto.qonto' } = {}) {
	const parameters = [itemParameters].flat().map((values) => buildParameters(values, nodes[version].description));
	const requests = [];
	const downloads = [];
	const context = {
		getInputData: () => parameters.map(() => ({ json: {} })),
		getNode: () => ({ id: 'node', name: 'Qonto', type: nodeType, typeVersion: version, parameters: {} }),
		getMode: () => mode,
		getExecutionId: () => executionId,
		getInstanceId: () => 'instance',
		getWorkflow: () => ({ id: 'workflow' }),
		getWorkflowDataProxy: () => ({ $runIndex: runIndex }),
		getTimezone: () => 'Europe/Berlin',
		continueOnFail: () => continueOnFail,
		getNodeParameter: (name, index, ...fallback) => {
			if (name in parameters[index]) return parameters[index][name];
			if (fallback.length) return fallback[0];
			throw new Error(`Could not get parameter "${name}"`);
		},
		getCredentials: async () => credentials ?? { environment: 'production', secretKey: 'test-secret' },
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				const path = options.url.replace('https://thirdparty.qonto.com/v2/', '');
				requests.push({ ...options, credentialType, path });
				return respond({ ...options, path }, requests.length);
			},
			httpRequest: async (options) => {
				downloads.push(options);
				return Buffer.from('file content');
			},
			assertBinaryData: () => ({ mimeType: 'application/pdf', fileName: 'invoice.pdf' }),
			getBinaryDataBuffer: async () => Buffer.from('upload content'),
			prepareBinaryData: async (data, fileName, mimeType) => ({ data: data.toString(), fileName, mimeType }),
		},
	};

	const [output] = await nodes[version].execute.call(context);
	return { requests, downloads, output };
}

module.exports = { listOperations, node, nodes, runNode, wrapError };
