import '@procot/webostv/webOSTV';

// ~30s at a 2s interval before startup gives up and shows the settings screen
const MAX_PING_ATTEMPTS = 15;

export default class HttpProxyServiceAdapter implements HttpProxyInterface {
    call<T>(params: ProxyRequestParams): Promise<T> {
        return new Promise<T>((resolve, reject) => {
            console.log('lsa:%s start', params.url);
            global.webOS.service.request('luna://com.willinux.tvh.app.proxy', {
                method: 'proxy',
                parameters: params,
                onSuccess: (res: ProxySuccessResponse<string>) => {
                    try {
                        resolve(JSON.parse(res.result) as T);
                    } catch {
                        resolve((res.result as unknown) as T);
                    }
                },
                onFailure: (res: ProxyErrorResponse) => reject(res),
                onComplete: () => {
                    console.log('lsa:%s end', params.url);
                }
            });
        });
    }

    isAvailable(): Promise<boolean> {
        return this.ping(1);
    }

    private ping(count: number): Promise<boolean> {
        return new Promise<boolean>((resolve, reject) => {
            const retry = (error: unknown) => {
                if (count >= MAX_PING_ATTEMPTS) {
                    reject(error);
                    return;
                }
                setTimeout(() => {
                    this.ping(count + 1).then(resolve).catch(reject);
                }, 2000); // Retry in 2 seconds
            };
            global.webOS.service.request('luna://com.willinux.tvh.app.proxy', {
                method: 'ping',
                parameters: {},
                onSuccess: function (res) {
                    if (res.returnValue) {
                        console.log('http proxy is available!');
                        resolve(true);
                    } else {
                        console.log('http proxy not available yet, retry ' + count);
                        retry(res);
                    }
                },
                onFailure: function (err) {
                    console.error('Error checking service, retry ' + count + ':', err);
                    retry(err);
                }
            });
        });
    }

}

