import { INodeProperties } from 'n8n-workflow';

import { PollingEvent } from './types';

/** Show each field for the events that use it. Events that share a field also share its value. */
export function mergeEventFields(events: PollingEvent[]): INodeProperties[] {
	const fields = new Set(events.flatMap((event) => event.fields));
	return [...fields].map((field) => ({
		...field,
		displayOptions: {
			...field.displayOptions,
			show: {
				...field.displayOptions?.show,
				event: events.filter((event) => event.fields.includes(field)).map(({ value }) => value),
			},
		},
	}));
}
