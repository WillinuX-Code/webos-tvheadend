import '@procot/webostv/webOSTV';

/** starts and stops the local stream of a growing recording, see service/timeshiftrelay.js */
export default class TimeshiftRelayAdapter implements TimeshiftRelayInterface {
    start(url: string): Promise<string> {
        return this.request({ action: 'start', url: url });
    }

    stop(): Promise<string> {
        return this.request({ action: 'stop' });
    }

    private request(parameters: { action: string; url?: string }): Promise<string> {
        return new Promise<string>((resolve, reject) => {
            global.webOS.service.request('luna://com.willinux.tvh.app.proxy', {
                method: 'timeshift',
                parameters: parameters,
                onSuccess: (res: ProxySuccessResponse<string>) => resolve(res.result),
                onFailure: (res: ProxyErrorResponse) => reject(res)
            });
        });
    }
}
