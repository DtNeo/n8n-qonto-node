import { Resource } from '../../types';
import { createForInvoice, createForItems } from './create';
import { getAll, getPayments } from './getAll';
import { getMethods, getStatus } from './getStatus';
import { deactivate, get } from './single';

export const paymentLink: Resource = {
	name: 'Payment Link',
	value: 'paymentLink',
	operations: [
		getAll,
		get,
		createForInvoice,
		createForItems,
		deactivate,
		getPayments,
		getMethods,
		getStatus,
	],
};
