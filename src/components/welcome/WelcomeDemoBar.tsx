import { useWelcomeStore, type DemoToolsScenario, type DemoVideoScenario } from "./welcomeStore";

const TOOLS: readonly [DemoToolsScenario, string][] = [
  ["clean", "Clean"],
  ["fails-once", "Fails once"],
  ["fails-twice", "Fails twice"],
  ["offline", "Offline"],
  ["slow", "Slow"],
];
const VIDEO: readonly [DemoVideoScenario, string][] = [
  ["ok", "Works"],
  ["fails", "Fails"],
  ["slow", "Slow"],
];

/** Debugging replay only: picks how the faked tools and first video behave, read when each one starts. */
export function WelcomeDemoBar() {
  const demoTools = useWelcomeStore((s) => s.demoTools);
  const demoVideo = useWelcomeStore((s) => s.demoVideo);
  return (
    <div className="rf-welcome-demo">
      <span>Tools</span>
      {TOOLS.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={demoTools === id}
          onClick={() => useWelcomeStore.setState({ demoTools: id })}
        >
          {label}
        </button>
      ))}
      <span>Video</span>
      {VIDEO.map(([id, label]) => (
        <button
          key={id}
          type="button"
          aria-pressed={demoVideo === id}
          onClick={() => useWelcomeStore.setState({ demoVideo: id })}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
