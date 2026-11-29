/**
 * release sanity checks, run before `npm version` and in the release workflow:
 * - the version is the same in package.json, package-lock.json, public/appinfo.json and service/package.json
 * - optionally the version matches the expected one (the release tag without "v")
 * - no mock adapters or mock timestamp are active
 *
 * usage: node scripts/check-release.js [expectedVersion]
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const readJson = (file) => JSON.parse(read(file));

const errors = [];

const version = readJson('package.json').version;
const lock = readJson('package-lock.json');
const expected = {
    'package-lock.json': version,
    'package-lock.json (packages[""])': version,
    // webOS only accepts X.Y.Z in appinfo.json, see sync-version.js
    'public/appinfo.json': version.split('-')[0],
    'service/package.json': version
};
const actual = {
    'package-lock.json': lock.version,
    'package-lock.json (packages[""])': lock.packages && lock.packages[''] && lock.packages[''].version,
    'public/appinfo.json': readJson('public/appinfo.json').version,
    'service/package.json': readJson('service/package.json').version
};
Object.keys(expected).forEach((file) => {
    if (actual[file] !== expected[file]) {
        errors.push(file + ' has version ' + actual[file] + ', expected ' + expected[file] + ' (run: npm version)');
    }
});

const expectedVersion = process.argv[2];
if (expectedVersion && expectedVersion !== version) {
    errors.push('package.json has version ' + version + ', but the release is ' + expectedVersion);
}

// mock switches for desktop development must be reverted before a release
if (/^\s*\w+:\s*new Mock\w+\(/m.test(read('src/config/Config.ts'))) {
    errors.push('src/config/Config.ts uses mock adapters');
}
if (/^\s*return 1607462851000/m.test(read('src/utils/EPGUtils.ts'))) {
    errors.push('src/utils/EPGUtils.ts getNow() returns the mock timestamp');
}

if (errors.length > 0) {
    errors.forEach((error) => console.error('✗ ' + error));
    process.exit(1);
}
console.log('✓ release checks passed for ' + version);
