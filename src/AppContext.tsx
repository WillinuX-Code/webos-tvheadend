import React, { createContext, useState } from 'react';
import { AppViewState } from './App';
import EPGData from './models/EPGData';
import TVHDataService from './services/TVHDataService';
import StorageHelper from './utils/StorageHelper';

export enum AppVisibilityState {
    FOCUSED = 'focused',
    BLURRED = 'blurred',
    BACKGROUND = 'background',
    FOREGROUND = 'foreground'
}

type AppContext = {
    menuState: boolean;
    setMenuState: (value: boolean) => void;
    appViewState: AppViewState;
    setAppViewState: (value: AppViewState) => void;
    locale: string;
    setLocale: (value: string) => void;
    tvhDataService?: TVHDataService;
    setTvhDataService: (value?: TVHDataService) => void;
    epgData: EPGData;
    imageCache: Map<string, HTMLImageElement>;
    currentChannelPosition: number;
    setCurrentChannelPosition: (value: number) => void;
    currentRecordingPosition: number;
    setCurrentRecordingPosition: (value: number) => void;
    appVisibilityState: AppVisibilityState;
    setAppVisibilityState: (value: AppVisibilityState) => void;
    persistentAuthToken?: string; // safe persistent auth token to be used for recording stream url
    setPersistentAuthToken: (value: string) => void;
    isAnimationsEnabled: boolean;
    setAnimationsEnabled: (value: boolean) => void;
};

const AppContext = createContext({} as AppContext);

export const AppContextProvider = ({ children }: { children: JSX.Element }) => {
    const [menuState, setMenuState] = useState(false);
    const [appViewState, setAppViewState] = useState(AppViewState.TV);
    const [locale, setLocale] = useState('en-US');
    const [tvhDataService, setTvhDataService] = useState<TVHDataService>();
    const [epgData] = useState(new EPGData());
    const [imageCache] = useState(new Map<string, HTMLImageElement>());
    const [currentChannelPosition, setCurrentChannelPosition] = useState(StorageHelper.getLastChannelIndex());
    const [currentRecordingPosition, setCurrentRecordingPosition] = useState(-1);
    const [appVisibilityState, setAppVisibilityState] = useState(AppVisibilityState.FOCUSED);
    const [persistentAuthToken, setPersistentAuthToken] = useState<string>();
    const [isAnimationsEnabled, setAnimationsEnabled] = useState<boolean>(true);

    const appContext: AppContext = {
        menuState: menuState,
        setMenuState: (value: boolean) => setMenuState(value),
        appViewState: appViewState,
        setAppViewState: (value: AppViewState) => setAppViewState(value),
        locale: locale,
        setLocale: (value: string) => setLocale(value),
        tvhDataService: tvhDataService,
        setTvhDataService: (value?: TVHDataService) => setTvhDataService(value),
        epgData: epgData,
        imageCache: imageCache,
        currentChannelPosition: currentChannelPosition,
        setCurrentChannelPosition: (value: number) => setCurrentChannelPosition(value),
        currentRecordingPosition: currentRecordingPosition,
        setCurrentRecordingPosition: (value: number) => setCurrentRecordingPosition(value),
        appVisibilityState: appVisibilityState,
        setAppVisibilityState: (value: AppVisibilityState) => setAppVisibilityState(value),
        persistentAuthToken: persistentAuthToken,
        setPersistentAuthToken: (value: string) => setPersistentAuthToken(value),
        isAnimationsEnabled: isAnimationsEnabled,
        setAnimationsEnabled: (value: boolean) => setAnimationsEnabled(value)
    };

    return <AppContext.Provider value={appContext}>{children}</AppContext.Provider>;
};

export default AppContext;
