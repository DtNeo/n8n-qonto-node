# n8n-nodes-qonto

[![npm version](https://img.shields.io/npm/v/n8n-nodes-qonto)](https://www.npmjs.com/package/n8n-nodes-qonto)
[![CI](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/n8n-nodes-qonto)](LICENSE.md)

A community node for [n8n](https://n8n.io) that connects your workflows to the [Qonto](https://qonto.com) Business API. Use it to read account balances and transactions, attach receipts, handle invoices, make transfers and process requests.

> [!IMPORTANT]
> Version 3 of the node is being built on the `develop` branch and is not on npm yet. The npm package 0.2.0 contains version 2, in which 24 of the 46 operations do not work. See [Upgrade to version 3](docs/upgrade-to-version-3.md).

This is a community project. It is not an official Qonto or n8n product.

## Contents

- [Installation](#installation)
- [Credentials](#credentials)
- [Quick start](#quick-start)
- [Examples](#examples)
- [Operations](#operations)
- [Polling trigger](#polling-trigger)
- [Webhook trigger](#webhook-trigger)
- [Making transfers safely](#making-transfers-safely)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Changelog](#changelog)

## Installation

You need a self-hosted n8n instance that runs on Node.js 24 or later. The current Docker images of n8n do.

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
| Login and Secret-Key | Reading data, managing attachments, suppliers and invoices, and making internal transfers in your own Qonto account |
| OAuth2 | Everything above, plus transfers to others, beneficiaries, decisions on requests and the webhook trigger. Access is limited by scopes |

The operations marked with ¹ below only accept OAuth2.

### Login and Secret-Key

1. In the [Qonto web app](https://app.qonto.com), open **Integrations and Partnerships > API key**.
2. Copy the login and the secret key.
3. In n8n, create a **Qonto API** credential and enter both values. Keep **Environment Type** set to **Production**.
4. Save the credential. n8n then tests the connection.

More details: [Qonto API key guide](https://docs.qonto.com/guides/authentication/api-key).

### OAuth2

You need an app in Qonto, which takes a few minutes. OAuth2 is worth the effort if you need actions that do not accept an API key, or if you want to limit what n8n can do.

1. In n8n, create a **Qonto OAuth2 API** credential and copy the **OAuth Redirect URL** shown there.
2. Sign up in the [Qonto Developer Portal](https://developers.qonto.com/) with **Sign in with Qonto**.
3. Create an app with the use case **Automate your business operations**. It can use all scopes without a review by Qonto. You cannot change the use case later.
4. Open **Settings**, switch to **Production** at the top right, and add the redirect URL exactly as n8n shows it.
5. In the same place, enable the scopes you need under **OAuth scopes**.
6. Open **Authentication**, switch to **Production**, and copy the client ID and the client secret into the n8n credential.
7. Check the **Scope** field, save the credential and connect the account. Choose the organization on the Qonto page.

To test the connection, run **Organization > Get**.

- **Scopes:** The credential suggests `offline_access organization.read attachment.read attachment.write supplier_invoice.read client_invoices.read webhook`, none of which can move money. Remove what you do not need. Every scope in the credential must also be enabled for the app, otherwise Qonto refuses the connection with `invalid_scope`.
- **Changed scopes:** Connect the account again after you change the scopes.
- **Staying connected:** Keep `offline_access`. Without it, the connection ends after one hour. With it, n8n renews the connection by itself. If n8n does not call Qonto for 90 days, you have to connect again.
- **Several organizations:** Create one credential for each organization.
- **One credential, one n8n instance:** Qonto accepts each refresh token only once. Connect separately in each n8n instance instead of copying a connected credential.

Scopes for each task:

| Task | Scope |
| --- | --- |
| Read the organization, accounts, transactions, statements, labels, members, beneficiaries, transfers and requests | `organization.read` |
| List the attachments of a transaction | `attachment.read` or `organization.read` |
| Add or remove attachments | `attachment.write` |
| Read suppliers and supplier invoices | `supplier_invoice.read` |
| Create and change suppliers and supplier invoices | `supplier_invoice.write` |
| Transfer money between your own accounts | `internal_transfer.write` |
| Transfer money to others once, regularly or in bulk, and add, change or delete beneficiaries | `payment.write` |
| Trust beneficiaries | `beneficiary.trust` |
| Create transfer requests | `request_transfers.write` |
| Create card requests | `request_cards.write` |
| Approve or decline requests | `request_review.write` |
| Read payment links and their payments | `payment_link.read` |
| Create and deactivate payment links. Links for invoices also need `client_invoices.read` | `payment_link.write` |
| Receive webhooks, together with the scope of each event | `webhook` |
| Read insurance contracts | `insurance_contract.read` |
| Create and change insurance contracts | `insurance_contract.write` |
| Collect recurring invoices by direct debit | `sepa_direct_debit.write` |
| Read cash flow categories, scenarios and targets | `cash_flow_category.read` |
| Create, change and assign cash flow categories, scenarios and targets | `cash_flow_category.write` |
| Create, rename and close bank accounts | `bank_account.write` |
| Read your own membership | `membership.read` |
| Invite members | `membership.write` |
| Read cards | `card.read` |
| Order, change and block cards. Ordering also needs `organization.read` and, without an initiator, `membership.read` | `card.write` |
| Read teams | `team.read` |
| Create and rename teams | `team.write` |
| Read the e-invoicing status | `einvoicing.read` |
| Read clients | `client.read` |
| Create and change clients | `client.write` |
| Read products | `product.read` |
| Create and delete products | `product.write` |
| Read client and recurring invoices, credit notes, quotes, payment reminders and invoicing settings | `client_invoices.read` |
| Create, change and send client and recurring invoices, credit notes and quotes, and change payment reminders and invoicing settings | `client_invoice.write` |

Apps with another use case need an approval by Qonto for sensitive scopes. See [Scopes & endpoint access](https://docs.qonto.com/api-reference/business-api/introduction/authentication/scopes).

## Quick start

List the latest transactions of an account with version 3:

1. Add a **Qonto** node. Select the resource **Transaction** and the operation **Get Many**.
2. Choose the account under **Bank Account Name or ID**.
3. Add filters such as the status, side or date if you need them.
4. Turn on **Return All**, or set a **Limit**.

Each transaction becomes a separate n8n item. Add **Attachments** under **Include** to get the receipts with their download links in the same step. The links expire after 30 minutes.

To attach a receipt, pass the `id` of a transaction to **Attachment > Upload to Transaction**. Qonto accepts PDF, JPEG and PNG files and processes them in the background, so a new attachment may take a moment to appear.

## Examples

Each file is a complete workflow. Open it, copy its content and paste it into the n8n editor, then select your credential.

| Workflow | What it does | Credential |
| --- | --- | --- |
| [new-transactions.json](examples/new-transactions.json) | Continues with each new incoming payment | API key or OAuth2 |
| [attach-receipt.json](examples/attach-receipt.json) | Attaches a file from a form to a transaction | API key or OAuth2 |
| [overdue-client-invoices.json](examples/overdue-client-invoices.json) | Lists overdue client invoices every morning | API key or OAuth2 |
| [transfer-request.json](examples/transfer-request.json) | Prepares a transfer that somebody approves in the Qonto app | OAuth2 |

## Operations

The names below match the n8n editor. New nodes use version 3. Nodes in existing workflows stay on version 2 until you replace them.

### Version 3

| Resource | Operations |
| --- | --- |
| Attachment | Get Many, Get, Upload, Upload to Transaction, Remove From Transaction, Remove All From Transaction |
| Bank Account | Get Many, Get, Create ¹, Update ¹, Close ¹, Download IBAN Certificate |
| Beneficiary | Get Many, Get, Create ¹, Update ¹, Delete ¹, Trust ¹, Untrust ¹ |
| Bulk Transfer | Get Many, Get, Create ¹ |
| Card | Get Many ¹, Get ¹, Create ¹, Create Many ¹, Update Limits ¹, Update Options ¹, Update Restrictions ¹, Update Nickname ¹, Lock ¹, Unlock ¹, Report as Lost ¹, Report as Stolen ¹, Discard ¹, Get Details URL ¹, Get Appearances ¹ |
| Cash Flow Category | Get Many, Create, Create Subcategory, Update, Delete, Assign to Transactions, Remove From Transactions |
| Cash Flow Scenario | Get Many, Create, Update, Delete |
| Cash Flow Target | Get Many, Create or Update, Delete |
| Client | Get Many, Get, Create, Update, Delete |
| Client Invoice | Get Many, Get, Create, Update Draft, Finalize, Send by Email, Send as E-Invoice, Mark as Paid, Unmark as Paid, Cancel, Delete, Import, Upload File, Get Uploaded File |
| Credit Note | Get Many, Get, Create, Download, Send by Email |
| Insurance Contract | Get ¹, Create ¹, Update ¹, Upload Document ¹, Delete Document ¹ |
| Internal Transfer | Create |
| Invoicing Settings | Get, Update, Get E-Invoicing Status |
| Label | Get Many, Get |
| Member | Get Many, Get Own ¹, Invite ¹ |
| Organization | Get |
| Payment Link | Get Many ¹, Get ¹, Create for Invoice ¹, Create for Items ¹, Deactivate ¹, Get Payments ¹, Get Payment Methods ¹, Get Activation Status ¹ |
| Payment Reminder | Get Many, Get, Create, Update, Delete |
| Product | Get Many, Get, Create, Delete |
| Quote | Get Many, Get, Create, Update, Delete, Send by Email |
| Recurring Invoice | Get Many, Get, Create, Validate, Update, Suspend, Reactivate, Cancel |
| Recurring Transfer | Get Many, Get, Create ¹, Cancel ¹ |
| Request | Get Many, Create Transfer Request ¹, Create Multi Transfer Request ¹, Create Virtual Card Request ¹, Create Flash Card Request ¹, Approve ¹, Decline ¹ |
| SEPA Transfer | Get Many, Get, Create ¹, Cancel ¹, Download Proof ¹, Verify Payee ¹ |
| Statement | Get Many, Get |
| Supplier | Get Many, Get, Create, Update |
| Supplier Invoice | Get Many, Get, Upload, Mark as Paid, Unmark as Paid, Reject |
| Team | Get Many ¹, Create ¹, Update ¹ |
| Transaction | Get Many, Get, Get Linked |

¹ Requires OAuth2.

- **Files:** The **Get** operations of attachments, statements, client invoices, quotes and supplier invoices can add the file to the output with **Download File**.
- **Dates:** A date without a time zone is read in the time zone of the workflow.
- **Errors:** Messages from Qonto are shown with the field they refer to and a trace ID for Qonto support.
- **Rate limits:** If Qonto reports too many requests, the node waits and tries again up to three times. It never repeats a change that has no idempotency key.

#### Creating invoices, credit notes and quotes

- **Before the first invoice:** Complete the invoice settings in Qonto. The client needs a billing address, a currency and a language.
- **Drafts:** **Create** makes a draft by default, which you can check, change and delete. A final invoice receives its number and can no longer be changed.
- **VAT and discounts:** Enter percentages as you read them, for example `19` for 19%.
- **Credit notes:** Enter quantities as positive numbers. The node sends them to Qonto as negative numbers.
- **Items from other nodes:** Set **Specify Items** to **Using JSON** to pass a list in the [format of Qonto](https://docs.qonto.com/api-reference/business-api/invoicing/client-invoices/create-a-client-invoice). Values are then sent unchanged.
- **PDF files:** Qonto creates the PDF a few seconds after the document. Add a **Wait** node before you download it.
- **No idempotency key:** Qonto does not offer one for these operations. Running **Create** again makes a second document.

#### Recurring invoices

- **Create** lets Qonto create the same invoice regularly. Invoices are drafts by default. If you select final invoices, Qonto sends each one to the client without asking you.
- **Validate** checks the same details without creating anything.
- **End:** The invoices continue until you use **Cancel**, or set an **End Date** with **Update**.
- **Numbering:** Recurring invoices need automatic numbering, see **Invoicing Settings**.

#### Getting paid

- **Payment links:** An owner or admin activates them in the Qonto app under **Business Account > Payment Links**. **Get Activation Status** shows whether this is done. Use the event **Payment Link Changed** of the [webhook trigger](#webhook-trigger) to react to a payment.
- **Payment reminders:** Qonto sends them by email for all unpaid invoices of a client. They need the Invoice Automation add-on of Qonto. Each client has one set of reminders, so **Create** stops if there already is one.

#### Cards

- **Ordering:** **Create** orders a virtual, flash, advertising or physical card. Depending on your plan, this may cost money. Qonto may ask for an approval in the Qonto app, and the node waits for it. **Create Many** orders the same card for up to 50 members with one approval, but has no protection against a second run.
- **Limits:** Amounts are in whole euros. **Update Limits** always needs an approval in the Qonto app.
- **Blocking:** **Lock** can be undone. **Report as Lost**, **Report as Stolen** and **Discard** are permanent.
- **Get Details URL:** The address leads to the number of the card. Do not store it or send it to others.
- **Beta:** Qonto marks these endpoints as beta, so they may change.

The automated tests compare each request with the Qonto documentation. They use a mocked API, not a real Qonto account.

### Version 2

Nodes in existing workflows keep version 2, which only receives fixes. 24 of its 46 operations never worked. See [Upgrade to version 3](docs/upgrade-to-version-3.md) for the differences and for the list of operations.

## Polling trigger

The **Qonto Polling Trigger** checks Qonto at the interval you set under **Poll Times** and starts the workflow when something has changed. It works with an API key and needs no public address for n8n.

| Event | Starts the workflow |
| --- | --- |
| New Attachment on a Transaction | For each receipt or other file added to a transaction. The output contains the download link and the transaction |
| New Client Invoice | Once for each client invoice, including drafts |
| New or Updated Client Invoice | For each client invoice that is created or changed, for example when it is paid |
| New or Updated Supplier Invoice | For each supplier invoice that arrives or changes, for example its data or status |
| New or Updated Transaction | For each transaction that is created or changed, for example its note or status |
| New Request | Once for each request of a member. Needs the Business or Enterprise plan of Qonto |
| New Statement | Once for each monthly statement of a bank account |
| New Supplier Invoice | Once for each supplier invoice. Qonto may still be reading its data at this moment |
| New Transaction | Once for each transaction that appears with one of the selected statuses |

- **Start:** The trigger reports what happens after you activate the workflow. If you change the event or its filters, it starts again from that moment.
- **Nothing is skipped:** After a failed check or a restart, the next check covers the missed time.
- **Nothing is repeated:** The trigger remembers what it has reported, for 30 days in most events.
- **Testing:** **Fetch Test Event** returns up to three recent entries.
- **Interval:** Every 5 to 15 minutes is enough for most workflows. Each check of transactions or attachments sends at least one request per bank account.

## Webhook trigger

With the **Qonto Trigger**, Qonto reports an event within seconds, and n8n does not have to ask regularly.

| | Qonto Trigger | Qonto Polling Trigger |
| --- | --- | --- |
| Credential | OAuth2 only | API key or OAuth2 |
| n8n must be reachable from the internet with HTTPS | Yes | No |
| Delay | Seconds | Your polling interval |
| Supplier invoices, requests, statements | No | Yes |
| After a longer outage of n8n | Qonto repeats events for a few days | The next check covers the missed time |

| Events | Scope in addition to `webhook` |
| --- | --- |
| Transaction Created, Transaction Updated | `organization.read` |
| Transfer Created, Transfer Processing, Transfer Settled, Transfer Declined, Transfer Canceled | `organization.read` |
| Recurring Transfer Changed | `organization.read` |
| Bank Account Changed, Organization Closed | `organization.read` |
| Beneficiary Created, Beneficiary Updated, Beneficiary Deleted | `organization.read` |
| Client Created, Client Updated, Client Deleted | `organization.read` |
| Product Created, Product Updated, Product Deleted | `organization.read` |
| Member Created, Member Updated | `organization.read` |
| Client Invoice Changed | `client_invoices.read` |
| Card Changed | `card.read` |
| Payment Link Changed | `payment_link.read` |
| Direct Debit Mandate Accepted, Direct Debit Collection Changed | `sepa_direct_debit.read` |
| Terminal Payment Changed | `terminal.read` |

- **Setup:** Select the events and activate the workflow. The trigger creates the webhook subscription at Qonto and removes it when you deactivate the workflow.
- **Security:** The trigger checks the signature of each event and rejects all others.
- **Repeated events:** Qonto sends an event again if n8n does not answer within one second. If a repetition would do harm, add a **Remove Duplicates** node that compares the `id` of the event.
- **New attachment:** Use **Transaction Updated**. The event contains the `attachment_ids` of the transaction. The polling trigger has its own event for new attachments.

The webhook trigger was tested with a mocked API and the signature example of Qonto, but not yet with a real Qonto account.

## Making transfers safely

Transfers move real money. Test a new workflow with a small amount first.

> [!WARNING]
> Version 0.2.0 on npm ignores the **Idempotency Key** you enter in **Create Internal Transfer** and **Create an External Transfer**, and sends a random key instead. A repeated run can therefore make the same transfer twice. This is fixed on `develop` in versions 2 and 3, which the following points describe.

### Sending money to others

**SEPA Transfer > Create** sends money to a beneficiary. It needs OAuth2 with the scopes `payment.write` and `organization.read`.

1. **Name check:** The node asks the bank of the payee whether the name belongs to the IBAN, which is a legal requirement. If the result is not a full match, the node stops and sends nothing. You can allow other results under **Also Send If the Name Check Returns**.
2. **Approval:** Unless the beneficiary is trusted, Qonto sends a notification to the paired phone of the user who connected the account. The node waits for the approval for up to 15 minutes. Nothing happens without it.
3. **Transfer:** The output contains the transfer with the status `pending`. Use the event **Transfer Settled** or **Transfer Declined** of the [webhook trigger](#webhook-trigger) to follow it.

For workflows that run without a person:

- **Trusted beneficiaries** need no approval. Trust them in the Qonto app, or with **Beneficiary > Trust**. Anyone who can change the workflow can then send money to them.
- **Request > Create Transfer Request** only prepares a transfer. Somebody checks and approves it later in the Qonto app. Use this if you are not sure.

**Recurring Transfer > Create** sends the same amount regularly, for example the rent. It has the same name check, and Qonto always asks for an approval. Enter a last transfer, or cancel it with **Recurring Transfer > Cancel** when you no longer need it.

**Bulk Transfer > Create** sends up to 400 transfers with one approval, for example salaries.

- Pass the transfers as a list, for example from an **Aggregate** node: `[{ "name": "Acme", "iban": "DE89…", "amount": "12.50", "reference": "Invoice 1" }]`.
- The node checks all entries and all names first. If one of them is wrong, it sends nothing.
- Qonto creates the transfers in the background. **Bulk Transfer > Get** shows the result for each transfer.
- **Request > Create Multi Transfer Request** takes the same list, but only prepares the transfers for somebody to approve.

Transfers above 30,000 euros need an attachment. Use **Internal Transfer** between your own accounts.

### Avoiding double transfers

Every transfer operation has an **Idempotency Key** field. If Qonto receives the same key again, it returns the first response instead of making a second transfer.

- **Use a stable, unique key for each transfer**, for example an invoice ID from your data: `{{ $json.invoiceId }}`. A retry then reuses the same key.
- **An empty field only protects against the n8n setting Retry On Fail.** In version 3, n8n then repeats the same key. In version 2, every attempt has a new random key. Neither protects you if you run the workflow again.
- **Keys expire after 30 minutes.** A later run with the same key makes a new transfer. For longer protection, record completed transfers in your workflow and check that record first.
- **Do not share a key between items.** If several items in one run have the same key, the node makes no transfer for them and reports an error.

## Known limitations

- **Tests:** The automated tests use a mocked API that follows the Qonto documentation. Version 3, both triggers and OAuth2 have not been used with a real Qonto account yet.
- **Not available:** International transfers, terminals and direct debits. Use the n8n **HTTP Request** node with the Qonto credential for these.
- **Sandbox:** The Qonto sandbox requires a staging token from the Developer Portal, which you enter in the credential. The node sends it with every request. Connecting an OAuth2 credential to the sandbox probably still fails, because n8n cannot add this token when it requests the access token. This was not tested.

## Development

### Local n8n with Docker

With [Docker](https://docs.docker.com/get-started/get-docker/) and Docker Compose 2.20 or later, one command starts an n8n that contains the nodes of your working copy. Nothing else has to be installed.

```bash
docker compose up
```

1. Open <http://localhost:5678> and create the owner account. It only exists on your computer.
2. Add a **Qonto** node to a workflow, or import one of the [examples](examples).
3. Change the code. n8n loads the nodes again within a few seconds and updates the open editor. Type errors appear in the output of `docker compose up`.

Without your own Qonto account, start it with a mocked Qonto API instead and add credentials for it once, in a second terminal:

```bash
docker compose --profile mock up
docker compose exec n8n n8n import:credentials --input=/dev-credentials.json
```

Then select **Qonto mock (API key)** or **Qonto mock (OAuth2)** in the node. The mock replaces the **Sandbox** environment, and its output shows each request.

> [!WARNING]
> Credentials with the environment **Production** always reach the real Qonto, even while the mock runs.

- **Data:** The mock contains invented accounts, transactions, invoices and more, and accepts changes until it restarts. You find them in `dev/mock-data.js`.
- **Limits:** The mock covers the common operations and says so if it does not support one. It checks less than Qonto and never asks for an approval in the Qonto app.
- **Polling trigger:** Publish a workflow with the trigger, wait for its first check, then add a transaction:

  ```bash
  curl http://localhost:5679/v2/transactions -H "Authorization: mock" \
    -H "Content-Type: application/json" -d '{"label": "Jane Doe", "amount": 42}'
  ```

- **Webhook trigger:** It needs an address that Qonto can reach through HTTPS, so it does not work in this setup.

| Command | Purpose |
| --- | --- |
| `docker compose --profile mock down` | Stop everything and keep your workflows |
| `docker compose --profile mock down --volumes` | Stop everything and delete all data of this n8n |
| `docker compose restart build n8n` | Needed after changes to `package.json` or icons |
| `N8N_VERSION=latest docker compose up` | Use another version of n8n. Databases cannot go back to an older version |
| `N8N_PORT=8080 docker compose up` | Use another port, with `MOCK_PORT` for the mock |

### Build and test

You need Node.js 24 or later. CI uses versions 24 and 26.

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
| `npm run check:release` | Check that the version can be released, and print its release notes |

| Path | Content |
| --- | --- |
| `nodes/Qonto/Qonto.node.ts` | Selects the node version |
| `nodes/Qonto/v3/resources/` | Version 3: one folder per resource, one file per operation with its fields and its request |
| `nodes/Qonto/v2/` | Version 2, which only receives fixes |
| `nodes/Qonto/QontoPollingTrigger.node.ts`, `nodes/Qonto/polling/` | Polling trigger and its events |
| `nodes/Qonto/QontoTrigger.node.ts`, `nodes/Qonto/webhook/` | Webhook trigger, its subscription, events and signature check |
| `nodes/Qonto/shared/` | API requests, pagination, date handling and idempotency keys |
| `credentials/` | API key and OAuth2 credentials |
| `examples/` | Example workflows, which the tests check |
| `compose.yaml`, `dev/` | Local n8n and the mocked Qonto API |
| `docs/` | Guides for the upgrade from version 2 and for [releases](docs/releasing.md) |
| `test/` | Automated tests for each version, the trigger and the credentials |

### Contributing

Contributions are welcome. To add an operation to version 3:

1. Create a branch from `develop`.
2. Add a file for the operation in `nodes/Qonto/v3/resources/<resource>/` and list it in the `index.ts` next to it. The editor fields and the request belong in the same file.
3. Describe the documented request and response in `test/v3/operations.test.js`. A test fails if an operation is missing there.
4. Add the operation to the table under [Version 3](#version-3). A test compares the lists of operations and events in this file with the code. Then run `npm run lint`, `npm test` and `npm run check:package`.
5. Describe the change under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
6. Open a pull request against `develop`.

Please report bugs in the [issue tracker](https://github.com/DtNeo/n8n-qonto-node/issues). Never include API keys, IBANs or other account data. This project follows a [Code of Conduct](CODE_OF_CONDUCT.md).

## Changelog

See [CHANGELOG.md](CHANGELOG.md). New versions are also listed under [Releases](https://github.com/DtNeo/n8n-qonto-node/releases).

## Resources

- [Qonto API documentation](https://docs.qonto.com/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/installation-and-management)

## License

[MIT](LICENSE.md)
