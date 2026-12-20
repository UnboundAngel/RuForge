/** The tailnet name's first label reads as the PC's name; a bare IP or localhost does not. */
export function pcName(): string {
  const host = window.location.hostname;
  if (host === "localhost" || /^[\d.]+$/.test(host) || host.includes(":")) return "Your PC";
  const label = host.split(".")[0] ?? "";
  return label.charAt(0).toUpperCase() + label.slice(1);
}
