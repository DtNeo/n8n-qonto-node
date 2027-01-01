import { IDataObject, IPollFunctions } from 'n8n-workflow';

import { Occurrence, PollingEvent } from './types';

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** Look back further than the last poll, because Qonto may show a change with a delay. */
const OVERLAP = 5 * MINUTE;

const SAMPLE_SIZE = 3;

interface State {
	/** Event and filters the state belongs to. */
	configuration: string;
	startedAt: number;
	lastPoll: number;
	/** Reported occurrences by key, with the time they happened. */
	known: Record<string, number>;
}

/**
 * Return what happened since the last poll. The state is only changed after all requests
 * succeeded, so a failed poll is made up for by the next one.
 */
export async function pollEvent(
	this: IPollFunctions,
	event: PollingEvent,
	configuration: IDataObject,
): Promise<IDataObject[]> {
	if (this.getMode() === 'manual') {
		const samples = await event.find.call(this, { limit: SAMPLE_SIZE });
		return samples.slice(0, SAMPLE_SIZE).map(({ data }) => data);
	}

	const now = Date.now();
	const staticData = this.getWorkflowStaticData('node');
	const state = staticData.state as unknown as State | undefined;
	const serialized = JSON.stringify(configuration);

	if (state?.configuration !== serialized) {
		// Start from now when the workflow is activated or the event or its filters change
		const existing = event.hasNoDate ? await event.find.call(this, {}) : [];
		const known = Object.fromEntries(existing.map(({ key }) => [key, now]));
		const initial: State = { configuration: serialized, startedAt: now, lastPoll: now, known };
		staticData.state = initial as unknown as IDataObject;
		return [];
	}

	const occurrences = await event.find.call(this, {
		updatedAfter: new Date(state.lastPoll - OVERLAP).toISOString(),
	});

	const memory = event.memoryInDays * DAY;
	const earliest = Math.max(state.startedAt, state.lastPoll - memory);
	const known = { ...state.known };
	const reported: Occurrence[] = [];

	for (const occurrence of occurrences) {
		const isKnown = occurrence.key in known;
		const time = event.hasNoDate ? now : Date.parse(occurrence.occurredAt ?? '');
		// Without a date, an entry must be remembered for as long as Qonto lists it
		if (event.hasNoDate) known[occurrence.key] = now;
		if (isKnown || !(time >= earliest)) continue;
		known[occurrence.key] = time;
		reported.push(occurrence);
	}

	staticData.state = {
		...state,
		lastPoll: now,
		known: Object.fromEntries(Object.entries(known).filter(([, time]) => time >= now - memory)),
	} as unknown as IDataObject;

	return reported.map(({ data }) => data);
}
