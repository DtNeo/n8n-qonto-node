import { IDataObject, INodePropertyOptions } from 'n8n-workflow';

/**
 * Everything the webhook trigger offers. The value is the event type of Qonto without "v1/",
 * followed by the event if Qonto distinguishes several that are useful on their own.
 * The description names the scope if it is not "organization.read".
 */
export const webhookEvents: INodePropertyOptions[] = [
	{ name: 'Bank Account Changed', value: 'accounts', description: 'When an account is created or updated' },
	{ name: 'Beneficiary Created', value: 'beneficiaries.created' },
	{ name: 'Beneficiary Deleted', value: 'beneficiaries.deleted' },
	{ name: 'Beneficiary Updated', value: 'beneficiaries.updated' },
	{
		name: 'Card Changed',
		value: 'cards',
		description: 'When a card is created, activated, locked or changed. Needs the scope "card.read".',
	},
	{ name: 'Client Created', value: 'clients.created' },
	{ name: 'Client Deleted', value: 'clients.deleted' },
	{
		name: 'Client Invoice Changed',
		value: 'client-invoices',
		description:
			'When a client invoice is created or updated, for example when it is paid. Needs the scope "client_invoices.read".',
	},
	{ name: 'Client Updated', value: 'clients.updated' },
	{
		name: 'Direct Debit Collection Changed',
		value: 'sepa-direct-debit-collections',
		description: 'When a collection completes, fails or is returned. Needs the scope "sepa_direct_debit.read".',
	},
	{
		name: 'Direct Debit Mandate Accepted',
		value: 'sepa-direct-debit-mandates',
		description: 'When a debtor signs a mandate. Needs the scope "sepa_direct_debit.read".',
	},
	{ name: 'Member Created', value: 'memberships.created' },
	{ name: 'Member Updated', value: 'memberships.updated' },
	{
		name: 'Organization Closed',
		value: 'organizations',
		description: 'When the organization is suspended or deactivated',
	},
	{
		name: 'Payment Link Changed',
		value: 'payment-links',
		description: 'When a payment link is created or updated. Needs the scope "payment_link.read".',
	},
	{ name: 'Product Created', value: 'products.created' },
	{ name: 'Product Deleted', value: 'products.deleted' },
	{ name: 'Product Updated', value: 'products.updated' },
	{
		name: 'Recurring Transfer Changed',
		value: 'recurring-transfers',
		description: 'When a recurring transfer is created or canceled',
	},
	{
		name: 'Terminal Payment Changed',
		value: 'terminal-payments',
		description: 'When a card payment is authorized or refused. Needs the scope "terminal.read".',
	},
	{ name: 'Transaction Created', value: 'transactions.created' },
	{
		name: 'Transaction Updated',
		value: 'transactions.updated',
		description: 'When a transaction changes, for example its note or its attachments',
	},
	{ name: 'Transfer Canceled', value: 'transfers.canceled' },
	{ name: 'Transfer Created', value: 'transfers.created' },
	{ name: 'Transfer Declined', value: 'transfers.declined' },
	{
		name: 'Transfer Processing',
		value: 'transfers.processing',
		description: 'When the amount was taken from the account, but not sent yet',
	},
	{ name: 'Transfer Settled', value: 'transfers.settled' },
];

/** The event types to subscribe to, which Qonto does not split into single events. */
export const toEventTypes = (events: string[]): string[] =>
	[...new Set(events.map((event) => `v1/${event.split('.')[0]}`))].sort();

/** Whether the user selected the event that Qonto sent. */
export function isSelected(events: string[], payload: IDataObject): boolean {
	const type = String(payload.type ?? '').replace(/^v1\//, '');
	// The examples of Qonto contain "created", but the lists of events "transactions.created"
	const event = String((payload.data as IDataObject | undefined)?.event ?? '').split('.').pop();
	return events.some((selected) => {
		const [selectedType, selectedEvent] = selected.split('.');
		// An event without a name cannot be told apart, so it is better to report it
		return selectedType === type && (!selectedEvent || !event || selectedEvent === event);
	});
}
