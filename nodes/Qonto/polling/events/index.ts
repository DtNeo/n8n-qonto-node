import { PollingEvent } from '../types';
import { supplierInvoiceCreated, supplierInvoiceUpdated } from './supplierInvoices';
import { attachmentAdded, transactionCreated, transactionUpdated } from './transactions';

/** Everything the polling trigger offers, in the order of the editor. */
export const events: PollingEvent[] = [
	attachmentAdded,
	supplierInvoiceUpdated,
	transactionUpdated,
	supplierInvoiceCreated,
	transactionCreated,
];
