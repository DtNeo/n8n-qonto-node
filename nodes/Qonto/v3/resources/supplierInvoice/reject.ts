import { encodePathSegment, qontoRequest } from '../../../shared';
import { withoutEmpty } from '../../fields';
import { readId } from '../../searchFields';
import { Operation } from '../../types';
import { supplierInvoiceIdField } from './fields';

export const reject: Operation = {
	name: 'Reject',
	value: 'reject',
	action: 'Reject a supplier invoice',
	description: 'Reject a supplier invoice with a reason',
	fields: [
		supplierInvoiceIdField,
		{
			displayName: 'Reason',
			name: 'declinedNote',
			type: 'string',
			required: true,
			default: '',
			description: 'A note that explains why the invoice is rejected',
		},
		{
			displayName: 'Reason Code (France)',
			name: 'reasonCode',
			type: 'options',
			options: [
				{ name: 'Address Error', value: 'ADR_ERR' },
				{ name: 'Calculation Error', value: 'CALCUL_ERR' },
				{ name: 'Contract Terminated', value: 'CONTRAT_TERM' },
				{ name: 'Double Invoicing', value: 'DOUBLE_FACT' },
				{ name: 'Duplicate Invoice', value: 'DOUBLON' },
				{ name: 'Incomplete Issuer Data', value: 'EMMET_INC' },
				{ name: 'Incomplete Transaction Data', value: 'TRANSAC_INC' },
				{ name: 'Missing Contract Reference', value: 'REF_CT_ABSENT' },
				{ name: 'None', value: '' },
				{ name: 'Not Compliant', value: 'NON_CONFORME' },
				{ name: 'Order Error', value: 'CMD_ERR' },
				{ name: 'Total Amount Error', value: 'MONTANTTOTAL_ERR' },
				{ name: 'VAT Rate Error', value: 'TX_TVA_ERR' },
				{ name: 'Wrong Recipient', value: 'DEST_ERR' },
			],
			default: '',
			description: 'The official code for rejecting French e-invoices',
		},
	],
	async execute(itemIndex) {
		const id = readId(this, 'supplierInvoiceId', itemIndex);
		return await qontoRequest.call(this, {
			method: 'POST',
			endpoint: `supplier_invoices/${encodePathSegment(id)}/reject`,
			body: {
				supplier_invoice: withoutEmpty({
					declined_note: this.getNodeParameter('declinedNote', itemIndex) as string,
					declined_reason_code: this.getNodeParameter('reasonCode', itemIndex) as string,
				}),
			},
			itemIndex,
		});
	},
};
