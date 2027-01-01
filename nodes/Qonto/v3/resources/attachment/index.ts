import { Resource } from '../../types';
import { get } from './get';
import { getAll } from './getAll';
import { remove } from './remove';
import { removeAll } from './removeAll';
import { upload } from './upload';
import { uploadToTransaction } from './uploadToTransaction';

export const attachment: Resource = {
	name: 'Attachment',
	value: 'attachment',
	operations: [getAll, get, upload, uploadToTransaction, remove, removeAll],
};
