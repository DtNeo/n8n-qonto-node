# Contributing

Thank you for helping with the Qonto nodes for n8n. Code, documentation, bug reports and ideas are all welcome. This project follows a [Code of Conduct](CODE_OF_CONDUCT.md).

## Report a bug or suggest something

[Open an issue](https://github.com/DtNeo/n8n-qonto-node/issues/new/choose) and choose a template. Never include API keys, IBANs or other account data, also not in screenshots and exported workflows.

Please open an issue before you start on a larger change, so that we can agree on the approach first.

## Make a change

1. Fork the repository and create a branch from `develop`.
2. Start the [local n8n](#local-n8n-with-docker) and make the change. To add an operation, see [below](#add-an-operation).
3. Run `npm run lint`, `npm test` and `npm run check:package`.
4. If users notice the change, describe it under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).
5. Open a pull request against `develop`. CI runs the same checks again.

Code, comments, commits and pull requests are in English. After your first merged pull request, add yourself to the contributors in the [README](README.md#contributors), or ask us to do it.

## Local n8n with Docker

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

## Build and test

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

## Structure of the code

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

Version 2 of the node only receives fixes, because existing workflows depend on it. New features belong in version 3.

## Add an operation

1. Add a file for the operation in `nodes/Qonto/v3/resources/<resource>/` and list it in the `index.ts` next to it. The editor fields and the request belong in the same file.
2. Describe the documented request and response in `test/v3/operations.test.js`. A test fails if an operation is missing there.
3. Add the operation to the table under [Version 3](README.md#version-3) in the README. A test compares the lists of operations and events with the code.
4. If it is useful for trying the operation, add it to the mocked Qonto API in `dev/mock-qonto.js`.

Use the [Qonto API documentation](https://docs.qonto.com/) as the source for fields and limits. An operation that moves money needs an idempotency key and the check for an earlier transfer, see `nodes/Qonto/v3/resources/transfer/create.ts`. Also set `isLockedForAgents`, so that AI agents cannot use it.

If a change would affect saved nodes, for example a new default, apply it to version 3.1 only, see `nodes/Qonto/v3/version3.ts`. Use the fields in `nodes/Qonto/v3/searchFields.ts` for clients, suppliers, beneficiaries and invoices.
