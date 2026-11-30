import Rect from '../models/Rect';

export interface WriteTextOptions {
    fontSize?: number;
    fillStyle?: string | CanvasGradient | CanvasPattern;
    fontFace?: string;
    textAlign?: CanvasTextAlign;
    textBaseline?: CanvasTextBaseline;
    isBold?: boolean;
    maxWidth?: number;
}

export interface KeyLegendEntry {
    color?: string; // color of the remote key
    key?: string; // name of the key, like OK or Back
    label: string;
}

export default class CanvasUtils {
    static MEASURE_STRING = 'One interesting Measure String';
    private static widthPerCharacter = new Map<string, number>();

    static KEY_COLOR_RED = '#EF3343';
    static KEY_COLOR_GREEN = '#46BB3E';
    static KEY_COLOR_YELLOW = '#FBC821';
    static KEY_COLOR_BLUE = '#4065B8';

    /**
     * Return character width approximation of current font
     */
    static getWidthPerCharacter(canvas: CanvasRenderingContext2D) {
        // only depends on the font, but is needed for every shortened text
        let width = CanvasUtils.widthPerCharacter.get(canvas.font);
        if (width === undefined) {
            width = canvas.measureText(CanvasUtils.MEASURE_STRING).width / CanvasUtils.MEASURE_STRING.length;
            CanvasUtils.widthPerCharacter.set(canvas.font, width);
        }
        return width;
    }

    /**
     * Faster shortened function with a complexity of 2
     */
    static getShortenedText(canvas: CanvasRenderingContext2D, text: string, maxWidth: number) {
        let result = text;
        // use test character to measure width per character
        const widthPerCharacter = this.getWidthPerCharacter(canvas);
        const textLength = canvas.measureText(result).width;
        if (textLength > maxWidth) {
            const overLength = textLength - maxWidth;
            // if(text.startsWith('Hitler und Luden')) {
            //     console.log('text: "%s" maxWidth: %d, textWidth: %d, deltaWidth: %d, widthPerCharacter: %d, textLength: %d, textOverLength: %d', text, maxWidth, textLength, overLength, widthPerCharacter, result.length, overLength/widthPerCharacter);
            // }
            result = result.substring(0, result.length - 1 - overLength / widthPerCharacter);
            if (result.length <= 3) {
                return '...'.substring(0, result.length);
            }
            result = result.substring(0, result.length - 3) + '...';
        }
        return result;
    }

    /**
     * Wraps a text inside a given area
     */
    static wrapText(
        canvas: CanvasRenderingContext2D,
        text: string,
        x: number,
        y: number,
        maxWidth: number,
        lineHeight: number
    ) {
        let line = '';
        const widthPerCharacter = this.getWidthPerCharacter(canvas);
        const maxCharactersPerLine = maxWidth / widthPerCharacter - 1;
        let index = 0;
        let newIndex = 0;
        while (index < text.length - 1) {
            newIndex = index + maxCharactersPerLine > text.length ? text.length : index + maxCharactersPerLine;
            line = text.substring(index, newIndex);
            index = newIndex;
            // cutoff leading space
            if (line.startsWith(' ')) {
                line = line.substring(1, line.length - 1);
            }
            // if we reached the end print out the line
            if (index === text.length) {
                canvas.fillText(line, x, y);
                break;
            }
            // lucky we sliced at a space
            if (line.endsWith(' ')) {
                canvas.fillText(line, x, y);
                y += lineHeight;
                continue;
            }
            // go back to find space first space
            for (let i = line.length - 1; i >= 0; i--) {
                if (line[i] === ' ') {
                    canvas.fillText(line.substring(0, i), x, y);
                    y += lineHeight;
                    break;
                }
                index -= 1;
            }
        }
    }

    /**
     * Writes a text to a specific position without changing the canvas context
     */
    static writeText(
        canvas: CanvasRenderingContext2D,
        text: string,
        x: number,
        y: number,
        options: WriteTextOptions = {}
    ) {
        // set default options
        options.fontFace = options.fontFace || 'Moonstone';
        options.textAlign = options.textAlign || 'left';
        options.textBaseline = options.textBaseline || 'middle';
        options.fillStyle = options.fillStyle || '#cccccc';
        options.fontSize = options.fontSize || 20;
        options.isBold = options.isBold !== undefined || false;
        options.maxWidth = options.maxWidth || undefined;

        // remember old text style
        const oldFont = canvas.font;
        const oldFillStyle = canvas.fillStyle;
        const oldTextAlign = canvas.textAlign;
        const oldTextBaseline = canvas.textBaseline;

        // set new text style
        canvas.font = options.fontSize + 'px ' + options.fontFace;
        if (options.isBold) {
            canvas.font = 'bold ' + canvas.font;
        }
        canvas.fillStyle = options.fillStyle;
        canvas.textAlign = options.textAlign;
        canvas.textBaseline = options.textBaseline;

        if (options.maxWidth) {
            // fix negative width
            if (options.maxWidth <= 0) {
                options.maxWidth = 0;
                text = '';
            } else {
                text = this.getShortenedText(canvas, text, options.maxWidth);
            }
        }
        canvas.fillText(text, x, y);

        // reset text style
        canvas.font = oldFont;
        canvas.fillStyle = oldFillStyle;
        canvas.textAlign = oldTextAlign;
        canvas.textBaseline = oldTextBaseline;
    }

    /**
     * Draws the remote keys with their labels in a row, starting at x and vertically centered at y
     */
    static drawKeyLegend(
        canvas: CanvasRenderingContext2D,
        entries: KeyLegendEntry[],
        x: number,
        y: number,
        fontSize = 20,
        textColor = '#cccccc'
    ) {
        const rectWidth = 20;
        const padding = 7;
        const entryPadding = 20;
        const oldFont = canvas.font;
        entries.forEach((entry) => {
            if (entry.color) {
                canvas.fillStyle = entry.color;
                canvas.fillRect(x, y - 5, rectWidth, 10);
                x += rectWidth + padding;
            }
            if (entry.key) {
                CanvasUtils.writeText(canvas, entry.key, x, y, { fontSize, fillStyle: '#ffffff', isBold: true });
                canvas.font = 'bold ' + fontSize + 'px Moonstone';
                x += canvas.measureText(entry.key).width + padding;
            }
            CanvasUtils.writeText(canvas, entry.label, x, y, { fontSize, fillStyle: textColor });
            canvas.font = fontSize + 'px Moonstone';
            x += canvas.measureText(entry.label).width + entryPadding;
        });
        canvas.font = oldFont;
    }

    static drawDebugRect(canvas: CanvasRenderingContext2D, drawingRect: Rect) {
        canvas.strokeStyle = '#FF0000';
        canvas.strokeRect(drawingRect.left, drawingRect.top, drawingRect.width, drawingRect.height);
    }
}
