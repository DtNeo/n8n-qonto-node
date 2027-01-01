import { PollingEvent } from '../types';
import { attachmentAdded, transactionCreated, transactionUpdated } from './transactions';

/** Everything the polling trigger offers, in the order of the editor. */
export const events: PollingEvent[] = [attachmentAdded, transactionUpdated, transactionCreated];
