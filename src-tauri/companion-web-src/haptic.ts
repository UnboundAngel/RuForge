let tick: HTMLLabelElement | null = null;

/**
 * A light tap. Android has `navigator.vibrate`; iOS Safari has none, but since iOS 18 toggling
 * a switch checkbox ticks the Taptic Engine, so a hidden one stands in there.
 */
export function haptic(): void {
  if (typeof navigator.vibrate === "function") {
    navigator.vibrate(8);
    return;
  }
  if (!tick) {
    tick = document.createElement("label");
    tick.setAttribute("aria-hidden", "true");
    tick.style.cssText = "position:fixed;width:0;height:0;overflow:hidden;opacity:0;pointer-events:none";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    tick.append(input);
    document.body.append(tick);
  }
  tick.click();
}
