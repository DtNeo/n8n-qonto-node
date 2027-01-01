# Upgrade to version 3

Existing workflows keep version 2 of the Qonto node when you update the package. Version 2 only receives fixes, which the [changelog](../README.md#changelog) lists. New nodes use version 3. You can use both versions in one workflow and replace the nodes one at a time.

n8n cannot convert a node by itself, because names, fields and results are different.

## Steps

1. Add a new **Qonto** node next to the old one. It uses version 3.
2. Select the matching operation from the table below and the same credential.
3. Enter the fields again.
4. Run both nodes with the same input if the operation only reads data. Compare the results.
5. Adjust the expressions in the following nodes, connect the new node and delete the old one.

Do not run both nodes to compare an operation that changes something. For transfers, this would move the money twice.

## What is different

| | Version 2 | Version 3 |
| --- | --- | --- |
| Result of a single entry | Wrapped, for example `{{ $json.transaction.amount }}` | Direct, for example `{{ $json.amount }}` |
| List Requests | One item that contains the first page | One item for each request |
| Account of **Transaction > Get Many** | IBAN or account ID | A list to choose from, or an account ID |
| Order of transactions | Decided by Qonto | **Sort By**, with the newest settled transactions first |
| Labels and attachments of transactions | Filters that may have no effect | **Include** |
| Errors | General message of the HTTP request | Message of Qonto with the field and a trace ID |

## Operations

| Version 2 | Version 3 |
| --- | --- |
| Attachment: Upload Attachment, Show Attachment | Attachment: Upload, Get |
| Attachments in a Transaction: Upload, List, Remove an Attachment, Remove All Attachments | Attachment: Upload to Transaction, Get Many, Remove From Transaction, Remove All From Transaction |
| Beneficiary: List, Show, Untrust a List | Beneficiary: Get Many, Get, Untrust |
| Card: List Cards, Create a New Virtual Card, Retrieve Card Data View URL | Card: Get Many, Create, Get Details URL |
| Client: Get a List, Get Details, Create | Client: Get Many, Get, Create |
| Client Invoice: List, Show, Create | Client Invoice: Get Many, Get, Create |
| Credit Note: Get a List, Get Details | Credit Note: Get Many, Get |
| External Transfer: List, Show, Create | SEPA Transfer: Get Many, Get, Create |
| Insurance Contract: Get, Create, Upload a PDF Document, Delete Uploaded Document | Insurance Contract: Get, Create, Upload Document, Delete Document |
| Internal Transaction: Create Internal Transfer | Internal Transfer: Create |
| Label: List, Show | Label: Get Many, Get |
| Membership: List, Get Details, Create and Invite | Member: Get Many, Get Own, Invite |
| Organization: Get Organization and Its Bank_accounts | Organization: Get, or Bank Account: Get Many |
| Request: List, Approve, Decline | Request: Get Many, Approve, Decline |
| Statement: List, Show | Statement: Get Many, Get |
| Supplier Invoice: Get a List, Create with Attachments | Supplier Invoice: Get Many, Upload |
| Team: List, Create | Team: Get Many, Create |
| Transaction: List, Retrieve | Transaction: Get Many, Get |

Workflows that regularly ask for new transactions or invoices can use one of the [triggers](../README.md#polling-trigger) instead of a schedule.

## Operations of version 2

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

² May require Strong Customer Authentication, which the node does not support. See [Limitations of version 2](#limitations-of-version-2).

³ Requires OAuth2. Qonto does not accept an API key for this action.

### Not working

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

These operations will not be repaired in version 2. Use version 3, or call the endpoint with the n8n **HTTP Request** node. The [Qonto API reference](https://docs.qonto.com/api-reference/introduction) describes all endpoints.

### Limitations of version 2

- **Strong Customer Authentication (SCA):** Qonto asks the user to confirm sensitive actions, such as approving a request or paying a beneficiary that is not trusted. Version 2 cannot complete this step, so Qonto rejects these actions. Transfers to [trusted beneficiaries](https://docs.qonto.com/guides/psd2/make-a-transfer) do not need it.
- **Older endpoints:** The Beneficiary and External Transfer resources use `/v2/beneficiaries` and `/v2/external_transfers`. Qonto now only documents their replacements under `/v2/sepa`, so the sign-in methods and scopes listed here for these resources are those of the replacements. New SEPA transfers there also require a payee verification, which only version 3 performs.
- **List Requests:** This operation has no **Return All** option. It returns the first page as a single item.
- **Labels and Attachments filters:** In **List Transactions**, these two options do not use the parameter that Qonto currently documents, so the details may be missing from the output.
