import { Resource } from '../types';
import { attachment } from './attachment';
import { bankAccount } from './bankAccount';
import { beneficiary } from './beneficiary';
import { bulkTransfer } from './bulkTransfer';
import { card } from './card';
import { cashFlowCategory } from './cashFlowCategory';
import { cashFlowScenario } from './cashFlowScenario';
import { cashFlowTarget } from './cashFlowTarget';
import { client } from './client';
import { clientInvoice } from './clientInvoice';
import { creditNote } from './creditNote';
import { directDebit } from './directDebit';
import { directDebitCollection } from './directDebitCollection';
import { directDebitMandate } from './directDebitMandate';
import { insuranceContract } from './insuranceContract';
import { internalTransfer } from './internalTransfer';
import { internationalBeneficiary } from './internationalBeneficiary';
import { internationalTransfer } from './internationalTransfer';
import { invoicingSettings } from './invoicingSettings';
import { label } from './label';
import { membership } from './membership';
import { organization } from './organization';
import { paymentLink } from './paymentLink';
import { product } from './product';
import { quote } from './quote';
import { recurringInvoice } from './recurringInvoice';
import { recurringTransfer } from './recurringTransfer';
import { reminder } from './reminder';
import { request } from './request';
import { statement } from './statement';
import { supplier } from './supplier';
import { supplierInvoice } from './supplierInvoice';
import { team } from './team';
import { transaction } from './transaction';
import { transfer } from './transfer';

/** Everything the node offers, in the order of the editor. */
export const resources: Resource[] = [
	attachment,
	bankAccount,
	beneficiary,
	bulkTransfer,
	card,
	cashFlowCategory,
	cashFlowScenario,
	cashFlowTarget,
	client,
	clientInvoice,
	creditNote,
	directDebit,
	directDebitCollection,
	directDebitMandate,
	insuranceContract,
	internalTransfer,
	internationalBeneficiary,
	internationalTransfer,
	invoicingSettings,
	label,
	membership,
	organization,
	paymentLink,
	reminder,
	product,
	quote,
	recurringInvoice,
	recurringTransfer,
	request,
	transfer,
	statement,
	supplier,
	supplierInvoice,
	team,
	transaction,
];
