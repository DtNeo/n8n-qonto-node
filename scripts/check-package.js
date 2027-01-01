// Installs the packed package the way n8n does and checks that n8n could load it.
const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'n8n-nodes-qonto-'));
const npm = (args, cwd) => execFileSync('npm', args, { cwd, encoding: 'utf8' });

try {
	const [{ filename }] = JSON.parse(
		npm(['pack', '--json', '--ignore-scripts', '--pack-destination', temp], root),
	);
	fs.writeFileSync(path.join(temp, 'package.json'), '{"private":true}');
	npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', path.join(temp, filename)], temp);

	const { name, n8n } = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
	const installed = path.join(temp, 'node_modules', name);

	for (const file of [...n8n.nodes, ...n8n.credentials]) {
		const className = path.basename(file).split('.')[0];
		const instance = new (require(path.join(installed, file))[className])();
		const { icon } = instance.description ?? {};
		if (icon && !fs.existsSync(path.join(installed, path.dirname(file), icon.replace('file:', '')))) {
			throw new Error(`${className}: icon is missing from the package`);
		}
		console.log(`${className} loads from the packed package`);
	}
} finally {
	fs.rmSync(temp, { recursive: true, force: true });
}
