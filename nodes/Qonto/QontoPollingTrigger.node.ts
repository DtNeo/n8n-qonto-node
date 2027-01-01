import {
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
	NodeOperationError,
} from 'n8n-workflow';

import { events } from './polling/events';
import { pollEvent } from './polling/poll';
import { mergeEventFields } from './polling/properties';
import { getBankAccounts } from './v3/loadOptions';

export class QontoPollingTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Qonto Polling Trigger',
		name: 'qontoPollingTrigger',
		icon: 'file:Qonto.svg',
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["event"]}}',
		description: 'Checks Qonto regularly and starts the workflow when something has changed',
		defaults: { name: 'Qonto Polling Trigger' },
		polling: true,
		inputs: [],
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
		properties: [
			{
				displayName: 'Authentication',
				name: 'authentication',
				type: 'options',
				options: [
					{ name: 'API Key', value: 'logKey' },
					{ name: 'OAuth2', value: 'oAuth2' },
				],
				default: 'logKey',
			},
			{
				displayName: 'Event',
				name: 'event',
				type: 'options',
				noDataExpression: true,
				options: events.map(({ name, value, description }) => ({ name, value, description })),
				default: 'transactionCreated',
			},
			...mergeEventFields(events),
		],
	};

	methods = { loadOptions: { getBankAccounts } };

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const eventName = this.getNodeParameter('event') as string;
		const event = events.find(({ value }) => value === eventName);
		if (!event) {
			throw new NodeOperationError(this.getNode(), `The event "${eventName}" does not exist`);
		}

		const configuration: IDataObject = { event: eventName };
		for (const { name } of event.fields) {
			// The details to include do not change which events are reported
			if (name !== 'includes') configuration[name] = this.getNodeParameter(name) as IDataObject;
		}

		const entries = await pollEvent.call(this, event, configuration);
		return entries.length > 0 ? [this.helpers.returnJsonArray(entries)] : null;
	}
}
