import { qontoRequestAll } from '../../shared';
import { PollingEvent } from '../types';

/** More than the statements of a few months, so that a new one is always among them. */
const LATEST = 100;

export const statementCreated: PollingEvent = {
	name: 'New Statement',
	value: 'statementCreated',
	description: 'When the monthly statement of a bank account is available',
	fields: [],
	memoryInDays: 400,
	// Qonto does not tell when a statement was created
	hasNoDate: true,
	async find({ limit = LATEST }) {
		const statements = await qontoRequestAll.call(this, {
			endpoint: 'statements',
			query: { sort_by: 'period:desc' },
			limit,
		});
		return statements.map((statement) => ({ key: statement.id as string, data: statement }));
	},
};
