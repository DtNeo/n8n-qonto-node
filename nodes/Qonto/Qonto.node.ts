import { INodeTypeBaseDescription, IVersionedNodeType, VersionedNodeType } from 'n8n-workflow';

import { QontoV2 } from './v2/QontoV2.node';
import { QontoV3 } from './v3/QontoV3.node';

export class Qonto extends VersionedNodeType {
	constructor() {
		const baseDescription: INodeTypeBaseDescription = {
			displayName: 'Qonto',
			name: 'qonto',
			icon: 'file:Qonto.svg',
			group: ['output'],
			subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
			description: 'Work with accounts, transactions, attachments and transfers in Qonto',
			defaultVersion: 3.1,
		};

		const version2 = new QontoV2(baseDescription);

		const nodeVersions: IVersionedNodeType['nodeVersions'] = {
			1: version2,
			2: version2,
			3: new QontoV3(baseDescription, 3),
			3.1: new QontoV3(baseDescription, 3.1),
		};

		super(nodeVersions, baseDescription);
	}
}
