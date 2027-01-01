import { IDataObject, IExecuteFunctions, INodeProperties, NodeOperationError } from 'n8n-workflow';

import { qontoRequestAll, toCalendarDate } from '../shared';
import { parseJson } from './documents';
import { withoutEmpty } from './fields';
import { Payee, readIban, toList } from './payments';
import { beneficiaryField, toId } from './searchFields';

/** A list of transfers that are sent or requested together. */

const MAX_TRANSFERS = 400;

export const transferListFields: INodeProperties[] = [
	{
		displayName: 'Specify Transfers',
		name: 'transfersSource',
		type: 'options',
		options: [
			{ name: 'Using Fields Below', value: 'fields' },
			{ name: 'Using JSON', value: 'json' },
		],
		default: 'fields',
	},
	{
		displayName: 'Transfers',
		name: 'transfers',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Transfer',
		default: {},
		displayOptions: { show: { transfersSource: ['fields'] } },
		options: [
			{
				displayName: 'Transfer',
				name: 'transfer',
				values: [
					{ displayName: 'Amount (EUR)', name: 'amount', type: 'string', required: true, default: '', placeholder: 'e.g. 1250.50' },
					beneficiaryField({
						name: 'beneficiary_id',
						required: false,
						description: 'If you select one, leave the name and the IBAN empty',
					}),
					{ displayName: 'Payee IBAN', name: 'iban', type: 'string', default: '' },
					{ displayName: 'Payee Name', name: 'name', type: 'string', default: '' },
					{
						displayName: 'Reference',
						name: 'reference',
						type: 'string',
						required: true,
						default: '',
						description: 'The text shown on the transfer, at most 140 characters',
					},
				],
			},
		],
	},
	{
		displayName: 'Transfers (JSON)',
		name: 'transfersJson',
		type: 'json',
		required: true,
		default: '',
		displayOptions: { show: { transfersSource: ['json'] } },
		placeholder: '[{ "name": "Acme", "iban": "DE89...", "amount": "12.50", "reference": "Invoice 1" }]',
		description:
			'A list, for example from an Aggregate node. Each entry has an "amount", a "reference" and either a "beneficiary_id" or a "name" and an "iban". It can also have a list of "attachment_ids" and, in a bulk transfer, a "note" and a "scheduled_date".',
	},
];

export interface ListedTransfer {
	payee: Payee;
	amount: string;
	reference: string;
	attachmentIds: string[];
	/** Fields that only some operations use. */
	note?: string;
	scheduledDate?: string;
}

/** Read and check all transfers. Nothing is sent if one of them is wrong. */
export async function readTransfers(this: IExecuteFunctions, itemIndex: number): Promise<ListedTransfer[]> {
	const entries: IDataObject[] =
		this.getNodeParameter('transfersSource', itemIndex) === 'json'
			? parseJson.call(this, this.getNodeParameter('transfersJson', itemIndex), 'Transfers (JSON)', itemIndex)
			: ((this.getNodeParameter('transfers', itemIndex) as { transfer?: IDataObject[] }).transfer ?? []);

	if (!Array.isArray(entries) || entries.length === 0 || entries.length > MAX_TRANSFERS) {
		throw new NodeOperationError(this.getNode(), `Enter between 1 and ${MAX_TRANSFERS} transfers`, {
			itemIndex,
		});
	}

	const transfers = entries.map((entry, index) => {
		const fail = (message: string): never => {
			throw new NodeOperationError(this.getNode(), `Transfer ${index + 1}: ${message}`, {
				itemIndex,
				description: 'No transfer of the list was sent.',
			});
		};
		const text = (name: string) => String(entry?.[name] ?? '').trim();
		const amount = text('amount');
		if (!/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0) fail(`"${amount}" is not a valid amount`);
		if (!text('reference')) fail('The reference is missing');

		const beneficiaryId = toId(entry?.beneficiary_id);
		if (beneficiaryId && (text('name') || text('iban'))) {
			fail('Enter either a beneficiary ID, or a name and an IBAN');
		}
		const details = { name: text('name'), iban: '' };
		if (!beneficiaryId) {
			if (!details.name) fail('The name of the payee is missing');
			try {
				details.iban = readIban.call(this, entry.iban, itemIndex);
			} catch (error) {
				fail(error.message);
			}
		}
		return {
			beneficiaryId,
			details,
			amount,
			reference: text('reference'),
			attachmentIds: Array.isArray(entry.attachment_ids)
				? (entry.attachment_ids as string[])
				: toList(entry.attachment_ids),
			note: text('note') || undefined,
			scheduledDate: entry.scheduled_date
				? toCalendarDate(entry.scheduled_date, this.getTimezone())
				: undefined,
		};
	});

	// One list needs fewer requests than reading each beneficiary on its own
	const beneficiaries = new Map<string, IDataObject>();
	if (transfers.some(({ beneficiaryId }) => beneficiaryId)) {
		const list = await qontoRequestAll.call(this, {
			endpoint: 'sepa/beneficiaries',
			key: 'beneficiaries',
			itemIndex,
		});
		for (const beneficiary of list) beneficiaries.set(beneficiary.id as string, beneficiary);
	}

	return transfers.map(({ beneficiaryId, details, ...transfer }, index) => {
		if (!beneficiaryId) return { ...transfer, payee: { ...details, target: { beneficiary: details } } };
		const beneficiary = beneficiaries.get(beneficiaryId);
		if (!beneficiary) {
			throw new NodeOperationError(
				this.getNode(),
				`Transfer ${index + 1}: There is no beneficiary with the ID "${beneficiaryId}"`,
				{ itemIndex, description: 'No transfer of the list was sent.' },
			);
		}
		return {
			...transfer,
			payee: {
				name: beneficiary.name as string,
				iban: beneficiary.iban as string,
				target: { beneficiary_id: beneficiaryId },
			},
		};
	});
}

/** The fields of a transfer that may be empty, in the format of Qonto. */
export const toOptionalFields = ({ attachmentIds }: ListedTransfer): IDataObject =>
	withoutEmpty({ attachment_ids: attachmentIds });
