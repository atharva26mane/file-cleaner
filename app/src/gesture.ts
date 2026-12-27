import { RefObject } from 'react';
import { Animated, PanResponder } from 'react-native';

/** Left = delete, right = keep. A long drag or a fast flick counts; a small nudge springs back. */
export function swipeGesture(x: Animated.Value, act: RefObject<(what: 'delete' | 'keep') => void>, busy: RefObject<boolean>) {
  // Measured from where the finger first touched. PanResponder's own dx starts later, which loses fast flicks.
  let from = 0;
  let at = 0;
  const back = () => Animated.spring(x, { toValue: 0, useNativeDriver: false }).start();
  return PanResponder.create({
    onStartShouldSetPanResponderCapture: (e) => { from = e.nativeEvent.pageX; at = Date.now(); return false; },
    onMoveShouldSetPanResponder: (_, g) => !busy.current && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderMove: (e) => x.setValue(e.nativeEvent.pageX - from),
    onPanResponderRelease: (e) => {
      const dx = e.nativeEvent.pageX - from;
      const flick = Math.abs(dx) > 40 && Math.abs(dx) / Math.max(1, Date.now() - at) > 0.5;
      if (Math.abs(dx) > 90 || flick) act.current(dx < 0 ? 'delete' : 'keep');
      else back();
    },
    onPanResponderTerminate: back,
  });
}
