import Rect from '../models/Rect';
import EPGChannel from '../models/EPGChannel';
import EPGEvent from '../models/EPGEvent';
import CanvasUtils, { KeyLegendEntry } from './CanvasUtils';
import EPGUtils from './EPGUtils';

const LOGO_WIDTH = 450;
const PADDING = 10;
const MARGIN = 5;
const LINE_PADDING = 8;
const TEXT_COLOR = '#cccccc';
const TITLE_TEXT_SIZE = 30;
const SUBTITLE_TEXT_SIZE = 26;
const SUBTITLE_TEXT_COLOR = '#969696';
const DESCRIPTION_TEXT_SIZE = 28;
const RECORDING_COLOR = '#ff0000';
const ACCENT_COLOR = 'rgb(29,170,226)';
const LEGEND_HEIGHT = 50;
const OVERLAY_MARGIN = 60;
const OVERLAY_MAX_WIDTH = 1600;
const OVERLAY_MAX_HEIGHT = 520;

/**
 * Details of an EPG event with the channel logo
 */
export default class EPGDetailsPane {
    /**
     * shrinks the rect by the padding and fits the image into it, keeping its aspect ratio
     */
    static fitImageRect(drawingRect: Rect, image: HTMLImageElement, padding = PADDING) {
        drawingRect.left += padding;
        drawingRect.top += padding;
        drawingRect.right -= padding;
        drawingRect.bottom -= padding;

        const imageWidth = image.width;
        const imageHeight = image.height;
        const imageRatio = imageHeight / imageWidth;

        const rectWidth = drawingRect.right - drawingRect.left;
        const rectHeight = drawingRect.bottom - drawingRect.top;

        // Keep aspect ratio.
        if (imageWidth > imageHeight) {
            const padding = Math.floor((rectHeight - rectWidth * imageRatio) / 2);
            drawingRect.top += padding;
            drawingRect.bottom -= padding;
        } else if (imageWidth <= imageHeight) {
            const padding = Math.floor((rectWidth - rectHeight / imageRatio) / 2);
            drawingRect.left += padding;
            drawingRect.right -= padding;
        }

        return drawingRect;
    }

    static draw(
        canvas: CanvasRenderingContext2D,
        area: Rect,
        channel: EPGChannel | null,
        event: EPGEvent | undefined,
        isRecording: boolean,
        imageCache: Map<string, HTMLImageElement>,
        locale: string
    ) {
        const drawingRect = area.clone();
        canvas.fillStyle = '#000000';
        canvas.fillRect(drawingRect.left, drawingRect.top, drawingRect.width, drawingRect.height);

        // rect for logo, keeping the space for the key legend below it
        drawingRect.right = drawingRect.left + LOGO_WIDTH;
        drawingRect.bottom -= LEGEND_HEIGHT;

        const imageURL = channel?.getImageURL();
        const image = imageURL && imageCache.get(imageURL.toString());
        if (image) {
            const imageDrawingRect = EPGDetailsPane.fitImageRect(drawingRect, image);
            canvas.drawImage(
                image,
                imageDrawingRect.left,
                imageDrawingRect.top,
                imageDrawingRect.width,
                drawingRect.height
            );
        } else if (channel) {
            CanvasUtils.writeText(canvas, channel.getName(), drawingRect.center, drawingRect.middle, {
                fontSize: TITLE_TEXT_SIZE,
                fillStyle: TEXT_COLOR,
                textAlign: 'center',
                isBold: true,
                maxWidth: drawingRect.width - 2 * PADDING
            });
        }

        if (!event) return;

        // rect event details
        drawingRect.left = drawingRect.right + MARGIN;
        drawingRect.top = area.top + TITLE_TEXT_SIZE + MARGIN;
        drawingRect.right = area.right - MARGIN;
        drawingRect.bottom = area.bottom - MARGIN;

        const leftBeforeRecMark = drawingRect.left;
        // draw recording mark
        if (isRecording) {
            const radius = 10;
            canvas.fillStyle = RECORDING_COLOR;
            canvas.beginPath();
            canvas.arc(drawingRect.left + radius, drawingRect.top, radius, 0, 2 * Math.PI);
            canvas.fill();
            drawingRect.left += 2 * radius + PADDING;
        }
        // draw title, description etc
        CanvasUtils.writeText(canvas, event.getTitle(), drawingRect.left, drawingRect.top, {
            fontSize: TITLE_TEXT_SIZE,
            isBold: true,
            fillStyle: TEXT_COLOR
        });
        drawingRect.left = leftBeforeRecMark;

        if (event.getSubTitle() !== undefined) {
            CanvasUtils.writeText(
                canvas,
                event.getSubTitle(),
                drawingRect.left,
                drawingRect.top + TITLE_TEXT_SIZE + LINE_PADDING,
                {
                    fontSize: SUBTITLE_TEXT_SIZE,
                    fillStyle: SUBTITLE_TEXT_COLOR,
                    isBold: true,
                    maxWidth: drawingRect.width
                }
            );
        }

        const timeFrameText = EPGUtils.toTimeFrameString(event.getStart(), event.getEnd(), locale);
        CanvasUtils.writeText(canvas, timeFrameText, area.right - PADDING, drawingRect.top, {
            fontSize: TITLE_TEXT_SIZE,
            textAlign: 'right',
            isBold: true
        });

        if (event.getDescription() !== undefined) {
            canvas.font = DESCRIPTION_TEXT_SIZE + 'px Moonstone';
            canvas.fillStyle = TEXT_COLOR;
            CanvasUtils.wrapText(
                canvas,
                event.getDescription(),
                drawingRect.left,
                drawingRect.top + (TITLE_TEXT_SIZE + LINE_PADDING) * 2 + 3,
                area.right - PADDING - drawingRect.left,
                TITLE_TEXT_SIZE + 5
            );
        }
    }

    /**
     * details of the focused event in a panel over the dimmed EPG, with a legend of the keys
     */
    static drawOverlay(
        canvas: CanvasRenderingContext2D,
        width: number,
        height: number,
        channel: EPGChannel | null,
        event: EPGEvent,
        isRecording: boolean,
        imageCache: Map<string, HTMLImageElement>,
        locale: string
    ) {
        const currentAlpha = canvas.globalAlpha;
        canvas.globalAlpha = 0.7;
        canvas.fillStyle = '#000000';
        canvas.fillRect(0, 0, width, height);
        canvas.globalAlpha = currentAlpha;

        const panelWidth = Math.min(width - 2 * OVERLAY_MARGIN, OVERLAY_MAX_WIDTH);
        const panelHeight = Math.min(height - 2 * OVERLAY_MARGIN, OVERLAY_MAX_HEIGHT);
        const area = new Rect();
        area.left = Math.floor((width - panelWidth) / 2);
        area.top = Math.floor((height - panelHeight) / 2);
        area.right = area.left + panelWidth;
        area.bottom = area.top + panelHeight;

        EPGDetailsPane.draw(canvas, area, channel, event, isRecording, imageCache, locale);

        // accent line on top of the panel
        canvas.fillStyle = ACCENT_COLOR;
        canvas.fillRect(area.left, area.top, area.width, 4);

        const legend: KeyLegendEntry[] = [{ key: 'OK', label: 'Watch' }];
        if (!event.isPastDated(EPGUtils.getNow())) {
            legend.push({ color: CanvasUtils.KEY_COLOR_RED, label: isRecording ? 'Cancel recording' : 'Record' });
        }
        legend.push({ key: 'Back', label: 'Close' });
        CanvasUtils.drawKeyLegend(canvas, legend, area.left + 2 * PADDING, area.bottom - LEGEND_HEIGHT / 2);
    }

    /**
     * legend of the remote keys at the bottom of the EPG
     */
    static drawGuideLegend(
        canvas: CanvasRenderingContext2D,
        area: Rect,
        focusedEvent: EPGEvent | undefined,
        isRecording: boolean,
        otherLayoutName: string
    ) {
        canvas.fillStyle = '#000000';
        canvas.fillRect(area.left, area.top, area.width, area.height);

        const legend: KeyLegendEntry[] = [];
        if (focusedEvent) {
            legend.push({ key: 'OK', label: 'Details' });
            if (!focusedEvent.isPastDated(EPGUtils.getNow())) {
                legend.push({ color: CanvasUtils.KEY_COLOR_RED, label: isRecording ? 'Cancel recording' : 'Record' });
            }
        } else {
            legend.push({ key: 'OK', label: 'Watch' });
        }
        legend.push({ color: CanvasUtils.KEY_COLOR_YELLOW, label: otherLayoutName });
        legend.push({ color: CanvasUtils.KEY_COLOR_BLUE, key: '/ Back', label: 'Close' });
        CanvasUtils.drawKeyLegend(canvas, legend, area.left + 2 * PADDING, area.middle);
    }
}
