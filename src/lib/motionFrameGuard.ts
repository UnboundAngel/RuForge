import { frameSteps } from "motion/react";

type FrameCallback = (data: unknown) => void;
type FrameStep = {
  schedule: (callback: FrameCallback, keepAlive?: boolean, immediate?: boolean) => FrameCallback;
  cancel: (callback: FrameCallback) => void;
};

const wrappers = new WeakMap<FrameCallback, FrameCallback>();
const isWrapper = new WeakSet<FrameCallback>();

function guarded(callback: FrameCallback): FrameCallback {
  if (isWrapper.has(callback)) return callback;
  let wrapper = wrappers.get(callback);
  if (!wrapper) {
    wrapper = (data) => {
      try {
        callback(data);
      } catch (error) {
        console.error("[motion] frame callback threw", error);
      }
    };
    wrappers.set(callback, wrapper);
    isWrapper.add(wrapper);
  }
  return wrapper;
}

/**
 * motion's frame loop has no try/catch: one throwing change listener, transform or onUpdate leaves the
 * loop flagged as mid-frame forever, and every animation in the window freezes where it stands (a side
 * panel half slid, an exiting overlay never unmounting and eating clicks). Wrapping each scheduled
 * callback keeps one bad callback from taking the rest down. Wrappers are cached per callback so the
 * loop's Set still de-duplicates, and cancel maps back to the wrapper it scheduled.
 */
export function installMotionFrameGuard(steps: Record<string, FrameStep> = frameSteps as unknown as Record<string, FrameStep>): void {
  for (const step of Object.values(steps)) {
    if (isWrapper.has(step.schedule as unknown as FrameCallback)) continue;
    const schedule = step.schedule;
    const cancel = step.cancel;
    const patchedSchedule: FrameStep["schedule"] = (callback, keepAlive, immediate) => {
      schedule(guarded(callback), keepAlive, immediate);
      return callback;
    };
    isWrapper.add(patchedSchedule as unknown as FrameCallback);
    step.schedule = patchedSchedule;
    step.cancel = (callback) => cancel(wrappers.get(callback) ?? callback);
  }
}
