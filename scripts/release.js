// Checks that the version in package.json can be released and prints its notes from the changelog.
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

/** Notes of the given version, which must be the newest one in the changelog. */
function getReleaseNotes(changelog, version) {
	const [, ...sections] = changelog.split(/^## /m);
	const entries = sections.map((section) => {
		const [heading, ...lines] = section.split('\n');
		return { heading: heading.trim(), notes: lines.join('\n').trim() };
	});
	const newest = entries.find(({ heading }) => heading !== 'Unreleased');

	if (!newest || newest.heading.split(' - ')[0] !== version) {
		throw new Error(
			`The newest version in CHANGELOG.md must be ${version} as in package.json, but is ${newest?.heading ?? 'missing'}`,
		);
	}
	if (!/ - \d{4}-\d{2}-\d{2}$/.test(newest.heading)) {
		throw new Error(`The heading in CHANGELOG.md must be "## ${version} - YYYY-MM-DD"`);
	}
	if (!newest.notes) {
		throw new Error(`CHANGELOG.md has no notes for ${version}`);
	}
	return newest.notes;
}

/** Changes that are not assigned to a version yet would be released without being mentioned. */
function checkNothingUnreleased(changelog) {
	const [, unreleased = ''] = changelog.split(/^## Unreleased$/m);
	if (unreleased.split(/^## /m)[0].trim()) {
		throw new Error(
			'CHANGELOG.md still has unreleased changes. Move them to a new version and set it in package.json',
		);
	}
}

module.exports = { getReleaseNotes, checkNothingUnreleased };

if (require.main === module) {
	try {
		const changelog = read('CHANGELOG.md');
		const notes = getReleaseNotes(changelog, JSON.parse(read('package.json')).version);
		checkNothingUnreleased(changelog);
		console.log(notes);
	} catch (error) {
		console.error(error.message);
		process.exitCode = 1;
	}
}
