import { PollingEvent } from '../types';
import { clientInvoiceCreated, clientInvoiceUpdated } from './clientInvoices';
import { requestCreated } from './requests';
import { statementCreated } from './statements';
import { supplierInvoiceCreated, supplierInvoiceUpdated } from './supplierInvoices';
import { attachmentAdded, transactionCreated, transactionUpdated } from './transactions';

/** Everything the polling trigger offers, in the order of the editor. */
export const events: PollingEvent[] = [
	attachmentAdded,
	clientInvoiceCreated,
	clientInvoiceUpdated,
	supplierInvoiceUpdated,
	transactionUpdated,
	requestCreated,
	statementCreated,
	supplierInvoiceCreated,
	transactionCreated,
];
