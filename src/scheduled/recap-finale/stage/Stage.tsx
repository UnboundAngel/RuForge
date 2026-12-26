import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Cast } from "../prints/castCovers";
import { SLIDES } from "../slides";
import { monthName } from "../slides/slide";
import type { RecapBundle, SlideId } from "../types";
import { H, seat, W, wall } from "./geometry";
import { StoryBars, type BarsProps } from "./StoryBars";
import { Tiles } from "./Tiles";

const Body = memo(function Body({ on, children }: { on: boolean; children: ReactNode }) {
  return <div data-on={on} inert={!on}>{children}</div>;
});

type Props = { data: RecapBundle; plan: SlideId[]; cast: Cast; bars: BarsProps };

/** The poster sheet, scaled to the space under the title bar. Grounds and covers run past it to the window's edges. */
export function Stage({ data, plan, cast, bars }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: W, h: H, above: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setBox({ w: el.clientWidth || W, h: el.clientHeight || H, above: el.offsetTop });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min(box.w / W, box.h / H);
  const view = useMemo(() => {
    const x = box.w / scale / 2;
    const y = box.h / scale / 2;
    return { left: W / 2 - x, top: H / 2 - y - box.above / scale, right: W / 2 + x, bottom: H / 2 + y };
  }, [box, scale]);

  const slides = useMemo(() => {
    const bare = cast.prints.length === 0;
    return plan.map((id) => {
      const month = data.since[id];
      return SLIDES[id]({ data, cast, view, bare, since: month === undefined ? null : `since ${monthName(month)}` });
    });
  }, [data, plan, cast, view]);

  const opening = useMemo(
    () => (cast.prints.length ? seat(wall(view).map((s, c) => (((c % 10) + Math.floor(c / 10)) % 3 ? s : { ...s, look: "red" }))) : new Map()),
    [cast, view],
  );

  const step = bars.step;
  const slide = slides[step];
  return (
    <div className="absolute inset-0 overflow-hidden">
      <div ref={ref} className="absolute inset-x-0 bottom-0 top-[var(--rf-titlebar-h)]" />
      <div className="rp-stage" style={{ transform: `translate(${-view.left * scale}px, ${-view.top * scale}px) scale(${scale})` }}>
        {slides.map(({ ground }, i) => (
          <div
            key={plan[i]}
            className="rp-ground"
            data-on={i <= step}
            style={{
              left: view.left,
              top: view.top,
              width: view.right - view.left,
              height: view.bottom - view.top,
              backgroundColor: `var(--${ground})`,
            }}
          />
        ))}
        {slides.map(({ body }, i) => <Body key={plan[i]} on={i === step}>{body}</Body>)}
        <Tiles prints={cast.prints} spots={slide?.spots ?? opening} view={view} ground={slide?.ground ?? "ink"} />
      </div>
      <StoryBars {...bars} dark={slide?.ground === "paper" && !slide.shade} shade={slide ? Boolean(slide.shade) : true} />
    </div>
  );
}
