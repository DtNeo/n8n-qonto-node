import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, idField, returnAllFields, sortField, withoutEmpty } from '../../fields';
import { idOperation } from '../../operations';
import { Operation, Resource } from '../../types';

const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many direct debit collections',
	description: 'Get the single collections with their result',
	needsOAuth2: true,
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Direct Debit ID',
				name: 'directDebitId',
				type: 'string',
				default: '',
				description: 'Only return the collections of this direct debit',
			},
		]),
		sortField([{ name: 'Collection Date', value: 'collection_date' }]),
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'sepa/direct_debit_collections',
			key: 'direct_debit_collections',
			query: withoutEmpty({
				direct_debit_subscription_id: filters.directDebitId,
				sort_by: this.getNodeParameter('sortBy', itemIndex) as string,
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};

export const directDebitCollection: Resource = {
	name: 'Direct Debit Collection',
	value: 'directDebitCollection',
	operations: [
		getAll,
		idOperation({
			name: 'Get',
			value: 'get',
			action: 'Get a direct debit collection',
			description: 'Get whether a collection was successful, and the reason if not',
			needsOAuth2: true,
			idField: idField('Collection ID', 'collectionId', 'The UUID of the collection'),
			endpoint: (id) => `sepa/direct_debit_collections/${id}`,
			key: 'direct_debit_collection',
		}),
	],
};
