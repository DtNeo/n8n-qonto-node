import { Resource } from '../../types';
import { cancel } from './cancel';
import { create } from './create';
import { finalize } from './finalize';
import { get } from './get';
import { getAll } from './getAll';
import { getUpload } from './getUpload';
import { importFile } from './importFile';
import { markAsPaid } from './markAsPaid';
import { remove } from './remove';
import { send } from './send';
import { sendByEInvoice } from './sendByEInvoice';
import { unmarkAsPaid } from './unmarkAsPaid';
import { update } from './update';
import { uploadFile } from './uploadFile';

export const clientInvoice: Resource = {
	name: 'Client Invoice',
	value: 'clientInvoice',
	operations: [
		getAll,
		get,
		create,
		update,
		finalize,
		send,
		sendByEInvoice,
		markAsPaid,
		unmarkAsPaid,
		cancel,
		remove,
		importFile,
		uploadFile,
		getUpload,
	],
};
