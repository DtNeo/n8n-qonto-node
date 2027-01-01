import { idField } from '../../fields';

export const attachmentIdField = idField('Attachment ID', 'attachmentId', 'The UUID of the attachment');

export const transactionIdField = idField(
	'Transaction ID',
	'transactionId',
	'The UUID in the field "ID" of a transaction',
);
