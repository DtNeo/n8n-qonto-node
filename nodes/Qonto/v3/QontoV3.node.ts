import {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeBaseDescription,
	INodeTypeDescription,
	NodeOperationError,
} from 'n8n-workflow';

import { IdempotencyKeys } from '../shared';
import { stopIfLocked, withoutLockedOperations } from './agents';
import { SentPayments } from './duplicates';
import * as listSearch from './listSearch';
import * as loadOptions from './loadOptions';
import { buildProperties } from './properties';
import { resources } from './resources';
import { canSimplify, simplify } from './simplify';
import { ExecutionState } from './types';
import { toVersion3 } from './version3';

const authenticationField: INodeProperties = {
	displayName: 'Authentication',
	name: 'authentication',
	type: 'options',
	options: [
		{ name: 'API Key', value: 'logKey' },
		{ name: 'OAuth2', value: 'oAuth2' },
	],
	default: 'logKey',
	description: 'An API key covers most operations. OAuth2 is needed for actions such as SEPA transfers.',
};

const getVersionDescription = (version: number): Partial<INodeTypeDescription> => ({
	version,
	defaults: { name: 'Qonto' },
	inputs: ['main'],
	outputs: ['main'],
	credentials: [
		{
			name: 'qontoApi',
			required: true,
			displayOptions: { show: { authentication: ['logKey'] } },
		},
		{
			name: 'qontoOAuth2Api',
			required: true,
			displayOptions: { show: { authentication: ['oAuth2'] } },
		},
	],
	properties:
		version === 3
			? [authenticationField, ...buildProperties(resources)].map(toVersion3)
			: [authenticationField, ...buildProperties(resources, withoutLockedOperations(resources))],
	// An AI agent can use the node from version 3.1 on
	...(version > 3 && { usableAsTool: true as const }),
});

const isItem = (result: IDataObject | INodeExecutionData): result is INodeExecutionData =>
	'json' in result && 'binary' in result;

export class QontoV3 implements INodeType {
	description: INodeTypeDescription;

	constructor(baseDescription: INodeTypeBaseDescription, version: number) {
		this.description = { ...baseDescription, ...getVersionDescription(version) } as INodeTypeDescription;
	}

	methods = { loadOptions, listSearch };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const resourceName = this.getNodeParameter('resource', 0) as string;
		const operationName = this.getNodeParameter('operation', 0) as string;
		const operation = resources
			.find(({ value }) => value === resourceName)
			?.operations.find(({ value }) => value === operationName);

		if (!operation) {
			throw new NodeOperationError(
				this.getNode(),
				`The operation "${operationName}" of the resource "${resourceName}" does not exist`,
			);
		}

		stopIfLocked.call(this, operation);
		if (operation.needsOAuth2 && this.getNodeParameter('authentication', 0) !== 'oAuth2') {
			throw new NodeOperationError(
				this.getNode(),
				`Qonto does not accept an API key for "${operation.name}"`,
				{ description: 'Select OAuth2 under "Authentication".' },
			);
		}

		const state: ExecutionState = {
			idempotencyKeys: new IdempotencyKeys(this, items.length, 'idempotencyKey', true),
			sentPayments: new SentPayments(),
		};
		const output: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			const pairedItem = { item: itemIndex };
			try {
				const result = await operation.execute.call(this, itemIndex, state);
				const isShort =
					canSimplify(resourceName, operationName) &&
					(this.getNodeParameter('simplify', itemIndex, false) as boolean);
				for (const entry of Array.isArray(result) ? result : [result]) {
					const item = isItem(entry) ? entry : { json: entry as IDataObject };
					const json = isShort ? simplify(resourceName, item.json) : item.json;
					output.push({ ...item, json, pairedItem });
				}
			} catch (error) {
				if (!this.continueOnFail()) throw error;
				output.push({ json: { error: error.message }, pairedItem });
			}
		}
		return [output];
	}
}
