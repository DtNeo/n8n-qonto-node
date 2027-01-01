const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const dist = path.resolve(root, process.env.DIST_DIR ?? 'dist');

if (process.argv[2] === 'clean') {
	fs.rmSync(dist, { recursive: true, force: true });
} else {
	for (const dir of ['nodes', 'credentials']) {
		for (const file of fs.readdirSync(path.join(root, dir), { recursive: true })) {
			if (!/\.(png|svg)$/.test(file)) continue;
			const target = path.join(dist, dir, file);
			fs.mkdirSync(path.dirname(target), { recursive: true });
			fs.copyFileSync(path.join(root, dir, file), target);
		}
	}
}
