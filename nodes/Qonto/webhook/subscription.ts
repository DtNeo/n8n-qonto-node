import { randomBytes } from 'crypto';
import { IDataObject, IHookFunctions, NodeApiError, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest, qontoRequestAll } from '../shared';
import { toEventTypes } from './events';

/** What the trigger remembers between activation and deactivation. */
export interface SubscriptionState extends IDataObject {
	subscriptionId?: string;
	secret?: string;
}

const ENDPOINT = 'webhook_subscriptions';

const isNotFound = (error: unknown): boolean =>
	error instanceof NodeApiError && error.httpCode === '404';

const getState = (context: IHookFunctions): SubscriptionState => context.getWorkflowStaticData('node');

const getTypes = (context: IHookFunctions): string[] =>
	toEventTypes(context.getNodeParameter('events') as string[]);

async function removeSubscription(this: IHookFunctions, id: string): Promise<void> {
	try {
		await qontoRequest.call(this, {
			method: 'DELETE',
			endpoint: `${ENDPOINT}/${encodePathSegment(id)}`,
		});
	} catch (error) {
		if (!isNotFound(error)) throw error;
	}
}

/** Whether Qonto still has the subscription of this trigger, with the same address and events. */
export async function checkExists(this: IHookFunctions): Promise<boolean> {
	const { subscriptionId, secret } = getState(this);
	const url = this.getNodeWebhookUrl('default');

	if (subscriptionId && secret) {
		try {
			const subscription = await qontoRequest.call(this, {
				endpoint: `${ENDPOINT}/${encodePathSegment(subscriptionId)}`,
			});
			const types = [...((subscription.types ?? []) as string[])].sort();
			if (subscription.callback_url === url && types.join() === getTypes(this).join()) return true;
		} catch (error) {
			if (!isNotFound(error)) throw error;
		}
	}

	// Remove what an earlier activation left behind. Without its secret, it cannot be used again.
	const subscriptions = await qontoRequestAll.call(this, { endpoint: ENDPOINT, key: 'subscriptions' });
	for (const subscription of subscriptions) {
		if (subscription.callback_url === url || subscription.id === subscriptionId) {
			await removeSubscription.call(this, subscription.id as string);
		}
	}
	return false;
}

export async function create(this: IHookFunctions): Promise<boolean> {
	const types = getTypes(this);
	if (types.length === 0) {
		throw new NodeOperationError(this.getNode(), 'Select at least one event');
	}
	const url = this.getNodeWebhookUrl('default');
	if (!url?.startsWith('https://')) {
		throw new NodeOperationError(this.getNode(), 'Qonto only sends webhooks to an HTTPS address', {
			description: `The address of this trigger is ${url}. Make n8n available from the internet with HTTPS, or use the Qonto Polling Trigger.`,
		});
	}

	const secret = randomBytes(32).toString('hex');
	const subscription = await qontoRequest.call(this, {
		method: 'POST',
		endpoint: ENDPOINT,
		body: { callback_url: url, types, secret, description: 'n8n' },
	});

	const state = getState(this);
	state.subscriptionId = subscription.id;
	state.secret = subscription.secret ?? secret;
	return true;
}

export async function remove(this: IHookFunctions): Promise<boolean> {
	const state = getState(this);
	if (state.subscriptionId) {
		try {
			await removeSubscription.call(this, state.subscriptionId);
		} catch {
			// Qonto may not be reachable. The next activation then removes the subscription.
			return false;
		}
	}
	delete state.subscriptionId;
	delete state.secret;
	return true;
}
