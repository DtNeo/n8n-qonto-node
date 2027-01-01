import { IDataObject, IExecuteFunctions, INodeExecutionData, INodeProperties } from 'n8n-workflow';

export const inputFileField: INodeProperties = {
	displayName: 'Input Data Field Name',
	name: 'binaryPropertyName',
	type: 'string',
	required: true,
	default: 'data',
	hint: 'The name of the input field containing the file to upload',
	description: 'Qonto accepts PDF, JPEG and PNG files',
};

export const outputFileField: INodeProperties = {
	displayName: 'Put Output File in Field',
	name: 'outputPropertyName',
	type: 'string',
	required: true,
	default: 'data',
	hint: 'The name of the output field to put the file in',
};

export const downloadFields: INodeProperties[] = [
	{
		displayName: 'Download File',
		name: 'download',
		type: 'boolean',
		default: false,
		description: 'Whether to add the file to the output. The download link of Qonto expires after 30 minutes.',
	},
	{ ...outputFileField, displayOptions: { show: { download: [true] } } },
];

/** Build a form with the file of an input item. */
export async function readInputFile(this: IExecuteFunctions, itemIndex: number): Promise<FormData> {
	const property = this.getNodeParameter('binaryPropertyName', itemIndex) as string;
	const { fileName, mimeType } = this.helpers.assertBinaryData(itemIndex, property);
	const content = await this.helpers.getBinaryDataBuffer(itemIndex, property);

	const form = new FormData();
	form.append('file', new Blob([new Uint8Array(content)], { type: mimeType }), fileName ?? 'attachment');
	return form;
}

/** Build an item with a file in the output field selected by the user. */
export async function toFileItem(
	this: IExecuteFunctions,
	itemIndex: number,
	json: IDataObject,
	content: ArrayBuffer | Buffer,
	file: { name: string; mimeType: string },
): Promise<INodeExecutionData> {
	const property = this.getNodeParameter('outputPropertyName', itemIndex) as string;
	return {
		json,
		binary: {
			[property]: await this.helpers.prepareBinaryData(
				Buffer.from(content as ArrayBuffer),
				file.name,
				file.mimeType,
			),
		},
	};
}

/** Return the data as an item, together with the file if "Download File" is turned on. */
export async function withDownload(
	this: IExecuteFunctions,
	itemIndex: number,
	json: IDataObject,
	file: { url: unknown; name: unknown; mimeType: unknown },
): Promise<IDataObject | INodeExecutionData> {
	if (!(this.getNodeParameter('download', itemIndex) as boolean)) return json;

	// The link is already signed, so it must not receive the Qonto credentials
	const content = await this.helpers.httpRequest({
		method: 'GET',
		url: String(file.url),
		encoding: 'arraybuffer',
	});
	return await toFileItem.call(this, itemIndex, json, content, {
		name: file.name as string,
		mimeType: file.mimeType as string,
	});
}
