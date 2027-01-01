import { IExecuteFunctions, NodeOperationError } from 'n8n-workflow';

import { Operation, Resource } from './types';

/**
 * n8n can offer the node to an AI agent as a tool. What an agent does depends on texts that others
 * write, such as an invoice or an email. Operations marked with `isLockedForAgents` are therefore
 * neither offered nor carried out.
 */

export const withoutLockedOperations = (resources: Resource[]): Resource[] =>
	resources
		.map((resource) => ({
			...resource,
			operations: resource.operations.filter(({ isLockedForAgents }) => !isLockedForAgents),
		}))
		.filter(({ operations }) => operations.length > 0);

/**
 * Whether an agent runs the node. n8n adds "Tool" to the type of a node that it uses as a tool.
 * Agents and MCP servers without a workflow also have their own execution mode.
 */
export const isRunByAgent = (context: IExecuteFunctions): boolean =>
	context.getNode().type.endsWith('Tool') || context.getMode() === 'internal';

/** The editor does not offer these operations, but a workflow can also be edited as text. */
export function stopIfLocked(this: IExecuteFunctions, operation: Operation): void {
	if (!operation.isLockedForAgents || !isRunByAgent(this)) return;
	throw new NodeOperationError(this.getNode(), `AI agents cannot use the operation "${operation.action}"`, {
		description:
			'It moves money or makes that possible. To send money, use "Request > Create Transfer Request", which prepares a transfer that a person approves in the Qonto app.',
	});
}

/** An invoice with a mandate makes Qonto collect the money, so an agent must not add or use one. */
export function stopAtDirectDebit(this: IExecuteFunctions, itemIndex: number, paymentMethods: unknown): void {
	if (!isRunByAgent(this) || !JSON.stringify(paymentMethods ?? null).includes('direct_debit')) return;
	throw new NodeOperationError(this.getNode(), 'AI agents cannot collect an invoice by direct debit', {
		itemIndex,
		description: 'Nothing was changed. A person has to do this.',
	});
}
