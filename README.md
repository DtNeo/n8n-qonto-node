## Release version

## What's New in Version 0.2.0

This version brings several major improvements and new features, thanks to community contributions.

*   **Filter Transactions by Bank Account ID**: In addition to filtering by IBAN, you can now use the internal `Bank Account ID` to list transactions, offering more flexibility.
*   **Upload Attachments to Transactions**: You can now upload files (invoices, receipts) directly to a transaction using a binary file input in your workflow.
*   **General Fixes & Improvements**:
    *   Corrected several parameter names to align with the latest Qonto API documentation.
    *   Project dependencies have been updated to ensure compatibility with recent versions of n8n.
    *   Improved code quality by adopting stricter linting rules.
    *   
package.json
  "version": "0.1.2"
Qonto.node.json
	"nodeVersion": "2"
Qonto.node.ts
	version: 2

# n8n-nodes-qonto

This is an n8n community node. It lets you use app/Qonto in your n8n workflows.

Qonto's API is organized around REST. It uses built-in HTTP features, like HTTP authentication and HTTP verbs, which are understood by off-the-shelf HTTP clients. JSON is returned in all API responses, including errors.

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation.

## Operations

[API Documentation requests](https://api-doc.qonto.com/docs/business-api/6434cbb9d968d-qonto)

## Credentials

### login:key

You can find it in your Qonto account.
[API documentation](https://api-doc.qonto.com/docs/business-api/72b66de24898e-introduction)

### Oauth2

Connect partner portal: https://getqonto.atlassian.net/servicedesk/customer/portal/5

## Usage

You can access all the basic information:
- Organization and its bank_accounts (including balances)
- Beneficiaries
- Labels
- Memberships
- Transactions
- And more

With an OAuth2 connection you can do more:
create transfers, upload attachments, manage beneficiaries, and even approve or decline requests.


## Development

* `npm ci --ignore-scripts` installs the development tools.
* `npm run lint` checks the code style.
* `npm test` builds the node and runs all operations against a mocked Qonto API. No credentials are needed.
* `npm run check:package` checks that the packed package can be loaded by n8n.

### Releasing

1. Merge `develop` into `master` with the new version in `package.json`.
2. Push a matching tag on `master`, such as `v0.3.0`.

GitHub Actions then runs the checks, builds the package and attaches it as a `.tgz` file to a GitHub release. Nothing is published to npm.

To install the file in a self-hosted n8n, run this on the n8n host and restart n8n:

```
mkdir -p ~/.n8n/nodes
cd ~/.n8n/nodes
npm install /path/to/n8n-nodes-qonto-0.3.0.tgz
```

## Resources

* [n8n community nodes documentation](https://docs.n8n.io/integrations/community-nodes/)
* [qonto API documentation](https://api-doc.qonto.com/docs/business-api/)

