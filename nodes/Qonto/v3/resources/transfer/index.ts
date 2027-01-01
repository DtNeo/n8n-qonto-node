import { Resource } from '../../types';
import { cancel } from './cancel';
import { create } from './create';
import { downloadProof } from './downloadProof';
import { get } from './get';
import { getAll } from './getAll';
import { verifyPayee } from './verifyPayee';

export const transfer: Resource = {
	name: 'SEPA Transfer',
	value: 'transfer',
	operations: [getAll, get, create, cancel, downloadProof, verifyPayee],
};
