# n8n-nodes-qonto

[![npm version](https://img.shields.io/npm/v/n8n-nodes-qonto)](https://www.npmjs.com/package/n8n-nodes-qonto)
[![CI](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/n8n-nodes-qonto)](LICENSE.md)

A community node for [n8n](https://n8n.io) that connects your workflows to the [Qonto](https://qonto.com) Business API. Use it to read account balances and transactions, attach receipts, make transfers and process requests.

> [!IMPORTANT]
> 22 of the 46 operations shown in the n8n editor currently send a request to Qonto. The other 24 are visible but do not work yet. See [Operations](#operations) before you build a workflow.

This is a community project. It is not an official Qonto or n8n product.

## Contents

- [Installation](#installation)
- [Credentials](#credentials)
- [Quick start](#quick-start)
- [Operations](#operations)
- [Making transfers safely](#making-transfers-safely)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Changelog](#changelog)

## Installation

You need a self-hosted n8n instance.

1. In n8n, open **Settings > Community Nodes**.
2. Select **Install** and enter `n8n-nodes-qonto`.
3. Confirm the installation, then add the **Qonto** node to a workflow.

See the [n8n documentation](https://docs.n8n.io/integrations/community-nodes/installation-and-management) for other ways to install community nodes.

npm currently provides version 0.2.0. To use the [unreleased changes](#unreleased), build the package from source:

```bash
git clone --branch develop https://github.com/DtNeo/n8n-qonto-node.git
cd n8n-qonto-node
npm ci --ignore-scripts
npm run build
npm pack
```

Then install the resulting `.tgz` file in the `~/.n8n/nodes` folder of your n8n instance with `npm install <path to the file>`, and restart n8n.

## Credentials

The node supports two ways to sign in. Choose one in the **Authentication** field of the node.

| Method | Suitable for |
| --- | --- |
| Login and Secret-Key | Reading data, managing attachments and making internal transfers in your own Qonto account |
| OAuth2 | Everything above, plus external transfers and approving or declining requests. Access is limited by scopes |

According to the Qonto documentation, 16 of the 22 working operations accept either method. The other 6 only accept OAuth2 and are marked with ³ under [Operations](#working).

### Login and Secret-Key

1. In the [Qonto web app](https://app.qonto.com), open **Integrations and Partnerships > API key**.
2. Copy the login and the secret key.
3. In n8n, create a **Qonto API** credential and enter both values. Keep **Environment Type** set to **Production**.

More details: [Qonto API key guide](https://docs.qonto.com/guides/authentication/api-key).

### OAuth2

1. Create an app in the [Qonto Developer Portal](https://developers.qonto.com/).
2. In n8n, create a **Qonto OAuth2 API** credential. Add the redirect URL shown there to your Qonto app.
3. Enter the client ID, the client secret and the scopes you need, separated by spaces.
4. Connect the account.

Add `offline_access` to the scopes so that n8n can renew the access token. The other scopes depend on what you want to do:

| Task | Scope |
| --- | --- |
| Read the organization, accounts, transactions, statements, labels, members, beneficiaries, transfers and requests | `organization.read` |
| List the attachments of a transaction | `attachment.read` or `organization.read` |
| Add or remove attachments | `attachment.write` |
| Transfer money between your own accounts | `internal_transfer.write` |
| Transfer money to a beneficiary | `payment.write` |
| Approve or decline requests | `request_review.write` |
| Read insurance contracts | `insurance_contract.read` |
| Create teams | `team.write` |
| Create clients | `client.write` |

Qonto must approve some sensitive scopes before you can use them in production. See [Scopes & endpoint access](https://docs.qonto.com/api-reference/business-api/introduction/authentication/scopes).

## Quick start

List the latest transactions of an account:

1. Add a **Qonto** node. Select the resource **Organization** and the operation **Get Organization and Its Bank_accounts**. Run it and copy the IBAN of an account from the output.
2. Add a second **Qonto** node. Select the resource **Transaction** and the operation **List Transactions**.
3. Enter the IBAN, and set filters such as the status, side or date if you need them.
4. Turn on **Return All**, or set a **Limit**.

Each transaction becomes a separate n8n item. You can pass its `id` to **Upload Attachment to a Transaction** to attach a receipt. Qonto accepts PDF, JPEG and PNG files and processes them in the background, so a new attachment may take a moment to appear.

## Operations

The names below match the n8n editor.

### Working

The automated tests check that these 22 operations call the expected endpoint. The tests use a mocked API, not a real Qonto account.

| Resource | Operations |
| --- | --- |
| Attachments in a Transaction | Upload Attachment to a Transaction, List Attachments in a Transaction, Remove All Attachments From a Transaction |
| Beneficiary | List Beneficiaries, Show Beneficiary |
| Client | Create a Client ¹ |
| External Transfer | Create an External Transfer ² ³, Create External Transfers with Creditor Data ² ³, List External Transfers, Show an External Transfer |
| Insurance Contract | Get Insurance Contract ³ |
| Internal Transaction | Create Internal Transfer |
| Label | Show Label |
| Membership | List Memberships |
| Organization | Get Organization and Its Bank_accounts |
| Request | List Requests, Approve a Request ² ³, Decline a Request ³ |
| Statement | Show Statement |
| Team | Create a New Team ¹ ³ |
| Transaction | List Transactions, Retrieve a Transaction |

¹ Sends a request, but its format differs from the current Qonto documentation. Qonto may reject it.

² May require Strong Customer Authentication, which the node does not support. See [Known limitations](#known-limitations).

³ Requires OAuth2. Qonto does not accept an API key for this action.

### Not working yet

These 24 operations can be selected in the editor, but never send a request to Qonto.

| Resource | Operations |
| --- | --- |
| Attachment | Upload Attachment, Show Attachment |
| Attachments in a Transaction | Remove an Attachment From a Transaction |
| Beneficiary | Untrust a List of Beneficiaries |
| Card | List Cards, Create a New Virtual (Virtual, Flash, Advertising) Card, Retrieve Card Data View URL |
| Client | Get a List of Clients, Get Clients Details |
| Client Invoice | List Client Invoices, Create a Client Invoice, Show Client Invoice |
| Credit Note | Get a List of Credit Notes for an Organization, Get Details of Credit Note for an Organization |
| Insurance Contract | Create a New Insurance Contract, Upload a PDF Document for a Specific Insurance Contract, Delete Uploaded Document |
| Label | List Labels |
| Membership | Get Details of a Single Membership, Create and Invite a New Membership |
| Statement | List Statements |
| Supplier Invoice | Get a List of Supplier Invoices for an Organization, Create Supplier Invoices with Attachments |
| Team | List Teams in an Organization |

Until an operation is repaired, you can call its endpoint with the n8n **HTTP Request** node. The [Qonto API reference](https://docs.qonto.com/api-reference/introduction) describes all endpoints.

## Making transfers safely

Transfers move real money. Test a new workflow with a small amount first.

> [!WARNING]
> Version 0.2.0 on npm ignores the **Idempotency Key** you enter in **Create Internal Transfer** and **Create an External Transfer**, and sends a random key instead. A repeated run can therefore make the same transfer twice. This is fixed in the [unreleased version](#unreleased), which the following points describe.

Every transfer operation has an **Idempotency Key** field. If Qonto receives the same key again, it returns the first response instead of making a second transfer.

- **Use a stable, unique key for each transfer**, for example an invoice ID from your data: `{{ $json.invoiceId }}`. A retry then reuses the same key.
- **An empty field creates a new random key on every run.** This gives no protection if you run the workflow again.
- **Keys expire after 30 minutes.** A later run with the same key makes a new transfer. For longer protection, record completed transfers in your workflow and check that record first.
- **Do not share a key between items.** If several items in one run have the same key, the node makes no transfer for them and reports an error.

## Known limitations

- **Strong Customer Authentication (SCA):** Qonto asks the user to confirm sensitive actions, such as approving a request or paying a beneficiary that is not trusted. The node cannot complete this step, so Qonto rejects these actions. Transfers to [trusted beneficiaries](https://docs.qonto.com/guides/psd2/make-a-transfer) do not need it.
- **Sandbox:** The sandbox requires an `X-Qonto-Staging-Token` header. The OAuth2 credential has a field for this token, but the node does not send it yet, so sandbox requests are expected to fail.
- **Older endpoints:** The Beneficiary and External Transfer resources use `/v2/beneficiaries` and `/v2/external_transfers`. Qonto now only documents their replacements under `/v2/sepa`, so the sign-in methods and scopes listed here for these resources are those of the replacements. New SEPA transfers there also require a payee verification, which the node does not perform.
- **List Requests:** This operation has no **Return All** option. It returns the first page as a single item.
- **Labels and Attachments filters:** In **List Transactions**, these two options do not use the parameter that Qonto currently documents, so the details may be missing from the output.

## Development

You need Node.js 22 or 24, the versions used in CI.

```bash
npm ci --ignore-scripts
npm test
```

| Command | Purpose |
| --- | --- |
| `npm run build` | Build the node into `dist` |
| `npm run dev` | Compile TypeScript again on every change |
| `npm run lint` | Check the code style |
| `npm run lintfix` | Fix code style problems where possible |
| `npm test` | Build the node and test all operations against a mocked Qonto API, without credentials |
| `npm run check:package` | Check that the packed package can be loaded |

| Path | Content |
| --- | --- |
| `nodes/Qonto/Qonto.node.ts` | Selects the node version |
| `nodes/Qonto/v2/` | Version 2: the requests of each operation, and the fields shown in the editor |
| `nodes/Qonto/shared/` | API requests, pagination, date handling and idempotency keys |
| `credentials/` | API key and OAuth2 credentials |
| `test/` | Automated tests |

### Contributing

Contributions are welcome, and repairing one of the operations that do not work yet is a good place to start.

1. Create a branch from `develop`.
2. If you repair an operation, move it from `KNOWN_BROKEN` to `WORKING` in `test/operations.test.js` and update the tables above.
3. Run `npm run lint`, `npm test` and `npm run check:package`.
4. Open a pull request against `develop`.

Please report bugs in the [issue tracker](https://github.com/DtNeo/n8n-qonto-node/issues). Never include API keys, IBANs or other account data. This project follows a [Code of Conduct](CODE_OF_CONDUCT.md).

## Changelog

### Unreleased

- Long lists are read page by page without repeated entries or endless requests.
- All transfer operations use the idempotency key you enter. Before, two of them replaced it with a random key.
- Items that share an idempotency key cause an error, and no transfer is made for them.
- Filters no longer carry over from one item to the next.
- Date filters with a time zone are converted to UTC.
- n8n adds the credentials to each request, and IDs are encoded before they become part of a URL.
- Development packages are updated. Tests and security checks run on GitHub.

### 0.2.0

- List transactions by bank account ID as well as by IBAN.
- Upload files directly to a transaction.
- Corrected several parameter names and updated dependencies.

## Resources

- [Qonto API documentation](https://docs.qonto.com/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/installation-and-management)

## License

[MIT](LICENSE.md)
