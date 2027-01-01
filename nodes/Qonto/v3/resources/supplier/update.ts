import { IDataObject, NodeOperationError } from 'n8n-workflow';

import { encodePathSegment, qontoRequest } from '../../../shared';
import { withoutEmpty } from '../../fields';
import { Operation } from '../../types';
import { detailsField, toSupplier } from './fields';
import { supplierIdField } from './get';

/** Groups of fields that can be changed. Everything else in a supplier is read-only. */
const GROUPS = ['tax_identifiers', 'address', 'contact_info', 'e_invoicing', 'payment_details'];

/** Qonto masks these values for some users. Sending a masked value back would overwrite the real one. */
const SENSITIVE: Record<string, string> = { iban: 'IBAN', vat_number: 'VAT Number', tin_number: 'Tax Number' };

function isReadable(name: string, value: unknown): boolean {
	const text = String(value).replace(/\s/g, '').toUpperCase();
	if (name !== 'iban') return /^[A-Z0-9][A-Z0-9./-]*$/.test(text) && !/X{3}/.test(text);

	// The check digits of an IBAN only match if no character was replaced
	if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(text)) return false;
	const digits = (text.slice(4) + text.slice(0, 4)).replace(/[A-Z]/g, (letter) => String(letter.charCodeAt(0) - 55));
	return BigInt(digits) % BigInt(97) === BigInt(1);
}

export const update: Operation = {
	name: 'Update',
	value: 'update',
	action: 'Update a supplier',
	description: 'Change some details of a supplier and keep the others',
	fields: [
		supplierIdField,
		{
			displayName: 'New Name',
			name: 'supplierName',
			type: 'string',
			default: '',
			description: 'Leave empty to keep the current name',
		},
		detailsField('Update Fields', 'Add Field'),
	],
	async execute(itemIndex) {
		const endpoint = `suppliers/${encodePathSegment(this.getNodeParameter('supplierId', itemIndex) as string)}`;
		const changes = toSupplier(this.getNodeParameter('details', itemIndex) as IDataObject);

		// Qonto clears every field that is missing from an update, so start with the current values
		const response = await qontoRequest.call(this, { endpoint, itemIndex });
		const current = (response.supplier ?? response) as IDataObject;

		const supplier = withoutEmpty({
			name: (this.getNodeParameter('supplierName', itemIndex) as string) || current.name,
			currency: changes.currency ?? current.currency,
			default_vat_rate: changes.default_vat_rate ?? current.default_vat_rate,
		});
		for (const group of GROUPS) {
			const kept = withoutEmpty((current[group] ?? {}) as IDataObject);
			const changed = (changes[group] ?? {}) as IDataObject;
			for (const [name, value] of Object.entries(kept)) {
				if (SENSITIVE[name] && !(name in changed) && !isReadable(name, value)) {
					throw new NodeOperationError(
						this.getNode(),
						`Qonto hides the ${SENSITIVE[name]} of this supplier from your user`,
						{
							itemIndex,
							description: `Add the field "${SENSITIVE[name]}" with its full value. Otherwise, the update would delete it. Nothing was changed.`,
						},
					);
				}
			}
			const merged = { ...kept, ...changed };
			if (Object.keys(merged).length > 0) supplier[group] = merged;
		}

		const result = await qontoRequest.call(this, {
			method: 'PUT',
			endpoint,
			body: { supplier },
			itemIndex,
		});
		return result.supplier ?? result;
	},
};
