import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';
import { fitText, fontOf, observeWidth, onFontsChanged, type FitKind } from '../utils/textFit';

/**
 * The text cut to the width `ref` has. `natural`, when given, is an element holding the whole text as the page
 * renders it: while the room is at least its width the text is shown whole, whatever the canvas measures. Canvas
 * text ignores some of the page's font settings (contextual ligatures, font features), so it can read a few pixels
 * wider than the text on screen and would cut a name that fits. Both widths come from resize observers: no layout read.
 */
export function useFittedText(
  ref: RefObject<HTMLElement | null>,
  text: string,
  kind: FitKind,
  fontKey?: string,
  natural?: RefObject<HTMLElement | null>,
): string {
  const [fitted, setFitted] = useState(text);
  const available = useRef(0);
  const naturalWidth = useRef(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const compute = (width: number) => {
      available.current = width;
      if (naturalWidth.current > 0 && width >= naturalWidth.current - 0.5) return text;
      return fitText(kind, text, width, fontOf(element, fontKey));
    };
    setFitted(available.current > 0 ? compute(available.current) : text);
    const stop = observeWidth(element, (width) => {
      const next = compute(width);
      flushSync(() => setFitted(next));
    });
    const whole = natural?.current;
    const stopNatural = whole
      ? observeWidth(whole, (width) => {
          naturalWidth.current = width;
          if (available.current > 0) {
            const next = compute(available.current);
            flushSync(() => setFitted(next));
          }
        })
      : () => {};
    const off = onFontsChanged(() => {
      if (available.current > 0) setFitted(compute(available.current));
    });
    return () => {
      stop();
      stopNatural();
      off();
    };
  }, [ref, text, kind, fontKey, natural]);
  return fitted;
}
