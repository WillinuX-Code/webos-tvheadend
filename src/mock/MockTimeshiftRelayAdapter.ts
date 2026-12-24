/** no local relay in a desktop browser, plays the recording directly */
export default class MockTimeshiftRelayAdapter implements TimeshiftRelayInterface {
    async start(url: string) {
        return url;
    }

    async stop() {
        return '';
    }
}
