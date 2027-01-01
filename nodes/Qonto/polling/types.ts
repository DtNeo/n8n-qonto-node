import { IDataObject, INodeProperties, IPollFunctions } from 'n8n-workflow';

/** Something that may have happened since the last poll. */
export interface Occurrence {
	/** Identifies the occurrence, so that it is reported only once. */
	key: string;
	/** When it happened, as a date-time of Qonto. Left out by events that have no date. */
	occurredAt?: string;
	data: IDataObject;
}

export interface Range {
	/** Start of the period to look at, in UTC. Undefined while testing in the editor. */
	updatedAfter?: string;
	/** Maximum number of entries to read while testing in the editor. */
	limit?: number;
}

export interface PollingEvent {
	name: string;
	value: string;
	description: string;
	fields: INodeProperties[];
	/**
	 * How long an occurrence is remembered, in days. An object that is changed again within this
	 * time is not reported twice, and one that is older is not reported as new.
	 */
	memoryInDays: number;
	/**
	 * Set if Qonto provides no date for the event. What exists on activation is then remembered, and
	 * everything that is not remembered is new.
	 */
	hasNoDate?: boolean;
	/** Find candidates. Those that are too old or already known are removed afterwards. */
	find(this: IPollFunctions, range: Range): Promise<Occurrence[]>;
}
