const fs = require('fs');

// the only file the app needs; the caller's filename is ignored so other apps
// on the TV cannot read or write arbitrary files through this public method
const EPG_CACHE_FILE = 'epgcache.json';

exports.handleFileIO = handleFileIO;
/**
 * Read or write file to disk
 * 
 * @param {*} message 
 */
function handleFileIO(message) {
    if (message.payload.write) {
        fs.writeFile(EPG_CACHE_FILE, JSON.stringify(message.payload.data), function (err) {
            if (err) {
                message.respond({
                    returnValue: false,
                    errorText: "failed to write file: " + err.message,
                    errorCode: err.code,
                });
                return;
            }
            message.respond({
                returnValue: true,
            });
        });
    }

    if (message.payload.read) {
        fs.readFile(EPG_CACHE_FILE, function (err, data) {
            if (err) {
                message.respond({
                    returnValue: false,
                    errorText: "failed to read file: " + err.message,
                    errorCode: err.code,
                });
                return;
            }
            // a corrupt file (e.g. power loss during write) must not crash the service
            var result;
            try {
                result = JSON.parse(data);
            } catch (parseError) {
                message.respond({
                    returnValue: false,
                    errorText: "failed to parse file: " + parseError.message,
                    errorCode: -1,
                });
                return;
            }
            message.respond({
                returnValue: true,
                result: result
            });
        });
    }

}
