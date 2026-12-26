import { useState } from 'react';
import { Lock } from 'lucide-react';
import polls from '../content/polls.json';
import { useSeenOnce } from './poll/PollBars';
import { closedOn, rankOptions, SEEN_EASE } from './poll/pollResult';

type Poll = (typeof polls)[number];

const FADE = `opacity 260ms ${SEEN_EASE}, transform 260ms ${SEEN_EASE}`;

function PollResults({ poll, active }: { poll: Poll; active: boolean }) {
  const { ref, seen } = useSeenOnce<HTMLElement>();
  const show = seen && active;
  return (
    <section
      ref={ref}
      aria-hidden={!active}
      className={`col-start-1 row-start-1 px-6 pb-6 pt-5 motion-reduce:transition-none ${active ? '' : 'pointer-events-none invisible'}`}
      style={{ opacity: active ? 1 : 0, transform: active ? 'none' : 'translateY(6px)', transition: FADE }}
    >
      <h3 className="text-xl font-semibold leading-snug tracking-tight text-rf-text">{poll.title}</h3>
      <ul className="mt-4 overflow-hidden rounded-xl bg-black/30">
        {rankOptions(poll).map((o, i) => {
          const win = i === 0;
          return (
            <li key={o.id} className="relative flex h-9 items-center justify-between gap-4 px-4 text-sm [&+&]:border-t [&+&]:border-white/[0.06]">
              <span
                aria-hidden
                className={`absolute inset-y-0 left-0 w-full origin-left motion-reduce:transition-none ${win ? 'bg-rf-accent/[0.16]' : 'bg-white/[0.05]'}`}
                style={{
                  transform: `scaleX(${show ? o.percent / 100 : 0})`,
                  transition: `transform 700ms ${SEEN_EASE} ${i * 70}ms`,
                }}
              />
              <span className={`relative ${win ? 'font-semibold text-rf-text' : 'text-rf-text-muted'}`}>{o.label}</span>
              <span className={`relative tabular-nums ${win ? 'font-bold text-rf-accent' : 'text-rf-text'}`}>{o.percent}%</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Closed bell polls, one at a time behind tabs so the card stays one poll tall. */
export default function RoadmapPolls() {
  const [current, setCurrent] = useState(0);
  if (polls.length === 0) return null;
  return (
    <aside className="rf-roadmap-polls" aria-label="What you voted on in the app">
      <div className="flex items-center justify-between gap-3 border-b border-white/[0.07] px-6">
        <div role="tablist" className="flex gap-5">
          {polls.map((poll, i) => (
            <button
              key={poll.id}
              type="button"
              role="tab"
              aria-selected={i === current}
              onClick={() => setCurrent(i)}
              className={`relative whitespace-nowrap py-3 text-[13px] font-semibold transition-colors duration-150 after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-rf-accent after:transition-opacity after:duration-150 ${
                i === current ? 'text-rf-text after:opacity-100' : 'text-rf-text-muted after:opacity-0 hover:text-rf-text'
              }`}
            >
              {poll.tab}
            </button>
          ))}
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-xs text-rf-text-muted">
          <Lock size={11} strokeWidth={2.5} className="text-amber-300" aria-hidden />
          <span className="max-sm:hidden">app poll, </span>{closedOn(polls[current].ended)}
        </span>
      </div>
      <div className="grid">
        {polls.map((poll, i) => (
          <PollResults key={poll.id} poll={poll} active={i === current} />
        ))}
      </div>
    </aside>
  );
}
