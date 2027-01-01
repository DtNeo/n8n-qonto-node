import { Resource } from '../../types';
import { get } from './get';
import { getAll } from './getAll';
import { markAsPaid } from './markAsPaid';
import { reject } from './reject';
import { unmarkAsPaid } from './unmarkAsPaid';
import { upload } from './upload';

export const supplierInvoice: Resource = {
	name: 'Supplier Invoice',
	value: 'supplierInvoice',
	operations: [getAll, get, upload, markAsPaid, unmarkAsPaid, reject],
};
