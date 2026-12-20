/** [first failure, from the second on], offline and blocked. */
const OFFLINE_COPY = ["You're offline. Connect and try again", "Still offline. Download can grab them anytime later"];
const FAILED_COPY = [
  "Didn't go through. Antivirus or your network may have stopped it",
  "Still blocked. Download can grab them anytime later",
];

export type ToolsFailureView = {
  /** The one line the panel shows; it names where to get the tools later once it has failed twice. */
  text: string;
  /** The raw error, on hover of that line. */
  details: string;
  laterLabel: "Later" | "Skip for now";
};

/** The tools stop's failure in plain words; `failures` counts how many runs have failed so far. */
export function toolsFailureView(rawError: string, failures: number, offline: boolean): ToolsFailureView {
  const twice = failures >= 2;
  const text = (offline ? OFFLINE_COPY : FAILED_COPY)[twice ? 1 : 0];
  return { text, details: rawError, laterLabel: twice ? "Skip for now" : "Later" };
}
