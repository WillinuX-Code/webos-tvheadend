var http = require('http');
var https = require('https');
var url = require('url');

// TVHeadend serves only what a recording holds at the moment of the request, so a
// recording that is still growing ends too early in the player. The relay hands it
// to the player as one endless stream and keeps asking for the next part.
// Parts are kept small: TVHeadend drops clients that read too slowly.
var CHUNK_SIZE = 8 * 1024 * 1024;
var POLL_INTERVAL = 500;
// no new data for this long means the recording is over (or never started)
var END_TIMEOUT = 15000;
var SOCKET_TIMEOUT = 10000;

var server = null;
var port = 0;
var session = null; // { id, target }, only one at a time
var clients = [];

exports.handleTimeshift = handleTimeshift;
exports.settings = { pollInterval: POLL_INTERVAL, endTimeout: END_TIMEOUT, chunkSize: CHUNK_SIZE };

/**
 * action start: relay the recording with the given url, responds with the local stream url
 * action stop: drop the player connection and forget the recording
 *
 * @param {*} message
 */
function handleTimeshift(message) {
    var payload = message.payload || {};
    if (payload.action === 'start') {
        if (!/^https?:\/\/[^\/]+\/(.*\/)?dvrfile\/[0-9a-f]+(\?.*)?$/i.test(payload.url || '')) {
            message.respond({ returnValue: false, errorText: 'not a recording url', errorCode: 1 });
            return;
        }
        stopSession();
        session = { id: Math.random().toString(36).substr(2), target: payload.url };
        var started = session;
        listen(function (err) {
            if (err) {
                message.respond({ returnValue: false, errorText: err.message, errorCode: 1 });
                return;
            }
            message.respond({ returnValue: true, result: 'http://127.0.0.1:' + port + '/' + started.id });
        });
    } else if (payload.action === 'stop') {
        stopSession();
        message.respond({ returnValue: true });
    } else {
        message.respond({ returnValue: false, errorText: 'unknown action', errorCode: 1 });
    }
}

function stopSession() {
    session = null;
    clients.slice().forEach(function (close) {
        close();
    });
    if (server) {
        server.close();
        server = null;
    }
}

function listen(callback) {
    var created = http.createServer(handleRequest);
    var done = false;
    server = created;
    created.on('error', function (err) {
        console.log('timeshift relay error:', err.message);
        if (!done) {
            done = true;
            callback(err);
        }
    });
    // only reachable from the tv itself
    created.listen(0, '127.0.0.1', function () {
        port = created.address().port;
        done = true;
        callback();
    });
}

function handleRequest(req, res) {
    if (!session || req.url !== '/' + session.id) {
        res.writeHead(404);
        res.end();
        return;
    }
    // plain endless body, like a live stream of tvheadend
    res.useChunkedEncodingByDefault = false;
    res.shouldKeepAlive = false;
    if (req.method === 'HEAD') {
        res.writeHead(200, { 'Content-Type': 'video/mp2t', Connection: 'close' });
        res.end();
        return;
    }
    relay(session.target, res);
}

/**
 * copy the recording to the player, each player connection starts at the beginning
 */
function relay(target, res) {
    var offset = 0;
    var total = 0;
    var lastData = Date.now();
    var closed = false;
    var timer = null;
    var upstream = null;

    clients.push(close);
    res.on('close', close);
    res.on('error', close);
    next();

    function close() {
        if (closed) return;
        closed = true;
        clients.splice(clients.indexOf(close), 1);
        clearTimeout(timer);
        if (upstream) upstream.abort();
        res.end();
        if (res.socket) res.socket.destroy();
    }

    function finish() {
        if (closed) return;
        closed = true;
        clients.splice(clients.indexOf(close), 1);
        if (!res.headersSent) res.writeHead(404);
        res.end();
    }

    function wait() {
        if (closed) return;
        if (Date.now() - lastData > exports.settings.endTimeout) {
            finish();
            return;
        }
        timer = setTimeout(next, exports.settings.pollInterval);
    }

    function next() {
        if (closed) return;
        var options = url.parse(target);
        // an end past the current size is refused by tvheadend, so leave it open near the end
        var size = exports.settings.chunkSize;
        var end = total - offset > size ? offset + size - 1 : '';
        options.headers = { Range: 'bytes=' + offset + '-' + end };
        options.agent = false;

        var isDone = false;
        var isPaused = false;
        var received = 0;
        var request = (options.protocol === 'https:' ? https : http).get(options, function (resp) {
            var range = /^bytes (\d+)-\d+\/(\d+)/.exec(resp.headers['content-range'] || '');
            // tvheadend answers 200 with an error page if there is nothing new yet, and 404 before the file exists
            if (resp.statusCode !== 206 || !range || Number(range[1]) !== offset) {
                resp.resume();
                resp.on('end', done);
                resp.on('close', done);
                return;
            }
            total = Number(range[2]);
            if (!res.headersSent) {
                res.writeHead(200, {
                    'Content-Type': resp.headers['content-type'] || 'video/mp2t',
                    'Cache-Control': 'no-cache',
                    Connection: 'close'
                });
            }
            resp.on('data', function (chunk) {
                if (closed || isDone) return;
                offset += chunk.length;
                received += chunk.length;
                lastData = Date.now();
                if (!res.write(chunk)) {
                    // the player is paused or its buffer is full
                    isPaused = true;
                    resp.pause();
                    res.once('drain', function () {
                        isPaused = false;
                        lastData = Date.now();
                        if (isDone) {
                            next();
                        } else {
                            resp.resume();
                        }
                    });
                }
            });
            resp.on('end', done);
            resp.on('aborted', done);
            resp.on('close', done);
        });
        upstream = request;
        request.on('error', done);
        request.setTimeout(SOCKET_TIMEOUT, function () {
            // a paused player is no reason to give up
            if (!isPaused) request.abort();
        });

        function done() {
            if (isDone) return;
            isDone = true;
            if (closed || isPaused) return; // drain goes on from here
            if (received > 0 && offset < total) {
                next();
            } else {
                wait();
            }
        }
    }
}
