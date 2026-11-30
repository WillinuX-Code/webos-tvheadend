import React, { useContext, useEffect, useRef } from 'react';

import Rect from '../models/Rect';
import EPGEvent from '../models/EPGEvent';
import EPGUtils from '../utils/EPGUtils';
import CanvasUtils from '../utils/CanvasUtils';
import EPGDetailsPane from '../utils/EPGDetailsPane';
import MagazineLayout from '../utils/MagazineLayout';
import AppContext from '../AppContext';
import { GuideFocus } from './TVGuide';
import '../styles/app.css';

const HOUR_MILLIS = 60 * 60 * 1000;
const PIXELS_PER_HOUR = 240; // the screen height decides how many hours are visible
const TIME_LABEL_SPACING_MILLIS = 30 * 60 * 1000; // 30 minutes

const VISIBLE_CHANNEL_COUNT = 5; // No of channel columns to show at a time

/**
 * Magazine style EPG: channels as columns, time running downwards
 */
const TVGuideMagazine = (props: {
    initialFocus?: GuideFocus;
    toggleRecording: (event: EPGEvent, callback: () => unknown) => void;
    switchLayout: (focus: GuideFocus) => void;
    unmount: () => void;
}) => {
    const { locale, currentChannelPosition, epgData, imageCache, setCurrentChannelPosition } = useContext(AppContext);

    const canvas = useRef<HTMLCanvasElement>(null);
    const epgWrapper = useRef<HTMLDivElement>(null);
    const focusedEventPosition = useRef(-1);
    const detailsVisible = useRef(false);
    const focusedChannelPosition = useRef(props.initialFocus?.channelPosition ?? currentChannelPosition);
    const timePosition = useRef(props.initialFocus?.time ?? EPGUtils.getNow());
    const firstVisibleChannelPosition = useRef(0);
    const viewStart = useRef(0);
    const hasPainted = useRef(false);

    const mDrawingRect = new Rect();

    const mEPGBackground = '#1e1e1e';
    const mChannelLayoutMargin = 3;
    const mChannelLayoutPadding = 10;
    const mChannelLayoutBackground = '#323232';
    const mChannelLayoutBackgroundFocus = 'rgb(50,85,110)';
    const mChannelHeaderHeight = 75;
    const mLegendHeight = 44;
    const mTimeColumnWidth = 120;

    const mEventLayoutBackgroundCurrent = 'rgb(50,85,110)';
    const mEventLayoutBackgroundFocus = 'rgb(29,170,226)';
    const mEventLayoutTextColor = '#cccccc';
    const mEventLayoutTitleTextSize = 26;
    const mEventLayoutSubTitleTextSize = 22;
    const mEventLayoutSubTitleTextColor = '#969696';
    const mEventLayoutTimeTextColor = 'rgb(29,170,226)';
    const mEventLayoutRecordingColor = '#ff0000';

    const mTimeBarTextSize = 28;
    const mTimeBarLineWidth = 3;
    const mTimeBarLineColor = '#c57120';

    const getWidth = () => window.innerWidth;

    const getHeight = () => window.innerHeight;

    const getBodyTop = () => mChannelHeaderHeight + mChannelLayoutMargin;

    const getBodyBottom = () => getHeight() - mLegendHeight;

    const getMillisPerPixel = () => HOUR_MILLIS / PIXELS_PER_HOUR;

    const getViewportMillis = () => (getBodyBottom() - getBodyTop()) * getMillisPerPixel();

    const getViewEnd = () => viewStart.current + getViewportMillis();

    const getYFrom = (time: number) => Math.floor(getBodyTop() + (time - viewStart.current) / getMillisPerPixel());

    const getVisibleColumnCount = () => Math.max(1, Math.min(VISIBLE_CHANNEL_COUNT, epgData.getChannelCount()));

    const getColumnWidth = () => (getWidth() - mTimeColumnWidth - mChannelLayoutMargin) / getVisibleColumnCount();

    const getColumnLeft = (channelPosition: number) =>
        Math.floor(
            mTimeColumnWidth +
                mChannelLayoutMargin +
                (channelPosition - firstVisibleChannelPosition.current) * getColumnWidth()
        );

    const getLastVisibleChannelPosition = () =>
        Math.min(epgData.getChannelCount(), firstVisibleChannelPosition.current + getVisibleColumnCount()) - 1;

    /**
     * draws everything or, with dirty rects, only what intersects them
     */
    const onDraw = (canvas: CanvasRenderingContext2D, dirty?: Rect[]) => {
        if (epgData?.hasData()) {
            const drawingRect = mDrawingRect;
            const isDirty = (rect: Rect) => !dirty || dirty.some((dirtyRect) => dirtyRect.intersects(rect));
            drawBackground(canvas, drawingRect);
            drawEvents(canvas, drawingRect, isDirty);
            drawTimeLine(canvas, drawingRect);
            isDirty(getTimeColumnRect(drawingRect)) && drawTimeColumn(canvas, drawingRect);
            drawChannelHeaders(canvas, drawingRect, isDirty);
            isDirty(getLegendRect(drawingRect)) && drawLegend(canvas, drawingRect);
            drawDetails(canvas);
        }
    };

    const getTimeColumnRect = (drawingRect: Rect) => {
        drawingRect.left = 0;
        drawingRect.top = 0;
        drawingRect.right = mTimeColumnWidth;
        drawingRect.bottom = getBodyBottom();
        return drawingRect;
    };

    const getHeaderRect = (drawingRect: Rect) => {
        drawingRect.left = mTimeColumnWidth;
        drawingRect.top = 0;
        drawingRect.right = getWidth();
        drawingRect.bottom = mChannelHeaderHeight;
        return drawingRect;
    };

    const getLegendRect = (drawingRect: Rect) => {
        drawingRect.left = 0;
        drawingRect.top = getBodyBottom();
        drawingRect.right = getWidth();
        drawingRect.bottom = getHeight();
        return drawingRect;
    };

    const getEventRect = (channelPosition: number, event: EPGEvent, drawingRect: Rect) => {
        drawingRect.left = getColumnLeft(channelPosition);
        drawingRect.top = getYFrom(event.getStart());
        drawingRect.right = getColumnLeft(channelPosition + 1) - mChannelLayoutMargin;
        drawingRect.bottom = getYFrom(event.getEnd());
        return drawingRect;
    };

    const getFocusedEventRect = () => {
        const focusedEvent = epgData.getEvent(focusedChannelPosition.current, focusedEventPosition.current);
        return focusedEvent && getEventRect(focusedChannelPosition.current, focusedEvent, new Rect());
    };

    const drawBackground = (canvas: CanvasRenderingContext2D, drawingRect: Rect) => {
        canvas.fillStyle = '#000000';
        canvas.fillRect(0, 0, getWidth(), getHeight());

        // channel header and time column background
        canvas.fillStyle = mChannelLayoutBackground;
        canvas.fillRect(0, 0, getWidth(), mChannelHeaderHeight);
        canvas.fillRect(0, 0, mTimeColumnWidth, getBodyBottom());

        // events background
        drawingRect.left = mTimeColumnWidth + mChannelLayoutMargin;
        drawingRect.top = getBodyTop();
        drawingRect.right = getWidth();
        drawingRect.bottom = getBodyBottom();

        const grd = canvas.createLinearGradient(0, drawingRect.top, 0, drawingRect.bottom);
        grd.addColorStop(0, 'rgba(35, 64, 84, 0.4)');
        grd.addColorStop(0.3, 'rgba(35, 64, 84, 0.9)');
        grd.addColorStop(0.7, 'rgba(35, 64, 84, 0.9)');
        grd.addColorStop(1, 'rgba(35, 64, 84, 0.4)');
        canvas.fillStyle = grd;
        canvas.fillRect(drawingRect.left, drawingRect.top, drawingRect.width, drawingRect.height);

        // stroke below the channel header
        canvas.fillStyle = mEPGBackground;
        canvas.fillRect(0, mChannelHeaderHeight, getWidth(), mChannelLayoutMargin);
    };

    const drawEvents = (canvas: CanvasRenderingContext2D, drawingRect: Rect, isDirty: (rect: Rect) => boolean) => {
        // long events start or end outside the view, so clip them to the events area
        canvas.save();
        canvas.beginPath();
        canvas.rect(mTimeColumnWidth, getBodyTop(), getWidth() - mTimeColumnWidth, getBodyBottom() - getBodyTop());
        canvas.clip();

        // separator lines on top of the events are collected while drawing the events and stroked at once
        const separators: Rect[] = [];
        const focusedEvent = epgData.getEvent(focusedChannelPosition.current, focusedEventPosition.current);
        for (let pos = firstVisibleChannelPosition.current; pos <= getLastVisibleChannelPosition(); pos++) {
            //  the list is ordered by time so only the events up to the end of the viewport are processed
            EPGUtils.getEventsInTimeRange(epgData.getEvents(pos), viewStart.current, getViewEnd()).forEach((event) => {
                // the separator line on top of an event also covers the last pixel row of the event above,
                // so an event is also redrawn when its top touches a dirty rect
                getEventRect(pos, event, drawingRect).top -= 1;
                const isEventDirty = isDirty(drawingRect);
                drawingRect.top += 1;
                if (isEventDirty) {
                    separators.push(drawingRect.clone());
                    drawEvent(canvas, event, event.getId() === focusedEvent?.getId(), drawingRect);
                }
            });
        }

        canvas.lineWidth = 0.5;
        canvas.strokeStyle = mEventLayoutTextColor;
        canvas.beginPath();
        separators.forEach((rect) => {
            canvas.moveTo(rect.left, rect.top);
            canvas.lineTo(rect.right, rect.top);
        });

        // vertical lines in the margin between the channel columns, so they stay untouched by dirty event rects
        for (let pos = firstVisibleChannelPosition.current; pos <= getLastVisibleChannelPosition(); pos++) {
            const x = getColumnLeft(pos) - mChannelLayoutMargin / 2;
            canvas.moveTo(x, getBodyTop());
            canvas.lineTo(x, getBodyBottom());
        }
        canvas.stroke();
        canvas.restore();
    };

    const drawEvent = (canvas: CanvasRenderingContext2D, event: EPGEvent, isFocused: boolean, drawingRect: Rect) => {
        // like the grid EPG, only the current and the focused event get a background
        if (isFocused || event.isCurrent()) {
            canvas.fillStyle = isFocused ? mEventLayoutBackgroundFocus : mEventLayoutBackgroundCurrent;
            canvas.fillRect(drawingRect.left, drawingRect.top + 1, drawingRect.width, drawingRect.height - 1);
        }

        if (epgData.isRecording(event)) {
            canvas.fillStyle = mEventLayoutRecordingColor;
            canvas.fillRect(drawingRect.left, drawingRect.top, 4, drawingRect.height);
        }

        // keep the text of events that started above the view visible
        const textTop = Math.max(drawingRect.top, getBodyTop());
        const textLeft = drawingRect.left + mChannelLayoutPadding;
        const textWidth = drawingRect.width - 2 * mChannelLayoutPadding;
        const lineHeight = mEventLayoutTitleTextSize + 6;
        let lineMiddle = textTop + mChannelLayoutMargin + lineHeight / 2;
        if (lineMiddle + mEventLayoutTitleTextSize / 2 > drawingRect.bottom) {
            return;
        }

        // start time and title
        const timeText = EPGUtils.toTimeString(event.getStart(), locale);
        canvas.font = 'bold ' + mEventLayoutTitleTextSize + 'px Moonstone';
        const timeWidth = canvas.measureText(timeText).width + mChannelLayoutPadding;
        CanvasUtils.writeText(canvas, timeText, textLeft, lineMiddle, {
            fontSize: mEventLayoutTitleTextSize,
            fillStyle: isFocused ? mEventLayoutTextColor : mEventLayoutTimeTextColor,
            isBold: true
        });
        CanvasUtils.writeText(canvas, event.getTitle(), textLeft + timeWidth, lineMiddle, {
            fontSize: mEventLayoutTitleTextSize,
            fillStyle: mEventLayoutTextColor,
            maxWidth: textWidth - timeWidth
        });

        // subtitle
        lineMiddle += lineHeight;
        if (!event.getSubTitle() || lineMiddle + mEventLayoutSubTitleTextSize / 2 > drawingRect.bottom) {
            return;
        }
        CanvasUtils.writeText(canvas, event.getSubTitle(), textLeft, lineMiddle, {
            fontSize: mEventLayoutSubTitleTextSize,
            fillStyle: isFocused ? mEventLayoutTextColor : mEventLayoutSubTitleTextColor,
            maxWidth: textWidth
        });
    };

    const drawTimeLine = (canvas: CanvasRenderingContext2D, drawingRect: Rect) => {
        const now = EPGUtils.getNow();
        if (now < viewStart.current) {
            return;
        }

        // draw opaque overlay over the past
        drawingRect.left = mTimeColumnWidth + mChannelLayoutMargin;
        drawingRect.top = getBodyTop();
        drawingRect.right = getWidth();
        drawingRect.bottom = Math.min(getYFrom(now), getBodyBottom());

        canvas.fillStyle = mTimeBarLineColor;
        const currentAlpha = canvas.globalAlpha;
        canvas.globalAlpha = 0.2;
        canvas.fillRect(drawingRect.left, drawingRect.top, drawingRect.width, drawingRect.height);
        canvas.globalAlpha = currentAlpha;

        if (now < getViewEnd()) {
            canvas.fillRect(mTimeColumnWidth, getYFrom(now), getWidth() - mTimeColumnWidth, mTimeBarLineWidth);
        }
    };

    const drawTimeColumn = (canvas: CanvasRenderingContext2D, drawingRect: Rect) => {
        // labels just below their half hour line
        MagazineLayout.getTimeLabels(viewStart.current, getViewEnd(), TIME_LABEL_SPACING_MILLIS).forEach((time) => {
            CanvasUtils.writeText(
                canvas,
                EPGUtils.toTimeString(time, locale),
                mTimeColumnWidth / 2,
                getYFrom(time) + mChannelLayoutPadding,
                {
                    fontSize: mTimeBarTextSize,
                    fillStyle: mEventLayoutTextColor,
                    textAlign: 'center',
                    textBaseline: 'top',
                    isBold: true
                }
            );
        });

        // weekday in the top left corner
        drawingRect.left = 0;
        drawingRect.top = 0;
        drawingRect.right = mTimeColumnWidth;
        drawingRect.bottom = mChannelHeaderHeight;
        CanvasUtils.writeText(
            canvas,
            EPGUtils.getWeekdayName(viewStart.current, locale),
            drawingRect.center,
            drawingRect.middle,
            {
                fontSize: mTimeBarTextSize + 4,
                fillStyle: mEventLayoutTextColor,
                textAlign: 'center',
                isBold: true
            }
        );
    };

    const drawChannelHeaders = (
        canvas: CanvasRenderingContext2D,
        drawingRect: Rect,
        isDirty: (rect: Rect) => boolean
    ) => {
        for (let pos = firstVisibleChannelPosition.current; pos <= getLastVisibleChannelPosition(); pos++) {
            drawingRect.left = getColumnLeft(pos);
            drawingRect.top = 0;
            drawingRect.right = getColumnLeft(pos + 1) - mChannelLayoutMargin;
            drawingRect.bottom = mChannelHeaderHeight;
            if (!isDirty(drawingRect)) continue;

            // Set background of focused channel
            if (focusedChannelPosition.current === pos) {
                canvas.fillStyle = mChannelLayoutBackgroundFocus;
                canvas.fillRect(drawingRect.left, drawingRect.top, drawingRect.width, drawingRect.height);
            }

            const channel = epgData.getChannel(pos);
            const imageURL = channel?.getImageURL();
            const image = imageURL && imageCache.get(imageURL.toString());
            if (image) {
                // keep the logo small, the channel number and name go next to it
                const logoRect = drawingRect.clone();
                logoRect.right = logoRect.left + mChannelHeaderHeight * 1.6;
                EPGDetailsPane.fitImageRect(logoRect, image, mChannelLayoutPadding);
                canvas.drawImage(image, logoRect.left, logoRect.top, logoRect.width, logoRect.height);
                drawingRect.left += mChannelHeaderHeight * 1.6;
            }
            drawingRect.left += mChannelLayoutPadding;
            CanvasUtils.writeText(
                canvas,
                (channel?.getChannelID() ?? '') + ' ' + (channel?.getName() ?? ''),
                drawingRect.left,
                drawingRect.middle,
                {
                    fontSize: mEventLayoutSubTitleTextSize,
                    fillStyle: mEventLayoutTextColor,
                    isBold: true,
                    maxWidth: drawingRect.width - mChannelLayoutPadding
                }
            );
        }
    };

    const drawLegend = (canvas: CanvasRenderingContext2D, drawingRect: Rect) => {
        getLegendRect(drawingRect);
        const focusedEvent = epgData.getEvent(focusedChannelPosition.current, focusedEventPosition.current);
        EPGDetailsPane.drawGuideLegend(
            canvas,
            drawingRect,
            focusedEvent,
            !!focusedEvent && epgData.isRecording(focusedEvent),
            'Grid'
        );
    };

    const drawDetails = (canvas: CanvasRenderingContext2D) => {
        const focusedEvent = epgData.getEvent(focusedChannelPosition.current, focusedEventPosition.current);
        if (!detailsVisible.current || !focusedEvent) return;

        EPGDetailsPane.drawOverlay(
            canvas,
            getWidth(),
            getHeight(),
            epgData.getChannel(focusedChannelPosition.current),
            focusedEvent,
            epgData.isRecording(focusedEvent),
            imageCache,
            locale
        );
    };

    const handleKeyPress = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const keyCode = event.keyCode;
        const channelPosition = focusedChannelPosition.current;

        if (detailsVisible.current) {
            handleDetailsKeyPress(event);
            return;
        }

        // do not pass this event to parents
        switch (keyCode) {
            case 39: // right arrow
                event.stopPropagation();
                focusChannel(channelPosition + 1 < epgData.getChannelCount() ? channelPosition + 1 : 0);
                break;
            case 37: // left arrow
                event.stopPropagation();
                focusChannel(channelPosition > 0 ? channelPosition - 1 : epgData.getChannelCount() - 1);
                break;
            case 33: // programm up -> next page of channels
                event.stopPropagation();
                focusChannel(Math.min(channelPosition + VISIBLE_CHANNEL_COUNT, epgData.getChannelCount() - 1));
                break;
            case 34: // programm down -> previous page of channels
                event.stopPropagation();
                focusChannel(Math.max(channelPosition - VISIBLE_CHANNEL_COUNT, 0));
                break;
            case 40: // arrow down
                event.stopPropagation();
                scrollDown();
                break;
            case 38: // arrow up
                event.stopPropagation();
                scrollUp();
                break;
            case 403:
                event.stopPropagation();
                toggleRecording();
                break;
            case 405: // yellow button
            case 89: // keyboard 'y'
                event.stopPropagation();
                props.switchLayout({ channelPosition, time: timePosition.current });
                break;
            case 461:
            case 406: // blue or back button hide epg/show tv
            case 66: // keyboard 'b'
                event.stopPropagation();
                props.unmount();
                break;
            case 13: // ok button -> show details of the focused event or switch to the focused channel
                event.stopPropagation();
                if (focusedEventPosition.current < 0) {
                    props.unmount();
                    setCurrentChannelPosition(channelPosition);
                    break;
                }
                setDetailsVisible(true);
                break;
            default:
                console.log('EPG-keyPressed:', keyCode);
        }
    };

    const handleDetailsKeyPress = (event: React.KeyboardEvent<HTMLDivElement>) => {
        // the details are on top, so no key goes to the EPG or its parents
        event.stopPropagation();
        switch (event.keyCode) {
            case 13: // ok button -> switch to focused channel
                props.unmount();
                setCurrentChannelPosition(focusedChannelPosition.current);
                break;
            case 403: // red button
                toggleRecording();
                break;
            case 461: // back button
            case 66: // keyboard 'b'
                setDetailsVisible(false);
                break;
            case 406: // blue button
                props.unmount();
                break;
        }
    };

    const setDetailsVisible = (visible: boolean) => {
        detailsVisible.current = visible;
        updateCanvas();
    };

    const scrollDown = () => {
        const channelPosition = focusedChannelPosition.current;
        if (focusedEventPosition.current < 0) {
            const nextEvent = epgData.getEventAfterTimestamp(channelPosition, timePosition.current);
            nextEvent && focusEvent(epgData.getEventPosition(channelPosition, nextEvent));
            return;
        }
        focusEvent(Math.min(focusedEventPosition.current + 1, epgData.getEventCount(channelPosition) - 1));
    };

    const scrollUp = () => {
        const channelPosition = focusedChannelPosition.current;
        if (focusedEventPosition.current < 0) {
            const prevEvent = epgData.getEventBeforeTimestamp(channelPosition, timePosition.current);
            prevEvent && focusEvent(epgData.getEventPosition(channelPosition, prevEvent));
            return;
        }
        focusEvent(Math.max(focusedEventPosition.current - 1, 0));
    };

    const handleScrollWheel = (event: React.WheelEvent) => {
        event.stopPropagation();
        event.deltaY < 0 ? scrollUp() : scrollDown();
        focus();
    };

    const handleClick = (event: React.MouseEvent) => {
        event.stopPropagation();
        setCurrentChannelPosition(focusedChannelPosition.current);
        props.unmount();
    };

    const toggleRecording = () => {
        const focusedEvent = epgData.getEvent(focusedChannelPosition.current, focusedEventPosition.current);
        focusedEvent && props.toggleRecording(focusedEvent, () => updateCanvas());
    };

    /**
     * focus an event of the focused channel and scroll it into view
     */
    const focusEvent = (eventPosition: number) => {
        const targetEvent = epgData.getEvent(focusedChannelPosition.current, eventPosition);
        if (!targetEvent) return;

        const oldViewStart = viewStart.current;
        const oldFocusedEventRect = getFocusedEventRect();

        timePosition.current = targetEvent.getStart() + 1;
        viewStart.current = MagazineLayout.getViewStart(
            viewStart.current,
            targetEvent.getStart(),
            targetEvent.getEnd(),
            getViewportMillis()
        );
        focusedEventPosition.current = eventPosition;

        // only repaint the old and new focused event, if the view did not move
        updateCanvas(viewStart.current === oldViewStart ? getFocusChangeRects(oldFocusedEventRect) : undefined);
    };

    /**
     * focus a channel and its event at the current time position, keeping the visible time range
     */
    const focusChannel = (channelPosition: number) => {
        if (channelPosition < 0) return;

        const oldFirstVisibleChannelPosition = firstVisibleChannelPosition.current;
        const oldFocusedEventRect = getFocusedEventRect();

        focusedChannelPosition.current = channelPosition;
        firstVisibleChannelPosition.current = MagazineLayout.getFirstVisibleColumn(
            firstVisibleChannelPosition.current,
            channelPosition,
            getVisibleColumnCount(),
            epgData.getChannelCount()
        );
        const targetEvent = epgData.getEventAtTimestamp(channelPosition, timePosition.current);
        focusedEventPosition.current = targetEvent ? epgData.getEventPosition(channelPosition, targetEvent) : -1;

        // only repaint the old and new focused event and the channel headers, if the columns did not move
        updateCanvas(
            firstVisibleChannelPosition.current === oldFirstVisibleChannelPosition
                ? getFocusChangeRects(oldFocusedEventRect, getHeaderRect(new Rect()))
                : undefined
        );
    };

    useEffect(() => {
        focus();

        if (epgData.hasData()) {
            viewStart.current = MagazineLayout.getAlignedViewStart(timePosition.current);
            focusChannel(Math.min(focusedChannelPosition.current, epgData.getChannelCount() - 1));
        }
    }, []);

    /**
     * rects to repaint when the focus moved: the old and new focused event and the legend, which shows its keys
     */
    const getFocusChangeRects = (oldFocusedEventRect: Rect | undefined, ...rects: Rect[]) => {
        const newFocusedEventRect = getFocusedEventRect();
        oldFocusedEventRect && rects.push(oldFocusedEventRect);
        newFocusedEventRect && rects.push(newFocusedEventRect);
        rects.push(getLegendRect(new Rect()));
        return rects;
    };

    /**
     * redraws the whole canvas or only the dirty rects
     */
    const updateCanvas = (dirty?: Rect[]) => {
        const ctx = canvas.current?.getContext('2d');
        if (!ctx) return;

        if (!dirty || detailsVisible.current || !hasPainted.current) {
            ctx.clearRect(0, 0, getWidth(), getHeight());
            onDraw(ctx);
            hasPainted.current = epgData.hasData();
            return;
        }

        ctx.save();
        ctx.beginPath();
        dirty.forEach((rect) => ctx.rect(rect.left, rect.top, rect.width, rect.height));
        ctx.clip();
        onDraw(ctx, dirty);
        ctx.restore();
    };

    const focus = () => {
        epgWrapper.current?.focus();
    };

    return (
        <div
            id="epg-wrapper"
            ref={epgWrapper}
            tabIndex={-1}
            onKeyDown={handleKeyPress}
            onWheel={handleScrollWheel}
            onClick={handleClick}
            className="epg"
        >
            <div className="programguide-contents">
                <canvas ref={canvas} width={getWidth()} height={getHeight()} style={{ display: 'block' }} />
            </div>
        </div>
    );
};

export default TVGuideMagazine;
