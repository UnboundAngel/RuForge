import { pairWithCode } from "../api";
import type { SessionState } from "../types";
import { GateCard } from "./GateCard";

type Props = { session: Exclude<SessionState, "paired">; reload: () => Promise<unknown> | void };

/** The pairing and retry card, wired to the API so App only decides when to show it. */
export function SessionGate({ session, reload }: Props) {
  return (
    <GateCard
      session={session}
      onRetry={() => { void reload(); }}
      onPair={async (code) => {
        const paired = await pairWithCode(code);
        if (!paired.ok) return paired.error.kind === "network" ? "network" : "invalid";
        await reload();
        return null;
      }}
    />
  );
}
