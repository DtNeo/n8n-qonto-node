# Releasing a version

The [Release workflow](../.github/workflows/release.yml) releases the version in `package.json` as soon as it reaches `main`. If that version already has a tag, nothing happens.

> [!NOTE]
> The default branch is called `master` until an admin renames it to `main`. Until then, read `master` wherever this guide says `main`. The workflows accept both names, and only the default branch releases.

## Steps

1. Create a branch from `develop` and set the version, for example with `npm version 3.0.0 --no-git-tag-version`.
2. In [CHANGELOG.md](../CHANGELOG.md), add the heading `## 3.0.0 - YYYY-MM-DD` below **Unreleased**, so that the changes belong to the new version and **Unreleased** is empty.
3. Check the note about versions at the top of the [README](../README.md).
4. Run `npm run check:release`. It prints the release notes or says what is missing.
5. Merge the branch into `develop`, then open a pull request from `develop` to `main`. Its check **Version and changelog** shows what will be released.
6. Merge the pull request. The workflow runs all tests and security checks, then creates the tag `v3.0.0` and the GitHub release with the notes and the package as a `.tgz` file.

A version with a suffix, such as `3.0.0-beta.1`, becomes a pre-release. On npm it gets the tag `next`, so normal installations do not receive it.

If a check fails, no tag and no release are created. Run the failed jobs again, or fix the problem on `main` through another pull request.

## Publishing to npm

This is off by default. Once it is on, the workflow also publishes each new version to npm through [trusted publishing](https://docs.npmjs.com/trusted-publishers). This needs no npm token and adds a provenance statement, which n8n [requires for verified nodes](https://docs.n8n.io/connect/create-nodes/deploy-your-node/submit-community-nodes).

The owner of the npm package and of this repository sets it up once:

1. **GitHub, Settings > Environments:** create the environment `npm` and allow only the branch `main` to deploy to it. Without this limit, everyone who can push a branch could publish to npm. If the branch is renamed later, change the name here too.
2. **npm, settings of `n8n-nodes-qonto` > Trusted publishing:** add GitHub Actions with these values and allow `npm publish`.

   | Field | Value |
   | --- | --- |
   | Organization or user | `DtNeo` |
   | Repository | `n8n-qonto-node` |
   | Workflow filename | `release.yml` |
   | Environment name | `npm` |

3. **GitHub, Settings > Secrets and variables > Actions > Variables:** add `NPM_PUBLISH` with the value `true`.

Do this shortly before a release: npm removes the setting if nothing is published with it within two days. Versions that were released on GitHub before are not published to npm afterwards.

After the first successful release, the owner can select **Require two-factor authentication and disallow tokens** in the publishing access of the package on npm.
