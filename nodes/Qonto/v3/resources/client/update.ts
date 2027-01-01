import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { withoutEmpty } from '../../fields';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { clientIdField, detailsField, kindField, toClient } from './fields';

const GROUPS = ['billing_address', 'delivery_address', 'phone'];

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a client',
	description: 'Change some details of a client and keep the others',
	fields: [
		clientIdField,
		detailsField('Update Fields', [
			{ displayName: 'Company Name', name: 'name', type: 'string', default: '' },
			{ displayName: 'First Name', name: 'firstName', type: 'string', default: '' },
			{ displayName: 'Last Name', name: 'lastName', type: 'string', default: '' },
			kindField,
		]),
	],
	async execute(itemIndex) {
		const endpoint = `clients/${encodePathSegment(readId(this, 'clientId', itemIndex))}`;
		const changes = toClient(this.getNodeParameter('details', itemIndex) as IDataObject);
		if (Object.keys(changes).length === 0) {
			throw new NodeOperationError(this.getNode(), 'Add at least one field to update', { itemIndex });
		}

		// Complete a partly changed address or phone number, so that its other parts are kept
		if (GROUPS.some((group) => group in changes)) {
			const { client: current } = await qontoRequest.call(this, { endpoint, itemIndex });
			for (const group of GROUPS.filter((name) => name in changes)) {
				changes[group] = { ...withoutEmpty(current[group] ?? {}), ...(changes[group] as IDataObject) };
			}
		}

		const { client } = await qontoRequest.call(this, {
			method: 'PATCH',
			endpoint,
			body: changes,
			itemIndex,
		});
		return client;
	},
};
