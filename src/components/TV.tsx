import React, { useContext, useEffect, useRef, useState } from 'react';
import ChannelInfo from './ChannelInfo';
import TVGuide, { GuideFocus } from './TVGuide';
import TVGuideMagazine from './TVGuideMagazine';
import ChannelHeader from './ChannelHeader';
import ChannelList from './ChannelList';
import ChannelSettings from './ChannelSettings';
import EPGUtils from '../utils/EPGUtils';
import AppContext, { AppVisibilityState } from '../AppContext';
import '../styles/app.css';
import StorageHelper, { EPGLayout } from '../utils/StorageHelper';
import EPGEvent from '../models/EPGEvent';
import Spinner from '@enact/moonstone/Spinner';
import { Panel } from '@enact/moonstone/Panels';
import { AppViewState } from '../App';
import Config from '../config/Config';
import TimeshiftSession, { TimeshiftEnd } from '../services/TimeshiftSession';

// By default the webOS player buffers ~3s of a live stream before playing, so the
// first frame stays frozen. These undocumented media pipeline options (seconds) let
// it start right away; the browser forces userBufferCtrl to false, but passes these.
const LIVE_MEDIA_OPTION = {
    option: {
        bufferControl: {
            bufferingMinTime: 0,
            bufferingMaxTime: 2
        }
    }
};

export enum State {
    TV = 'tv',
    EPG = 'epg',
    CHANNEL_LIST = 'channleList',
    CHANNEL_INFO = 'channelInfo',
    CHANNEL_SETTINGS = 'channelSettings'
}

const TV = () => {
    const {
        menuState,
        appViewState,
        appVisibilityState,
        tvhDataService,
        epgData,
        currentChannelPosition,
        setCurrentChannelPosition,
        persistentAuthToken
    } = useContext(AppContext);

    const tvWrapper = useRef<HTMLDivElement>(null);
    const video = useRef<HTMLVideoElement>(null);
    const timeoutChangeChannel = useRef<NodeJS.Timeout | null>(null);
    const isTimeshiftPlaying = useRef(false);
    const handleTimeshiftEnd = useRef<(reason: TimeshiftEnd) => void>(() => undefined);
    const audioTracksRef = useRef<AudioTrackList>();
    const textTracksRef = useRef<TextTrackList>();

    const timeshift = useRef<TimeshiftSession | null>(null);

    const [isPaused, setIsPaused] = useState(false);
    const [isVideoPlaying, setIsVideoPlaying] = useState(false);
    const [state, setState] = useState<State>(State.CHANNEL_INFO);
    const [channelNumberText, setChannelNumberText] = useState('');
    const [epgLayout, setEpgLayout] = useState(StorageHelper.getEpgLayout());
    const [epgFocus, setEpgFocus] = useState<GuideFocus>();

    const focus = () => tvWrapper.current?.focus();

    const handleKeyPress = (event: React.KeyboardEvent<HTMLDivElement>) => {
        // in case we are in menu state we don't handle any keypress
        if (menuState) {
            return;
        }
        const keyCode = event.keyCode;

        switch (keyCode) {
            case 48: // 0
            case 49: // 1
            case 50: // 2
            case 51: // 3
            case 52: // 4
            case 53: // 5
            case 54: // 6
            case 55: // 7
            case 56: // 8
            case 57: // 9
                event.stopPropagation();
                enterChannelNumberPart(keyCode - 48);
                break;
            case 34: // programm down
                event.stopPropagation();
                // channel down
                if (currentChannelPosition === 0) {
                    return;
                }
                changeChannelPosition(currentChannelPosition - 1);
                break;
            case 40: // arrow down
                event.stopPropagation();
                setState(State.CHANNEL_LIST);
                break;
            case 33: // programm up
                event.stopPropagation();
                // channel up
                if (currentChannelPosition === epgData.getChannelCount() - 1) {
                    return;
                }
                changeChannelPosition(currentChannelPosition + 1);
                break;
            case 67: // 'c'
            case 38: // arrow up
                event.stopPropagation();
                setState(State.CHANNEL_LIST);
                break;
            case 406: // blue button show epg
            case 66: // keyboard 'b'
                event.stopPropagation();
                setEpgFocus(undefined);
                setState(State.EPG);
                break;
            case 13: {
                // ok button ->show/disable channel info
                event.stopPropagation();
                handleChannelInfoSwitch();
                break;
            }
            case 405: // yellow button
            case 89: //'y'
                event.stopPropagation();
                handleChannelSettingsSwitch();
                break;
            case 403: {
                // red button to trigger or cancel recording
                event.stopPropagation();
                const channel = getCurrentChannel();
                const epgEvent = channel?.getEvents().find((event) => event.isCurrent());
                epgEvent && toggleRecording(epgEvent);
                break;
            }
            case 19: // pause
                event.stopPropagation();
                isPaused ? resumeFromPause() : pauseLiveTv();
                break;
            case 415: // play
                event.stopPropagation();
                isPaused && resumeFromPause();
                break;
            case 413: // stop
                event.stopPropagation();
                timeshift.current && returnToLive();
                break;
            case 461: // backbutton
                event.stopPropagation();
                setState(State.TV);
                break;
            default:
                console.log('TV-keyPressed:', keyCode);
        }

        // pass unhandled events to parent
        if (!event.isPropagationStopped()) return event;
    };

    const handleChannelInfoSwitch = () => {
        state !== State.CHANNEL_INFO ? setState(State.CHANNEL_INFO) : setState(State.TV);
    };

    const handleChannelSettingsSwitch = () => {
        // if we don't have any audio tracks or text tracks we don't get into channel settings state
        if (!audioTracksRef.current && !textTracksRef.current) {
            return;
        }

        state !== State.CHANNEL_SETTINGS ? setState(State.CHANNEL_SETTINGS) : setState(State.TV);
    };

    const handleScrollWheel = () => {
        setState(State.CHANNEL_LIST);
    };

    const handleClick = () => {
        handleChannelInfoSwitch();
    };

    const getMediaElement = () => video.current;

    const switchEpgLayout = (focus: GuideFocus) => {
        const layout = epgLayout === EPGLayout.GRID ? EPGLayout.MAGAZINE : EPGLayout.GRID;
        StorageHelper.setEpgLayout(layout);
        setEpgFocus(focus);
        setEpgLayout(layout);
    };

    const toggleRecording = (epgEvent: EPGEvent, callback?: () => unknown) => {
        // add current viewing channel to records
        // get current event

        if (!epgEvent) return;
        if (epgEvent.isPastDated(EPGUtils.getNow())) {
            // past dated do nothing
            return;
        }

        if (tvhDataService) {
            // check if event is already marked for recording
            const recEvent = epgData.getRecording(epgEvent);
            if (recEvent) {
                // cancel recording
                tvhDataService.cancelRec(recEvent, (recordings) => {
                    epgData.updateRecordings(
                        recordings.filter((rec) => rec.getKind() === 'REC_UPCOMING').map((rec) => rec.getEvents()[0])
                    );
                    callback && callback();
                });
            } else {
                // creat new recording from event
                tvhDataService.createRec(epgEvent, (recordings) => {
                    epgData.updateRecordings(recordings);
                    callback && callback();
                });
            }
        }
    };

    /**
     * Enters a digit that is used as part of the new channel number
     */
    const enterChannelNumberPart = (digit: number) => {
        if (channelNumberText.length < 3) {
            const newChannelNumberText = channelNumberText + digit;
            setChannelNumberText(newChannelNumberText);

            // automatically switch to new channel after 3 seconds
            timeoutChangeChannel.current && clearTimeout(timeoutChangeChannel.current);
            timeoutChangeChannel.current = setTimeout(() => {
                const channelNumber = parseInt(newChannelNumberText);

                epgData.getChannels().forEach((channel, channelPosition) => {
                    if (channel.getChannelID() === channelNumber) {
                        changeChannelPosition(channelPosition);
                    }
                });
            }, 3000);
        } else {
            setChannelNumberText('');
        }
    };

    const changeChannelPosition = (newChannelPosition: number) => {
        if (newChannelPosition === currentChannelPosition) {
            // choosing the current channel again leaves paused tv
            timeshift.current && returnToLive();
            return;
        }
        setCurrentChannelPosition(newChannelPosition);
    };

    const handleLoadedMetaData = () => {
        const videoElement = getMediaElement();
        if (!videoElement) return;

        // restore selected audio channel from storage
        const audioTracks = videoElement.audioTracks;
        const textTracks = videoElement.textTracks;
        const currentChannel = getCurrentChannel();
        if (!currentChannel) return;
        const index = StorageHelper.getLastAudioTrackIndex(currentChannel.getName());
        if (index && index < audioTracks.length) {
            console.log('restore index %d for channel %s', index, currentChannel.getName());
            for (let i = 0; i < audioTracks.length; i++) {
                // stored track index is already enabled
                audioTracks[i].enabled = i === index;
            }
        }

        setAudioTracks(audioTracks);
        setTextTracks(textTracks);
    };

    const setAudioTracks = (audioTracks: AudioTrackList | undefined) => {
        audioTracksRef.current = audioTracks;
    };

    const setTextTracks = (textTracks: TextTrackList | undefined) => {
        textTracksRef.current = textTracks;
    };

    const resetPlayer = (videoElement: HTMLVideoElement) => {
        setAudioTracks(undefined);
        setTextTracks(undefined);

        // Remove all source elements
        while (videoElement.firstChild) {
            videoElement.removeChild(videoElement.firstChild);
        }

        // Reset video
        videoElement.load();
    };

    /** freeze the picture and record the channel in the meantime */
    const pauseLiveTv = () => {
        const videoElement = getMediaElement();
        const channel = getCurrentChannel();
        if (!videoElement || !channel || !tvhDataService || !isVideoPlaying) return;

        videoElement.pause();
        setIsPaused(true);

        if (timeshift.current) {
            // already behind live, the recording is still going on
            timeshift.current.pause();
            return;
        }
        timeshift.current = new TimeshiftSession(
            tvhDataService,
            Config.timeshiftRelayAdapter,
            channel.getUUID(),
            StorageHelper.getPauseLimit(),
            (reason) => handleTimeshiftEnd.current(reason),
            persistentAuthToken
        );
    };

    const resumeFromPause = () => {
        const session = timeshift.current;
        const videoElement = getMediaElement();
        if (!session || !videoElement) return;

        session.resume();
        setIsPaused(false);

        if (isTimeshiftPlaying.current) {
            videoElement.play();
            return;
        }
        // the live stream is gone, go on with the recording
        setIsVideoPlaying(false);
        session.getSource().then(
            (source) => {
                // the channel could have been changed or paused again while waiting
                if (timeshift.current !== session || isTimeshiftPlaying.current) return;
                isTimeshiftPlaying.current = true;
                changeSource(new URL(source.url), source.isMpegTs);
            },
            () => undefined // handled by the end callback of the session
        );
    };

    /** stop and delete the recording of a paused channel, does not touch the player */
    const endTimeshift = () => {
        timeshift.current?.end();
        timeshift.current = null;
        isTimeshiftPlaying.current = false;
        setIsPaused(false);
    };

    const returnToLive = () => {
        const channel = getCurrentChannel();
        channel && updateStreamSource(channel.getStreamUrl());
    };

    /** the recording is played to its end or broken */
    const handleVideoEnd = () => {
        isTimeshiftPlaying.current && returnToLive();
    };

    // called from timers, needs the state of the latest render
    handleTimeshiftEnd.current = (reason: TimeshiftEnd) => {
        tvhDataService?.showMessage(
            reason === 'limit' ? 'Paused for too long, back to live TV' : 'Pause is not possible, back to live TV'
        );
        returnToLive();
    };

    const changeSource = (dataUrl: URL, isMpegTs = true) => {
        const videoElement = getMediaElement();
        if (!videoElement) return;

        resetPlayer(videoElement);
        setIsVideoPlaying(false);

        // see LIVE_MEDIA_OPTION
        const mediaOption = encodeURI(JSON.stringify(LIVE_MEDIA_OPTION));

        // Add new source element
        const source = document.createElement('source');

        // Add attributes to the created source element for media content.
        source.setAttribute('src', dataUrl.toString());
        isMpegTs && source.setAttribute('type', 'video/mp2t;mediaOption=' + mediaOption);
        source.addEventListener('error', handleVideoEnd);
        //source.setAttribute('src', 'https://www.w3schools.com/html/mov_bbb.mp4');
        //source.setAttribute('type', 'video/mp4');
        videoElement.appendChild(source);

        // Auto-play video with some (unused) error handling
        const playPromise = videoElement.play();
        // workarund for promise not beeing returned in webos 3.x
        if (playPromise !== undefined) {
            playPromise
                .then(() => setIsVideoPlaying(true))
                .catch((error) => console.log('channel switched before it could be played', error));
        } else {
            setIsVideoPlaying(true);
        }
    };

    const getWidth = () => window.innerWidth;
    const getHeight = () => window.innerHeight;
    const getCurrentChannel = () => epgData.getChannel(currentChannelPosition);

    const showCurrentChannelNumber = () => {
        const channel = epgData.getChannel(currentChannelPosition);
        setChannelNumberText(channel?.getChannelID().toString() || '');
    };

    const updateStreamSource = (streamUrl: URL) => {
        endTimeshift();

        // show the channel info, if the channel was changed
        setState(State.CHANNEL_INFO);

        changeSource(streamUrl);

        // also show the current channel number
        showCurrentChannelNumber();
    };

    useEffect(() => {
        focus();

        return () => {
            timeshift.current?.end();
            timeshift.current = null;
            const videoElement = getMediaElement();
            if (!videoElement) return;
            resetPlayer(videoElement);
        };
    }, []);

    useEffect(() => {
        // change channel in case we have channels retrieved and channel position changed
        if (epgData.getChannelCount() > 0) {
            const currentChannel = getCurrentChannel();
            if (currentChannel && currentChannel.getChannelID() !== currentChannelPosition) {
                updateStreamSource(currentChannel.getStreamUrl());
                // store last used channel
                StorageHelper.setLastChannelIndex(currentChannelPosition);
            }
        }
    }, [currentChannelPosition]);

    useEffect(() => {
        // if the channel info is shown, also show the current channel number
        if (state === State.CHANNEL_INFO) {
            showCurrentChannelNumber();
        }

        // request focus if none of the other components are active
        if (state === State.TV || state === State.CHANNEL_INFO) {
            focus();
        }
    }, [state]);

    useEffect(() => {
        // if the channel info is shown, also show the current channel number
        if (appViewState === AppViewState.TV) {
            focus();
        }
    }, [appViewState, menuState]);
    /**
     * handle app state changes
     */
    useEffect(() => {
        // state changed to focus -> refocus
        if (appVisibilityState === AppVisibilityState.FOCUSED) {
            console.log('TV: changed to focused');
            setState(State.CHANNEL_INFO);
            showCurrentChannelNumber();
            focus();
        }

        // state changed to background -> stop playback
        if (appVisibilityState === AppVisibilityState.BACKGROUND) {
            console.log('TV: changed to background');
            endTimeshift();
            const videoElement = getMediaElement();
            if (!videoElement) return;
            resetPlayer(videoElement);
        }

        // state changed to foreground -> start playback
        if (appVisibilityState === AppVisibilityState.FOREGROUND) {
            console.log('TV: changed to foreground');
            // the tv can cut the app off before a recording was deleted
            tvhDataService && !timeshift.current && TimeshiftSession.cleanUp(tvhDataService);
            const currentChannel = getCurrentChannel();
            // manually call update because we want to start the channel as we
            // have in the context -> no context change -> no effect
            // also we only do it if video has no source attached because on
            // first mount the source gets attached by currentChannelPosition effect
            currentChannel && !video.current?.firstChild && updateStreamSource(currentChannel.getStreamUrl());
            focus();
        }
    }, [appVisibilityState]);

    return (
        <div
            id="tv-wrapper"
            ref={tvWrapper}
            tabIndex={-1}
            onKeyDown={handleKeyPress}
            onWheel={handleScrollWheel}
            onClick={handleClick}
            className={isVideoPlaying ? 'tv playing' : 'tv loading'}
        >
            {channelNumberText !== '' && (
                <ChannelHeader channelNumberText={channelNumberText} unmount={() => setChannelNumberText('')} />
            )}

            {isPaused && (
                <div className="pausedHint">
                    <span className="playerControls-button pause" />
                    Paused
                </div>
            )}

            {!isVideoPlaying && <Spinner centered component={Panel}></Spinner>}

            {state === State.CHANNEL_SETTINGS && (
                <ChannelSettings
                    channelName={getCurrentChannel()?.getName() || ''}
                    audioTracks={audioTracksRef.current}
                    textTracks={textTracksRef.current}
                    unmount={() => setState(State.TV)}
                />
            )}

            {state === State.CHANNEL_INFO && (
                <ChannelInfo
                    unmount={() => {
                        setState(State.TV);
                        setChannelNumberText('');
                    }}
                />
            )}

            {state === State.CHANNEL_LIST && (
                <ChannelList
                    toggleRecording={(event: EPGEvent, callback: () => unknown) => toggleRecording(event, callback)}
                    unmount={() => setState(State.CHANNEL_INFO)}
                />
            )}

            {state === State.EPG && epgLayout === EPGLayout.GRID && (
                <TVGuide
                    initialFocus={epgFocus}
                    toggleRecording={(event: EPGEvent, callback: () => unknown) => toggleRecording(event, callback)}
                    switchLayout={switchEpgLayout}
                    unmount={() => setState(State.CHANNEL_INFO)}
                />
            )}

            {state === State.EPG && epgLayout === EPGLayout.MAGAZINE && (
                <TVGuideMagazine
                    initialFocus={epgFocus}
                    toggleRecording={(event: EPGEvent, callback: () => unknown) => toggleRecording(event, callback)}
                    switchLayout={switchEpgLayout}
                    unmount={() => setState(State.CHANNEL_INFO)}
                />
            )}

            <video
                id="myVideo"
                ref={video}
                width={getWidth()}
                height={getHeight()}
                preload="none"
                onLoadedMetadata={handleLoadedMetaData}
                onEnded={handleVideoEnd}
                onError={handleVideoEnd}
            ></video>
        </div>
    );
};

export default TV;
