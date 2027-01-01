import { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';

import { IdempotencyKeys } from '../shared';
import { SentPayments } from './duplicates';

/** State shared by all items of one execution. */
export interface ExecutionState {
	idempotencyKeys: IdempotencyKeys;
	sentPayments: SentPayments;
}

/** One operation: what the editor shows and what the node does, side by side. */
export interface Operation {
	name: string;
	value: string;
	/** Shown in the list of actions, for example "Get a transaction". */
	action: string;
	description: string;
	/** Qonto does not accept an API key for this operation. */
	needsOAuth2?: boolean;
	/** The operation moves money or gives somebody access to money. */
	isLockedForAgents?: boolean;
	/** Fields of this operation. They are only shown while it is selected. */
	fields: INodeProperties[];
	execute(
		this: IExecuteFunctions,
		itemIndex: number,
		state: ExecutionState,
	): Promise<IDataObject | IDataObject[] | INodeExecutionData>;
}

export interface Resource {
	name: string;
	value: string;
	/** The first operation is selected by default. */
	operations: Operation[];
}
