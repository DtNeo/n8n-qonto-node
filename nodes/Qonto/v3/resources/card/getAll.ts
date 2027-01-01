import { IDataObject } from 'n8n-workflow';

import { qontoRequestAll } from '../../../shared';
import { filtersField, getLimit, returnAllFields, withoutEmpty } from '../../fields';
import { readText } from '../../operations';
import { Operation } from '../../types';

export const getAll: Operation = {
	name: 'Get Many',
	value: 'getAll',
	action: 'Get many cards',
	description: 'Get the cards with their limits and the amounts already spent',
	needsOAuth2: true,
	fields: [
		...returnAllFields,
		filtersField([
			{
				displayName: 'Bank Account Names or IDs',
				name: 'bankAccountIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getBankAccounts' },
				default: [],
				description:
					'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Card Types',
				name: 'levels',
				type: 'multiOptions',
				options: [
					{ name: 'Advertising', value: 'advertising' },
					{ name: 'Flash', value: 'flash' },
					{ name: 'Metal', value: 'metal' },
					{ name: 'Mirror', value: 'mirror' },
					{ name: 'Plus', value: 'plus' },
					{ name: 'Standard', value: 'standard' },
					{ name: 'Ultra', value: 'ultra' },
					{ name: 'Virtual', value: 'virtual' },
					{ name: 'Virtual Partner', value: 'virtual_partner' },
				],
				default: [],
			},
			{
				displayName: 'Holder Names or IDs',
				name: 'holderIds',
				type: 'multiOptions',
				typeOptions: { loadOptionsMethod: 'getMembers' },
				default: [],
				description:
					'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
			},
			{
				displayName: 'Search',
				name: 'search',
				type: 'string',
				default: '',
				description: 'Text such as the name of the holder, the nickname or the last digits of the card',
			},
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				options: [
					{ name: 'Abusive', value: 'abusive' },
					{ name: 'Active', value: 'live' },
					{ name: 'Discarded', value: 'discarded' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Locked', value: 'paused' },
					{ name: 'Lost', value: 'lost' },
					{ name: 'Lost in Shipping', value: 'shipped_lost' },
					{ name: 'On Hold', value: 'onhold' },
					{ name: 'Order Canceled', value: 'order_canceled' },
					{ name: 'Pending', value: 'pending' },
					{ name: 'PIN Blocked', value: 'pin_blocked' },
					{ name: 'Pre-Expired', value: 'pre_expired' },
					{ name: 'Stolen', value: 'stolen' },
				],
				default: ['live'],
			},
		]),
		{
			displayName: 'Sort By',
			name: 'sortBy',
			type: 'options',
			options: [
				{ name: 'Created Date (Newest First)', value: 'created_at:desc' },
				{ name: 'Created Date (Oldest First)', value: 'created_at:asc' },
				{ name: 'Last Activity (Newest First)', value: 'last_activity_at:desc' },
				{ name: 'Last Activity (Oldest First)', value: 'last_activity_at:asc' },
				{ name: 'Nickname (A to Z)', value: 'nickname:asc' },
				{ name: 'Status', value: 'status:asc' },
			],
			default: 'status:asc',
		},
	],
	async execute(itemIndex) {
		const filters = this.getNodeParameter('filters', itemIndex) as IDataObject;
		return await qontoRequestAll.call(this, {
			endpoint: 'cards',
			query: withoutEmpty({
				query: filters.search,
				statuses: filters.statuses,
				holder_ids: filters.holderIds,
				bank_account_ids: filters.bankAccountIds,
				card_levels: filters.levels,
				sort_by: readText(this, 'sortBy', itemIndex),
			}),
			limit: getLimit.call(this, itemIndex),
			itemIndex,
		});
	},
};
