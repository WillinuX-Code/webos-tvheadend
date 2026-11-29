/**
 * writes the Homebrew Channel manifest for the packaged ipk,
 * it is uploaded next to the ipk to the GitHub release
 *
 * usage: node scripts/gen-manifest.js <dir with the ipk>
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const outDir = path.resolve(process.argv[2] || 'dist');
const appInfo = JSON.parse(fs.readFileSync(path.join(root, 'public/appinfo.json'), 'utf8'));

// file name as created by ares-package
const ipkName = appInfo.id + '_' + appInfo.version + '_all.ipk';
const ipkPath = path.join(outDir, ipkName);
if (!fs.existsSync(ipkPath)) {
    console.error('✗ ' + ipkPath + ' not found, run ares-package first');
    process.exit(1);
}
const sha256 = crypto.createHash('sha256').update(fs.readFileSync(ipkPath)).digest('hex');

const manifest = {
    id: appInfo.id,
    version: appInfo.version,
    type: appInfo.type,
    title: appInfo.title,
    iconUri: 'https://raw.githubusercontent.com/WillinuX-Code/webos-tvheadend/master/public/appicon.png',
    sourceUrl: 'https://github.com/WillinuX-Code/webos-tvheadend',
    rootRequired: false,
    // relative to the manifest, both are assets of the same release
    ipkUrl: ipkName,
    ipkHash: {
        sha256: sha256
    }
};

const manifestPath = path.join(outDir, appInfo.id + '.manifest.json');
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
console.log('✓ ' + manifestPath + ' (sha256 ' + sha256 + ')');
