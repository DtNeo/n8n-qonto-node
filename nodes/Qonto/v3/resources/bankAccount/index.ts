import { Resource } from '../../types';
import { downloadIbanCertificate } from './downloadIbanCertificate';
import { get } from './get';
import { getAll } from './getAll';
import { close, create, update } from './save';

export const bankAccount: Resource = {
	name: 'Bank Account',
	value: 'bankAccount',
	operations: [getAll, get, create, update, close, downloadIbanCertificate],
};
