import { Resource } from '../../types';
import { downloadIbanCertificate } from './downloadIbanCertificate';
import { get } from './get';
import { getAll } from './getAll';

export const bankAccount: Resource = {
	name: 'Bank Account',
	value: 'bankAccount',
	operations: [getAll, get, downloadIbanCertificate],
};
