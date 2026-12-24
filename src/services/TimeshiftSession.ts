export interface TimeshiftRecording {
    uuid: string;
    filename: string;
    isRecording: boolean;
}

/** the part of TVHDataService that is needed here */
export interface TimeshiftApi {
    createTimeshift(channelUuid: string, stop: number): Promise<string>;
    extendTimeshift(uuid: string, stop: number): Promise<void>;
    retrieveTimeshifts(): Promise<TimeshiftRecording[]>;
    deleteTimeshift(uuid: string): Promise<void>;
    getTimeshiftUrl(uuid: string, authToken?: string): string;
}

export interface TimeshiftSource {
    url: string;
    /** transport stream, otherwise matroska or whatever the dvr profile creates */
    isMpegTs: boolean;
}

export type TimeshiftEnd = 'limit' | 'failed';

// the recording ends by itself this long after the last sign of life, e.g. if the tv lost power
const LEASE = 5 * 60;
const LEASE_RENEWAL = 60 * 1000;
// the whole recording, it goes on while the viewer watches behind live
const MAX_DURATION = 4 * 60 * 60;
const START_ATTEMPTS = 15;
const DELETE_ATTEMPTS = 3;

/**
 * Pause for live tv: records the channel while the picture is frozen, playback
 * then goes on from that recording. One session lasts until live tv is back.
 */
export default class TimeshiftSession {
    private uuid?: string;
    private isEnded = false;
    private isRelayStarted = false;
    private pauseTimer?: ReturnType<typeof setTimeout>;
    private leaseTimer?: ReturnType<typeof setInterval>;
    private source: Promise<TimeshiftSource>;
    private startTime = Date.now();

    /**
     * @param onEnd the session gave up by itself, live tv has to be started again
     */
    constructor(
        private api: TimeshiftApi,
        private relay: TimeshiftRelayInterface,
        channelUuid: string,
        private pauseLimit: number,
        private onEnd: (reason: TimeshiftEnd) => void,
        authToken?: string
    ) {
        this.source = this.start(channelUuid, authToken);
        this.source.catch((error) => {
            if (this.isEnded) return;
            console.log('Failed to pause live tv: ', JSON.stringify(error));
            this.giveUp('failed');
        });
        this.pause();
    }

    /** picture was frozen (again) */
    pause() {
        this.clearPauseTimer();
        this.pauseTimer = setTimeout(() => this.giveUp('limit'), this.pauseLimit * 60 * 1000);
    }

    /** picture is moving again */
    resume() {
        this.clearPauseTimer();
    }

    /** resolves as soon as the recording can be played, rejects if the session ended */
    getSource() {
        return this.source;
    }

    /** stop recording and delete it */
    end() {
        if (this.isEnded) return;
        this.isEnded = true;
        this.clearPauseTimer();
        this.leaseTimer && clearInterval(this.leaseTimer);
        if (this.isRelayStarted) {
            this.relay.stop().catch((error) => console.log('Failed to stop relay: ', JSON.stringify(error)));
        }
        this.uuid && TimeshiftSession.delete(this.api, this.uuid);
    }

    /** delete what an earlier run of the app left behind */
    static async cleanUp(api: TimeshiftApi) {
        try {
            const recordings = await api.retrieveTimeshifts();
            await Promise.all(recordings.map((recording) => TimeshiftSession.delete(api, recording.uuid)));
        } catch (error) {
            console.log('Failed to clean up paused live tv: ', JSON.stringify(error));
        }
    }

    private static async delete(api: TimeshiftApi, uuid: string) {
        for (let attempt = 1; attempt <= DELETE_ATTEMPTS; attempt++) {
            try {
                await api.deleteTimeshift(uuid);
                return;
            } catch (error) {
                console.log('Failed to delete paused live tv: ', JSON.stringify(error));
                await delay(2000);
            }
        }
    }

    private async start(channelUuid: string, authToken?: string): Promise<TimeshiftSource> {
        const uuid = await this.api.createTimeshift(channelUuid, this.getLeaseEnd());
        if (this.isEnded) {
            // switched away in the meantime
            TimeshiftSession.delete(this.api, uuid);
            throw new Error('ended');
        }
        this.uuid = uuid;
        this.leaseTimer = setInterval(() => {
            this.api
                .extendTimeshift(uuid, this.getLeaseEnd())
                .catch((error) => console.log('Failed to extend paused live tv: ', JSON.stringify(error)));
        }, LEASE_RENEWAL);

        const recording = await this.waitForFile(uuid);
        this.isRelayStarted = true;
        const url = await this.relay.start(this.api.getTimeshiftUrl(uuid, authToken));
        if (this.isEnded) {
            throw new Error('ended');
        }
        return { url, isMpegTs: /\.(ts|m2ts|mpg|mpeg)$/i.test(recording.filename) };
    }

    private async waitForFile(uuid: string) {
        for (let attempt = 1; attempt <= START_ATTEMPTS && !this.isEnded; attempt++) {
            const recordings = await this.api.retrieveTimeshifts();
            const recording = recordings.find((candidate) => candidate.uuid === uuid);
            if (recording && recording.isRecording && recording.filename) {
                return recording;
            }
            await delay(1000);
        }
        throw new Error('recording did not start');
    }

    private getLeaseEnd() {
        const now = Date.now();
        return Math.floor(Math.min(now / 1000 + LEASE, this.startTime / 1000 + MAX_DURATION));
    }

    private giveUp(reason: TimeshiftEnd) {
        if (this.isEnded) return;
        this.end();
        this.onEnd(reason);
    }

    private clearPauseTimer() {
        this.pauseTimer && clearTimeout(this.pauseTimer);
        this.pauseTimer = undefined;
    }
}

const delay = (millis: number) => new Promise<void>((resolve) => setTimeout(resolve, millis));
