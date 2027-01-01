const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const { checkNothingUnreleased, getReleaseNotes } = require('../scripts/release.js');

const read = (file) => readFileSync(join(__dirname, '..', file), 'utf8');

const changelog = `# Changelog

## Unreleased

## 1.1.0 - 2026-02-01

- Second

### Details

- More

## 1.0.0 - 2026-01-01

- First
`;

test('the changelog and the lock file match the version of the package', () => {
	const { version } = JSON.parse(read('package.json'));
	const lock = JSON.parse(read('package-lock.json'));
	assert.match(version, /^\d+\.\d+\.\d+(-[0-9a-z.]+)?$/);
	assert.equal(lock.version, version);
	assert.equal(lock.packages[''].version, version);
	assert.ok(getReleaseNotes(read('CHANGELOG.md'), version));
});

test('the release notes contain only the section of the version', () => {
	assert.equal(getReleaseNotes(changelog, '1.1.0'), '- Second\n\n### Details\n\n- More');
});

test('a version without a complete changelog entry cannot be released', () => {
	assert.throws(() => getReleaseNotes(changelog, '1.2.0'), /must be 1\.2\.0/);
	assert.throws(() => getReleaseNotes(changelog, '1.0.0'), /must be 1\.0\.0/);
	assert.throws(() => getReleaseNotes('# Changelog\n', '1.0.0'), /missing/);
	assert.throws(() => getReleaseNotes('## 1.0.0\n\n- First\n', '1.0.0'), /YYYY-MM-DD/);
	assert.throws(() => getReleaseNotes('## 1.0.0 - 2026-01-01\n', '1.0.0'), /no notes/);
});

test('unreleased changes block a release', () => {
	assert.doesNotThrow(() => checkNothingUnreleased(changelog));
	assert.doesNotThrow(() => checkNothingUnreleased('# Changelog\n\n## 1.0.0 - 2026-01-01\n\n- First\n'));
	assert.throws(
		() => checkNothingUnreleased(changelog.replace('## Unreleased\n', '## Unreleased\n\n- New\n')),
		/unreleased changes/,
	);
});
