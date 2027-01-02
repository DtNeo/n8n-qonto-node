# Changelog

## Unreleased

## 3.1.1 - 2027-01-02

The first version 3 on npm. The nodes work as in 3.1.0. You can now install and update the package in n8n under **Settings > Community Nodes**. If you installed it with commands before, see [Installation with commands](https://github.com/DtNeo/n8n-qonto-node/blob/v3.1.1/README.md#installation-with-commands).

If you update from 0.2.0, read [Upgrade to version 3](https://github.com/DtNeo/n8n-qonto-node/blob/v3.1.1/docs/upgrade-to-version-3.md) first. Existing workflows stay on version 2 of the node.

## 3.1.0 - 2027-01-01

Existing workflows keep their behavior. New nodes use version 3.1 of the node. To update, run the command under [Installation](https://github.com/DtNeo/n8n-qonto-node/blob/v3.1.0/README.md#installation) and restart n8n.

### New

- **Protection against double transfers:** Before it sends money, the node looks for a transfer with the same payee, amount and reference, and does not send it again. It also recognizes references that Qonto stores without accents and special characters. If it cannot check this, it sends nothing. New nodes do this by default. In existing nodes of version 3, turn it on under **If the Transfer Already Exists**. See [Avoiding double transfers](https://github.com/DtNeo/n8n-qonto-node/blob/v3.1.0/README.md#avoiding-double-transfers).
- **Lists with a search** for clients, suppliers, beneficiaries, client invoices and supplier invoices, instead of copying IDs. You can still enter an ID. Existing nodes keep their text fields.
- **Use by AI agents:** The node is available as a tool. Agents cannot use operations that move money or give access to it, such as transfers, approvals and cards. See [Use by AI agents](https://github.com/DtNeo/n8n-qonto-node/blob/v3.1.0/README.md#use-by-ai-agents).
- **Simplify:** An option of the **Get** and **Get Many** operations of twelve resources that returns only the most important fields. It is off by default.
- **International transfers** with quotes, beneficiaries and the data that each country requires. They need OAuth2 with the scope `international_transfer.write`. Qonto marks these endpoints as beta.
- **Direct debits** with their mandates and collections. They need OAuth2 with the scopes `sepa_direct_debit.read` and `sepa_direct_debit.write`, and you have to activate them in the Qonto app first.

### Not tested with a real account

- International transfers and direct debits were only tested with a mocked Qonto API. Try them with a small amount first.

## 3.0.1 - 2027-01-01

Fixes two problems in 3.0.0. To update, run the command under [Installation](https://github.com/DtNeo/n8n-qonto-node/blob/v3.0.1/README.md#installation) and restart n8n.

### Fixed

- **Statement > Get Many** works with the filters **Period After** and **Period Before**. Before, Qonto rejected the format of the dates. Each filter now also works without the other.
- The installation command in the README no longer installs parts of n8n next to the node. Together with some other community packages, they kept n8n from starting.

## 3.0.0 - 2027-01-01

Version 3 of the Qonto node with 156 operations, two triggers and OAuth2.

### Before you update

- Node.js 24 is now the lowest supported version, as in n8n itself.
- Existing workflows stay on version 2 of the node, and new nodes use version 3. See [Upgrade to version 3](https://github.com/DtNeo/n8n-qonto-node/blob/v3.0.0/docs/upgrade-to-version-3.md). 24 of the 46 operations of version 2 still do not work, but version 3 replaces them.
- This version is available on GitHub, not on npm. See [Installation](https://github.com/DtNeo/n8n-qonto-node/blob/v3.0.0/README.md#installation).

### New

- **Qonto node, version 3**, with transactions, attachments, bank accounts, statements, labels, members, requests, suppliers, supplier invoices, clients, products, client invoices, credit notes, quotes, recurring invoices, invoicing settings, cash flow planning, teams, payment links, payment reminders, cards, insurance contracts, the organization, beneficiaries, and internal, SEPA, recurring and bulk transfers. Transfers to others check the name of the payee and wait for the approval in the Qonto app.
- **Qonto Polling Trigger**, which starts a workflow for new or changed transactions, supplier invoices and client invoices, and for new attachments, requests and statements.
- **Qonto Trigger**, which receives events from Qonto as webhooks and checks their signature. Needs OAuth2.
- **OAuth2:** a default for the scopes, which keeps the connection alive after one hour, corrected sandbox addresses, the staging token for the sandbox and a guide. Connected credentials keep their scopes. Add `offline_access` and connect again if yours ends after one hour.
- The API key credential is tested when you save it.
- Example workflows and a guide for the upgrade from version 2.
- For contributors, `docker compose up` starts a local n8n with the nodes from the source code, on request with a mocked Qonto API.

### Protection against double transfers

- All transfer operations use the idempotency key you enter, also in version 2. Before, two of them replaced it with a random key.
- In version 3, a transfer without a key is not made twice if n8n repeats the node because of **Retry On Fail**.
- Items that share an idempotency key cause an error, and no transfer is made for them.

### Fixed

- Long lists are read page by page without repeated entries or endless requests.
- Filters no longer carry over from one item to the next.
- Date filters with a time zone are converted to UTC.
- n8n adds the credentials to each request, and IDs are encoded before they become part of a URL.

### Development

- Development packages are updated. Tests and security checks run on GitHub.

## 0.2.0 - 2025-08-14

- List transactions by bank account ID as well as by IBAN.
- Upload files directly to a transaction.
- Corrected several parameter names and updated dependencies.
