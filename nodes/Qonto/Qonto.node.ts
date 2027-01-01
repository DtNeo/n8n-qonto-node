import { INodeTypeBaseDescription, IVersionedNodeType, VersionedNodeType } from 'n8n-workflow';

import { QontoV2 } from './v2/QontoV2.node';

export class Qonto extends VersionedNodeType {
	constructor() {
		const baseDescription: INodeTypeBaseDescription = {
			displayName: 'Qonto',
			name: 'qonto',
			icon: 'file:Qonto.svg',
			group: ['output'],
			subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
			description: 'Consume Qonto API',
			defaultVersion: 2,
		};

		const version2 = new QontoV2(baseDescription);

		const nodeVersions: IVersionedNodeType['nodeVersions'] = {
			1: version2,
			2: version2,
		};

		super(nodeVersions, baseDescription);
	}
}
