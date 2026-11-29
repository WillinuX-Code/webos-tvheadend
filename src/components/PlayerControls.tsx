import React, { useContext, useEffect, useState } from 'react';
import AppContext from '../AppContext';
import EPGChannelRecording from '../models/EPGChannelRecording';
import EPGUtils from '../utils/EPGUtils';
import PlaybackUtils from '../utils/PlaybackUtils';
// @ts-ignore CSS is loaded by the bundler; TypeScript has no declaration for it.
import '../styles/app.css';

/**
 * remote friendly playback controls for recordings
 */
const PlayerControls = (props: {
    video: HTMLVideoElement | null;
    recording?: EPGChannelRecording;
    togglePlay: () => void;
    seekTo: (seconds: number) => void;
}) => {
    const { locale, imageCache } = useContext(AppContext);
    const [currentTime, setCurrentTime] = useState(0);
    const [videoDuration, setVideoDuration] = useState(NaN);
    const [isPaused, setIsPaused] = useState(false);

    const event = props.recording?.getEvents()[0];
    const duration = PlaybackUtils.getDuration(videoDuration, event?.getStart() || 0, event?.getEnd() || 0);
    const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
    const imageURL = props.recording?.getImageURL();
    const image = imageURL && imageCache.get(imageURL.toString());

    // poll the video element while the controls are shown, cheaper than re-rendering on every timeupdate
    useEffect(() => {
        const update = () => {
            if (!props.video) return;
            setCurrentTime(props.video.currentTime);
            setVideoDuration(props.video.duration);
            setIsPaused(props.video.paused);
        };
        update();
        const interval = setInterval(update, 500);
        return () => clearInterval(interval);
    }, [props.video]);

    const handleTogglePlay = (e: React.MouseEvent) => {
        e.stopPropagation();
        props.togglePlay();
    };

    // magic remote: click on the progress bar jumps to that position
    const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
        e.stopPropagation();
        const rect = e.currentTarget.getBoundingClientRect();
        if (duration > 0 && rect.width > 0) {
            props.seekTo(((e.clientX - rect.left) / rect.width) * duration);
        }
    };

    // same layout as the live tv info bar (ChannelInfo): logo | title, subtitle, keys | times
    return (
        <div className="playerControls">
            <div className="playerControls-progress" onClick={handleProgressClick}>
                <div className="playerControls-progress-bar">
                    <div className="playerControls-progress-fill" style={{ width: progress + '%' }} />
                </div>
            </div>
            <div className="playerControls-logo">{image && <img src={image.src} alt="" />}</div>
            <div className="playerControls-info">
                <div className="playerControls-title">{event?.getTitle() || props.recording?.getName()}</div>
                <div className="playerControls-subtitle">{event?.getSubTitle() || props.recording?.getName()}</div>
                <div className="playerControls-keys">
                    <span className="color green" />
                    Menu
                    <span className="color yellow" />
                    Audio
                    <span className="key">◀</span>
                    -10s
                    <span className="key">▶</span>
                    +30s
                    <span className="key">OK</span>
                    {isPaused ? 'Play' : 'Pause'}
                    <span className="key">▲▼</span>
                    Recordings
                </div>
            </div>
            <div className="playerControls-times">
                <div className="playerControls-time">
                    <div
                        className={'playerControls-button ' + (isPaused ? 'play' : 'pause')}
                        onClick={handleTogglePlay}
                    />
                    {PlaybackUtils.formatTime(currentTime) + ' / ' + PlaybackUtils.formatTime(duration)}
                </div>
                <div className="playerControls-remaining">-{PlaybackUtils.formatTime(duration - currentTime)}</div>
                {event && (
                    <div className="playerControls-date">
                        {EPGUtils.getWeekdayName(event.getStart(), locale) +
                            ' ' +
                            EPGUtils.toDateString(event.getStart(), locale) +
                            ' ' +
                            EPGUtils.toTimeFrameString(event.getStart(), event.getEnd(), locale)}
                    </div>
                )}
            </div>
        </div>
    );
};

export default PlayerControls;
