# n8n-nodes-qonto

[![npm version](https://img.shields.io/npm/v/n8n-nodes-qonto)](https://www.npmjs.com/package/n8n-nodes-qonto)
[![CI](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/DtNeo/n8n-qonto-node/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/npm/l/n8n-nodes-qonto)](LICENSE.md)

A community node for [n8n](https://n8n.io) that connects your workflows to the [Qonto](https://qonto.com) Business API. Use it to read account balances and transactions, attach receipts, handle invoices, make transfers and process requests.

> [!IMPORTANT]
> Version 3.1.0 is available as a [GitHub release](https://github.com/DtNeo/n8n-qonto-node/releases/tag/v3.1.0), but not on npm. The npm package is still 0.2.0, in which 24 of the 46 operations do not work. See [Upgrade to version 3](docs/upgrade-to-version-3.md).

This is a community project. It is not an official Qonto or n8n product.

## Contents

- [Installation](#installation)
- [Credentials](#credentials)
- [Quick start](#quick-start)
- [Examples](#examples)
- [Operations](#operations)
- [Polling trigger](#polling-trigger)
- [Webhook trigger](#webhook-trigger)
- [Use by AI agents](#use-by-ai-agents)
- [Making transfers safely](#making-transfers-safely)
- [Known limitations](#known-limitations)
- [Contributing](#contributing)
- [Contributors](#contributors)
- [Changelog](#changelog)

## Installation

You need a self-hosted n8n instance that runs on Node.js 24 or later. The current Docker images of n8n do.

Version 3.1.0 is not on npm, so **Settings > Community Nodes** in n8n would install the old version 0.2.0. Install the package of the [GitHub release](https://github.com/DtNeo/n8n-qonto-node/releases/tag/v3.1.0) instead, and use the same commands to update from 0.2.0.

**With Docker**, replace `n8n` with the name of your container:

```bash
docker exec n8n sh -c 'mkdir -p ~/.n8n/nodes && cd ~/.n8n/nodes && npm install --ignore-scripts --legacy-peer-deps https://github.com/DtNeo/n8n-qonto-node/releases/download/v3.1.0/n8n-nodes-qonto-3.1.0.tgz'
docker restart n8n
```

The folder `/home/node/.n8n` must be on a volume. Otherwise, the node is gone when the container is created again.

**Without Docker**, run this as the user that runs n8n, then restart n8n:

```bash
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm install --ignore-scripts --legacy-peer-deps https://github.com/DtNeo/n8n-qonto-node/releases/download/v3.1.0/n8n-nodes-qonto-3.1.0.tgz
```

Keep `--legacy-peer-deps`. Without it, npm also installs parts of n8n into this folder if a community package asks for them, and n8n may not start anymore with the error `Node loader n8n-nodes-base is already registered`.

Then add the **Qonto** node to a workflow. The n8n documentation has more about [manual installation](https://docs.n8n.io/integrations/community-nodes/installation-and-management).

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
| Get quotes for international transfers and send them, and add, change or delete international beneficiaries | `international_transfer.write` |
| Trust beneficiaries | `beneficiary.trust` |
| Create transfer requests | `request_transfers.write` |
| Create card requests | `request_cards.write` |
| Approve or decline requests | `request_review.write` |
| Read payment links and their payments | `payment_link.read` |
| Create and deactivate payment links. Links for invoices also need `client_invoices.read` | `payment_link.write` |
| Receive webhooks, together with the scope of each event | `webhook` |
| Read insurance contracts | `insurance_contract.read` |
| Create and change insurance contracts | `insurance_contract.write` |
| Read direct debits, their collections and mandates | `sepa_direct_debit.read` |
| Create and cancel direct debits and mandates, and collect invoices by direct debit | `sepa_direct_debit.write` |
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

The names below match the n8n editor. New nodes use version 3.1, which differs from version 3 only in the defaults of some fields. Nodes in existing workflows keep their version until you replace them.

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
| Direct Debit | Get Many ¹, Get ¹, Create ¹, Cancel ¹ |
| Direct Debit Collection | Get Many ¹, Get ¹ |
| Direct Debit Mandate | Get Many ¹, Get ¹, Create ¹, Cancel ¹ |
| Insurance Contract | Get ¹, Create ¹, Update ¹, Upload Document ¹, Delete Document ¹ |
| Internal Transfer | Create |
| International Beneficiary | Get Many ¹, Create ¹, Update ¹, Delete ¹, Get Requirements ¹ |
| International Transfer | Get Many ¹, Get ¹, Create ¹, Create Quote ¹, Get Requirements ¹, Get Currencies ¹, Check Eligibility ¹ |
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

- **Simplify:** The **Get** and **Get Many** operations of bank accounts, beneficiaries, clients, client invoices, credit notes, members, quotes, recurring invoices, SEPA transfers, suppliers, supplier invoices and transactions can return only the most important fields. The fields keep their names.
- **Lists with a search:** You select clients, suppliers, beneficiaries, client invoices and supplier invoices from a list, or enter their ID. In expressions, use the ID. Nodes of version 3 only have a field for the ID.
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

- **Direct debits:** See [Collecting money by direct debit](#collecting-money-by-direct-debit).

#### Cards

- **Ordering:** **Create** orders a virtual, flash, advertising or physical card. Depending on your plan, this may cost money. Qonto may ask for an approval in the Qonto app, and the node waits for it. **Create Many** orders the same card for up to 50 members with one approval, but has no protection against a second run.
- **Limits:** Amounts are in whole euros. **Update Limits** always needs an approval in the Qonto app.
- **Blocking:** **Lock** can be undone. **Report as Lost**, **Report as Stolen** and **Discard** are permanent.
- **Get Details URL:** The address leads to the number of the card. Do not store it or send it to others.
- **Beta:** Qonto marks these endpoints as beta, so they may change.

The automated tests compare each request with the Qonto documentation.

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

## Use by AI agents

An AI agent in n8n can use the node as a tool, for example to look up transactions or to prepare an invoice. Connect **Qonto Tool** to the **Tool** input of an **AI Agent** node, select the operation, and let the model fill in single fields.

**Agents cannot move money.** What an agent does also depends on texts that others write, such as an invoice or an email. These operations are therefore missing in the tool, and the node refuses them if an agent runs it in another way:

| Resource | Operations that agents cannot use |
| --- | --- |
| SEPA Transfer, Bulk Transfer, Recurring Transfer, Internal Transfer, International Transfer | Create |
| International Beneficiary | Create, Update |
| Direct Debit | Create |
| Request | Approve |
| Beneficiary | Trust |
| Bank Account | Create, Close |
| Card | Create, Create Many, Update Limits, Update Options, Update Restrictions, Unlock, Get Details URL |
| Recurring Invoice | Create, Update, Reactivate, because Qonto can collect these invoices by direct debit |
| Member | Invite |

- **Transfers:** An agent can use **Request > Create Transfer Request**. Somebody then checks and approves the transfer in the Qonto app.
- **Invoices:** An agent can create and finalize a client invoice, but not one that Qonto collects by direct debit.
- **Other changes are possible**, for example to clients, suppliers and their IBAN, or invoices. Only connect the operations that the agent needs, and let n8n ask a person before it runs a tool that changes something.
- **Workflows as tools:** The lock does not apply to a normal **Qonto** node in a workflow that an agent starts.
- **Shorter answers:** Turn on **Simplify**, so that the model has less to read and fewer personal details leave n8n.
- **Limit the credential:** With OAuth2, leave out scopes such as `payment.write`. An API key always allows internal transfers.

## Making transfers safely

Transfers move real money. Test a new workflow with a small amount first.

> [!WARNING]
> Version 0.2.0 on npm ignores the **Idempotency Key** you enter in **Create Internal Transfer** and **Create an External Transfer**, and sends a random key instead. A repeated run can therefore make the same transfer twice. Version 3.0.0 of the package fixes this for versions 2 and 3 of the node, which the following points describe.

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

### International transfers

**International Transfer > Create** sends money in another currency or to a country outside of SEPA. It needs OAuth2 with the scopes `international_transfer.write` and `organization.read`. Qonto marks these endpoints as beta, so they may change.

Before the first transfer to somebody:

1. **Check Eligibility** shows whether Qonto allows international transfers for your organization. Qonto has to approve it first.
2. **Create Quote** returns the exchange rate, the fees and a `quote_id`.
3. **International Beneficiary > Get Requirements** returns the bank details that the country needs. Enter them in **International Beneficiary > Create**.
4. Keep the `id` and the `target_account_id` from the output. Qonto does not show the second one in lists. If you lost it, **Update** returns it again.
5. **International Transfer > Get Requirements** shows whether the transfer needs more data, such as its purpose.

After that, **Create** is enough for each transfer. It gets a new quote, so the exchange rate and the fees are those of that moment, and the output contains them. Set a **Maximum Cost (EUR)** to send nothing if it gets too expensive. Qonto may ask for an approval in the Qonto app, and the node waits for it.

If your organization needs a second person to approve transfers of this amount, Qonto refuses the transfer with `payment_policy_approval_required`. Make it in the Qonto app instead.

### Collecting money by direct debit

**Direct Debit > Create** collects money from the account of a client, once or regularly. It needs OAuth2 with the scopes `sepa_direct_debit.read` and `sepa_direct_debit.write`.

- **Before the first direct debit:** Open **Business Account > Incoming Direct Debits** in the Qonto app. Qonto checks there whether you can use direct debits, and you get your SEPA Creditor Identifier.
- **Mandate:** The client has to sign a mandate first. Use **Direct Debit Mandate > Create**, or let **Direct Debit > Create** make a new one. Qonto sends it by email, or you send the `sign_url` of the output yourself. Qonto collects nothing without the signature.
- **Result:** **Direct Debit Collection > Get Many** shows whether the bank of the client paid. The [webhook trigger](#webhook-trigger) reports it with the events **Direct Debit Mandate Accepted** and **Direct Debit Collection Changed**. A client can still get the money back for about eight weeks.
- **No idempotency key:** Qonto does not offer one here. Only the check for an earlier direct debit protects you, so keep it turned on.
- **Invoices:** Qonto can also collect an invoice. Enter the mandate in **Recurring Invoice > Create**, or add it to a client invoice under **Other Fields (JSON)**.

### Avoiding double transfers

Two things protect you: the node looks for an earlier transfer, and Qonto recognizes repeated requests.

#### Looking for an earlier transfer

Before **SEPA Transfer**, **Bulk Transfer**, **Recurring Transfer**, **Internal Transfer** and **International Transfer > Create** send money, and before **Direct Debit > Create** collects it, the node looks for a transfer with the same payee, amount and reference. **If the Transfer Already Exists** decides what happens then:

| Option | Effect |
| --- | --- |
| Do Not Send, Return the Earlier One | The output is the earlier transfer with `"duplicate": true`. A new transfer has `"duplicate": false`. For an internal transfer, the output is its transaction |
| Do Not Send, Stop With an Error | The workflow stops, or continues with the error if you set this in n8n |
| Send Anyway | The node does not look |

- **Turned on for new nodes.** Nodes from before 3.1 stay on **Send Anyway** until you select another option.
- **Use a different reference for each payment**, for example the invoice number. Otherwise, the node takes a second, intended transfer with the same amount for a duplicate. This also applies to internal transfers, for example if you put VAT aside for each payment.
- **Accents and special characters make no difference.** Qonto stores `Rücklagen; März` as `Rucklagen Marz`, so the node ignores such differences, and also capital letters and punctuation. Digits have to match: `1-12` and `11-2` are different. Of references with more than 99 characters, Qonto may only store the beginning, so put the invoice number there.
- **Look Back (Days)** sets how old an earlier transfer can be, 14 days by default. Scheduled transfers always count. Choose fewer days than lie between two transfers with the same reference.
- **Declined and canceled transfers** do not count.
- **If the node cannot check, it sends nothing.** With OAuth2, it needs the scope `organization.read`. It also stops while Qonto is still creating the transfers of a bulk transfer.
- **Equal items in one run** are sent once.
- **Bulk transfers** leave out the transfers that exist, and list them under `duplicates`.
- **International transfers** are compared by the amount you enter, because the exchange rate changes the other one.
- **Direct debits** are compared with those of the same client and frequency. One whose collection failed does not count, so you can repeat it.
- **Recurring transfers** are compared with those that are still running and have the same frequency, regardless of their age.

The check has limits:

- **Workflows that run at the same time** can both find nothing and both send. Let only one workflow make transfers, and limit it to one execution at a time.
- **Bulk transfers shown as one transaction:** Qonto does not always tell which transfers they contain. The node then only recognizes the whole bulk transfer, by its name, number of transfers and total.
- **Requests** are not checked, because somebody approves them in the Qonto app.

#### Idempotency key

Every transfer operation, but not **Direct Debit > Create**, has an **Idempotency Key** field. If Qonto receives the same key again, it returns the first response instead of making a second transfer.

- **Use a stable, unique key for each transfer**, for example an invoice ID from your data: `{{ $json.invoiceId }}`. A retry then reuses the same key.
- **An empty field only protects against the n8n setting Retry On Fail.** In version 3, n8n then repeats the same key. In version 2, every attempt has a new random key. Neither protects you if you run the workflow again.
- **Keys expire after 30 minutes.** A later run with the same key makes a new transfer. The check for an earlier transfer covers the time after that.
- **Do not share a key between items.** If several items in one run have the same key, the node makes no transfer for them and reports an error.

## Known limitations

- **Not available:** Terminals. Use the n8n **HTTP Request** node with the Qonto credential for these.
- **Sandbox:** The Qonto sandbox requires a staging token from the Developer Portal, which you enter in the credential. The node sends it with every request. Connecting an OAuth2 credential to the sandbox probably still fails, because n8n cannot add this token when it requests the access token. This was not tested.

## Contributing

Contributions are welcome, and you do not need a Qonto account to start. This gives you a local n8n with the nodes from the source code and a mocked Qonto API:

```bash
git clone --branch develop https://github.com/DtNeo/n8n-qonto-node.git
cd n8n-qonto-node
docker compose --profile mock up
```

[CONTRIBUTING.md](CONTRIBUTING.md) explains the next steps, the structure of the code and how to add an operation. Ideas and bug reports help, too: [open an issue](https://github.com/DtNeo/n8n-qonto-node/issues/new/choose).

## Contributors

Thanks to everyone who has worked on this node:

<table>
  <tr>
    <td align="center">
      <a href="https://github.com/DtNeo"><img src="https://github.com/DtNeo.png?size=96" width="96" alt=""><br>Aurélien Denot</a>
    </td>
    <td align="center">
      <a href="https://github.com/eddylackmann"><img src="https://github.com/eddylackmann.png?size=96" width="96" alt=""><br>Eddy Lackmann</a>
    </td>
    <td align="center">
      <a href="https://github.com/KadDarem"><img src="https://github.com/KadDarem.png?size=96" width="96" alt=""><br>KadDarem</a>
    </td>
    <td align="center">
      <a href="https://github.com/NHanser"><img src="https://github.com/NHanser.png?size=96" width="96" alt=""><br>NHanser</a>
    </td>
  </tr>
</table>

## Changelog

See [CHANGELOG.md](CHANGELOG.md). New versions are also listed under [Releases](https://github.com/DtNeo/n8n-qonto-node/releases).

## Resources

- [Qonto API documentation](https://docs.qonto.com/)
- [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/installation-and-management)

## License

[MIT](LICENSE.md)
