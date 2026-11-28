import React, { useContext, useEffect, useState } from 'react';
import AppContext from '../AppContext';
import EPGChannelRecording from '../models/EPGChannelRecording';
import EPGUtils from '../utils/EPGUtils';
import PlaybackUtils from '../utils/PlaybackUtils';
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
    const { locale } = useContext(AppContext);
    const [currentTime, setCurrentTime] = useState(0);
    const [videoDuration, setVideoDuration] = useState(NaN);
    const [isPaused, setIsPaused] = useState(false);

    const event = props.recording?.getEvents()[0];
    const duration = PlaybackUtils.getDuration(videoDuration, event?.getStart() || 0, event?.getEnd() || 0);
    const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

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

    return (
        <div className="playerControls">
            <div className="playerControls-title">{event?.getTitle() || props.recording?.getName()}</div>
            <div className="playerControls-subtitle">
                {props.recording?.getName()}
                {event &&
                    ' · ' +
                        EPGUtils.getWeekdayName(event.getStart(), locale) +
                        ' ' +
                        EPGUtils.toDateString(event.getStart(), locale) +
                        ' ' +
                        EPGUtils.toTimeString(event.getStart(), locale)}
            </div>
            <div className="playerControls-row">
                <div className={'playerControls-button ' + (isPaused ? 'play' : 'pause')} onClick={handleTogglePlay} />
                <div className="playerControls-time">{PlaybackUtils.formatTime(currentTime)}</div>
                <div className="playerControls-progress" onClick={handleProgressClick}>
                    <div className="playerControls-progress-fill" style={{ width: progress + '%' }} />
                </div>
                <div className="playerControls-time">{PlaybackUtils.formatTime(duration)}</div>
            </div>
            <div className="playerControls-hints">
                <span className="key">◀</span> -10s
                <span className="key">OK</span> {isPaused ? 'Play' : 'Pause'}
                <span className="key">▶</span> +30s
                <span className="key">▲▼</span> Recordings
            </div>
        </div>
    );
};

export default PlayerControls;
