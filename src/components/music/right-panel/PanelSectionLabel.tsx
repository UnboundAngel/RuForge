/** Section title inside the right panel tabs (Next up, Today, Chapters). */
export function PanelSectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="px-4 pt-4 pb-1.5 text-[13px] font-bold text-white select-none">{children}</p>;
}
