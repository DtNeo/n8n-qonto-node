import { randomUUID } from 'crypto';

import { IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

/**
 * Idempotency keys of the transfers in one execution. Qonto answers a repeated key with the
 * first response without making another transfer, so two items must never share a key.
 */
export class IdempotencyKeys {
	private usage?: Map<string, number>;

	constructor(
		private readonly context: IExecuteFunctions,
		private readonly itemCount: number,
		private readonly parameterName = 'idempotency_key',
	) {}

	/** The key entered by the user, or a random one if the field is empty. */
	get(itemIndex: number): string {
		const key = this.read(itemIndex);
		if (!key) return randomUUID();

		if ((this.countUsage().get(key) ?? 0) > 1) {
			throw new NodeOperationError(
				this.context.getNode(),
				`The idempotency key "${key}" is used by more than one item`,
				{
					itemIndex,
					description:
						'Qonto would only make the first of these transfers. Use a unique key for each item. No transfer was made for this item.',
				},
			);
		}
		return key;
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
