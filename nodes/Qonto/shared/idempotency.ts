import { createHash, randomUUID } from 'crypto';

import { IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

/**
 * Idempotency keys of the requests in one execution. Qonto answers a repeated key with the
 * first response without processing the request again, so two items must never share a key.
 */
export class IdempotencyKeys {
	private usage?: Map<string, number>;

	constructor(
		private readonly context: IExecuteFunctions,
		private readonly itemCount: number,
		private readonly parameterName = 'idempotency_key',
		/** Use the same key if n8n repeats the node after an error ("Retry On Fail"). */
		private readonly keepOnRetry = false,
	) {}

	/** The key entered by the user, or a generated one if the field is empty. */
	get(itemIndex: number): string {
		const key = this.read(itemIndex);
		if (!key) return this.generate(itemIndex);

		if ((this.countUsage().get(key) ?? 0) > 1) {
			throw new NodeOperationError(
				this.context.getNode(),
				`The idempotency key "${key}" is used by more than one item`,
				{
					itemIndex,
					description:
						'Qonto would only process the first of these requests. Use a unique key for each item. Nothing was sent for this item.',
				},
			);
		}
		return key;
	}

	/** A retry has the same execution, run and item. Every other request differs in one of them. */
	private generate(itemIndex: number): string {
		const executionId = this.keepOnRetry ? this.context.getExecutionId() : undefined;
		if (!executionId) return randomUUID();

		const { $runIndex: runIndex } = this.context.getWorkflowDataProxy(itemIndex);
		const source = [
			this.context.getInstanceId(),
			this.context.getWorkflow().id,
			executionId,
			this.context.getNode().id,
			runIndex,
			itemIndex,
		];
		return createHash('sha256').update(JSON.stringify(source)).digest('hex');
	}

	private countUsage(): Map<string, number> {
		if (!this.usage) {
			this.usage = new Map();
			for (let i = 0; i < this.itemCount; i++) {
				try {
					const key = this.read(i);
					this.usage.set(key, (this.usage.get(key) ?? 0) + 1);
				} catch {
					// An item with an invalid key fails on its own when it is processed
				}
			}
		}
		return this.usage;
	}

	private read(itemIndex: number): string {
		return String(this.context.getNodeParameter(this.parameterName, itemIndex, '') ?? '').trim();
	}
}

/** Convert a key to a UUID, which some endpoints need. The same key always leads to the same UUID. */
export function toUuid(key: string): string {
	if (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(key)) return key;
	const hash = createHash('sha256').update(key).digest('hex');
	const variant = ((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16);
	return [hash.slice(0, 8), hash.slice(8, 12), `8${hash.slice(13, 16)}`, variant + hash.slice(17, 20), hash.slice(20, 32)].join('-');
}
