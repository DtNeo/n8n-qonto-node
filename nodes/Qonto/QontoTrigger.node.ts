import {
	IDataObject,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';

import { isSelected, webhookEvents } from './webhook/events';
import { hasValidSignature } from './webhook/signature';
import { checkExists, create, remove, SubscriptionState } from './webhook/subscription';

export class QontoTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Qonto Trigger',
		name: 'qontoTrigger',
		icon: 'file:Qonto.svg',
		group: ['trigger'],
		version: 1,
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow as soon as Qonto reports an event. Needs OAuth2.',
		defaults: { name: 'Qonto Trigger' },
		inputs: [],
		outputs: ['main'],
		credentials: [{ name: 'qontoOAuth2Api', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				// Qonto waits for one second, so the answer must not depend on the workflow
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName:
					'n8n must be reachable from the internet with HTTPS. If it is not, or if you use an API key, use the Qonto Polling Trigger.',
				name: 'notice',
				type: 'notice',
				default: '',
			},
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				options: webhookEvents,
				required: true,
				default: [],
				description:
					'The credential needs the scope "webhook" and, unless the event says otherwise, "organization.read"',
			},
		],
	};

	webhookMethods = { default: { checkExists, create, delete: remove } };

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const { secret = '' } = this.getWorkflowStaticData('node') as SubscriptionState;
		const signature = this.getHeaderData()['x-qonto-signature'];

		if (!request.rawBody || !hasValidSignature(request.rawBody, signature, secret)) {
			this.getResponseObject().status(401).send('Invalid signature').end();
			return { noWebhookResponse: true };
		}

		const payload = this.getBodyData() as IDataObject;
		// Without workflow data, n8n confirms the webhook but does not start the workflow
		if (!isSelected(this.getNodeParameter('events') as string[], payload)) return {};
		return { workflowData: [this.helpers.returnJsonArray(payload)] };
	}
}
