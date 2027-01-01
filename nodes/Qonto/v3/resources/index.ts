import { Resource } from '../types';
import { attachment } from './attachment';
import { bankAccount } from './bankAccount';
import { beneficiary } from './beneficiary';
import { client } from './client';
import { clientInvoice } from './clientInvoice';
import { creditNote } from './creditNote';
import { internalTransfer } from './internalTransfer';
import { label } from './label';
import { membership } from './membership';
import { organization } from './organization';
import { product } from './product';
import { quote } from './quote';
import { request } from './request';
import { statement } from './statement';
import { supplier } from './supplier';
import { supplierInvoice } from './supplierInvoice';
import { transaction } from './transaction';
import { transfer } from './transfer';

/** Everything the node offers, in the order of the editor. */
export const resources: Resource[] = [
	attachment,
	bankAccount,
	beneficiary,
	client,
	clientInvoice,
	creditNote,
	internalTransfer,
	label,
	membership,
	organization,
	product,
	quote,
	request,
	transfer,
	statement,
	supplier,
	supplierInvoice,
	transaction,
];
