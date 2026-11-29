/**
 * copies the version from package.json into public/appinfo.json and service/package.json,
 * runs as npm "version" hook, so `npm version X.Y.Z` bumps all files in one commit
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const version = require(path.join(root, 'package.json')).version;
// webOS only accepts X.Y.Z in appinfo.json, so pre-release suffixes (-rc.0) are dropped there
const appVersion = version.split('-')[0];

const setVersion = (file, newVersion) => {
    const filePath = path.join(root, file);
    const content = fs.readFileSync(filePath, 'utf8');
    // replace only the version value to keep the file formatting
    const updated = content.replace(/("version"\s*:\s*")[^"]*(")/, '$1' + newVersion + '$2');
    if (updated === content && !content.includes('"version": "' + newVersion + '"')) {
        throw new Error('no version field found in ' + file);
    }
    fs.writeFileSync(filePath, updated);
    console.log(file + ' -> ' + newVersion);
};

setVersion('public/appinfo.json', appVersion);
setVersion('service/package.json', version);
