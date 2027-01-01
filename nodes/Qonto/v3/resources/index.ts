import { Resource } from '../types';
import { attachment } from './attachment';
import { bankAccount } from './bankAccount';
import { internalTransfer } from './internalTransfer';
import { label } from './label';
import { membership } from './membership';
import { organization } from './organization';
import { request } from './request';
import { statement } from './statement';
import { supplier } from './supplier';
import { supplierInvoice } from './supplierInvoice';
import { transaction } from './transaction';

/** Everything the node offers, in the order of the editor. */
export const resources: Resource[] = [
	attachment,
	bankAccount,
	internalTransfer,
	label,
	membership,
	organization,
	request,
	statement,
	supplier,
	supplierInvoice,
	transaction,
];
