import { TVHDataServiceParms } from "../services/TVHDataService";

const STORAGE_TVH_SETTING_KEY = 'TVH_SETTINGS';
const STORAGE_KEY_LAST_CHANNEL = 'lastChannel';
const STORAGE_KEY_EPG_LAYOUT = 'epgLayout';
const STORAGE_KEY_PAUSE_LIMIT = 'pauseLimitMinutes';
const DEFAULT_PAUSE_LIMIT = 60;

export enum EPGLayout {
    GRID = 'grid',
    MAGAZINE = 'magazine'
}

export default class StorageHelper {
    static getTvhSettings = () => {
        const settingsStr = localStorage.getItem(STORAGE_TVH_SETTING_KEY);
        console.log(settingsStr);
        return settingsStr ? JSON.parse(settingsStr) as TVHDataServiceParms : undefined;
    };

    static setTvhSettings = (settings: TVHDataServiceParms) => {
        localStorage.setItem(STORAGE_TVH_SETTING_KEY, JSON.stringify(settings));
    };

    static getLastChannelIndex = (): number => {
        const indexStr = localStorage.getItem(STORAGE_KEY_LAST_CHANNEL);
        return (indexStr && parseInt(indexStr)) || 0;
    };

    static setLastChannelIndex = (index: number) => {
        localStorage.setItem(STORAGE_KEY_LAST_CHANNEL, index.toString());
    };

    static getLastAudioTrackIndex = (channelName: string): number => {
        const indexStr = localStorage.getItem(channelName);
        return (indexStr && parseInt(indexStr)) || 0;
    };

    static setLastAudioTrackIndex = (channelName: string, index: number) => {
        localStorage.setItem(channelName, index.toString());
    };

    /** minutes after which paused live tv is given up */
    static getPauseLimit = (): number => {
        const minutes = parseInt(localStorage.getItem(STORAGE_KEY_PAUSE_LIMIT) || '');
        return minutes > 0 ? minutes : DEFAULT_PAUSE_LIMIT;
    };

    static setPauseLimit = (minutes: number) => {
        localStorage.setItem(STORAGE_KEY_PAUSE_LIMIT, minutes.toString());
    };

    static getEpgLayout = (): EPGLayout => {
        const layout = localStorage.getItem(STORAGE_KEY_EPG_LAYOUT);
        return layout === EPGLayout.MAGAZINE ? EPGLayout.MAGAZINE : EPGLayout.GRID;
    };

    static setEpgLayout = (layout: EPGLayout) => {
        localStorage.setItem(STORAGE_KEY_EPG_LAYOUT, layout);
    };
}
