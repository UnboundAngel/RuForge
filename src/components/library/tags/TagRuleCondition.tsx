import { useEffect, useRef, useState } from "react";
import {
  AlignLeft,
  ChevronDown,
  CircleUserRound,
  Equal,
  Globe,
  HardDrive,
  TextSearch,
  Type,
} from "@/components/icons/blade/icons";
import { MusicFloatingMenu, MusicMenuRow, MusicMenuSection, menuAnchorPoint, type MenuAt } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { TAG_RULE_FIELDS, TAG_RULE_OPS, type TagRule, type TagRuleField, type TagRuleOp } from "@/lib/libraryTags";
import { TAG_RULE_SITES, isTagRuleSite } from "@/lib/tagRuleMatch";
import { cn } from "@/lib/utils";
import { conditionOf, editCondition, fieldSwitch, type RuleSlot } from "./tagRuleEdits";
import { TOKEN } from "./tagRuleClasses";

const RULE_FIELD_ICONS: Record<TagRuleField, typeof Type> = {
  title: Type,
  channel: CircleUserRound,
  description: AlignLeft,
  site: Globe,
};

const RULE_OP_ICONS: Record<TagRuleOp, typeof Type> = {
  includes: TextSearch,
  is: Equal,
};

const OP_MENU_LABEL: Record<TagRuleOp, string> = { includes: "includes", is: "is exactly" };

export type OpenMenu = { ruleId: string; slot: RuleSlot; kind: "field" | "op" | "site"; at: MenuAt };

function siteLabel(id: string): string {
  return TAG_RULE_SITES.find((s) => s.id === id)?.label ?? "pick a site";
}

/** One condition's tokens: field, match (hidden for a site, which only means "is"), and the value. */
export function ConditionTokens({
  rule,
  slot,
  autoFocus,
  openMenu,
}: {
  rule: TagRule;
  slot: RuleSlot;
  autoFocus: boolean;
  openMenu: (menu: OpenMenu) => void;
}) {
  const cond = conditionOf(rule, slot);
  const text = cond?.text ?? "";
  const [draft, setDraft] = useState(text);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => setDraft(text), [text]);

  if (!cond) return null;

  const commitText = () => {
    const next = draft.trim();
    if (next === cond.text) {
      setDraft(next);
      return;
    }
    editCondition(rule, slot, { text: next });
  };

  const open = (kind: OpenMenu["kind"]) => (e: React.MouseEvent<HTMLButtonElement>) =>
    openMenu({ ruleId: rule.id, slot, kind, at: { ...menuAnchorPoint(e.currentTarget, "start"), placement: "anchor" } });

  const fieldLabel = TAG_RULE_FIELDS.find((f) => f.id === cond.field)?.label ?? cond.field;
  const opLabel = TAG_RULE_OPS.find((o) => o.id === cond.op)?.label ?? cond.op;
  const site = cond.field === "site";

  return (
    <>
      <button type="button" className={TOKEN} onClick={open("field")} aria-label="Field to check">
        {fieldLabel}
        <ChevronDown size={12} className="shrink-0 text-stone-500" />
      </button>
      {site ? (
        <>
          <span className="px-1 text-[13px] font-semibold text-stone-400">is</span>
          <button
            type="button"
            className={cn(TOKEN, "text-[color:var(--accent)]")}
            onClick={open("site")}
            aria-label="Site to match"
          >
            {siteLabel(cond.text)}
            <ChevronDown size={12} className="shrink-0 text-stone-500" />
          </button>
        </>
      ) : (
        <>
          <button type="button" className={cn(TOKEN, "text-stone-400")} onClick={open("op")} aria-label="How to match">
            {opLabel}
            <ChevronDown size={12} className="shrink-0 text-stone-500" />
          </button>
          <input
            ref={inputRef}
            autoFocus={autoFocus}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter") inputRef.current?.blur();
            }}
            placeholder={cond.field === "channel" ? "name or @handle" : "text"}
            aria-label="Text to match"
            size={Math.max(4, Math.min(28, draft.length + 1))}
            className="h-7 min-w-0 rounded-full bg-transparent px-2 text-[13px] font-semibold text-[color:var(--accent)] outline-none transition-colors placeholder:font-medium placeholder:text-stone-600 hover:bg-white/[0.08] focus:bg-white/[0.1]"
          />
        </>
      )}
    </>
  );
}

type MenuRowSpec = { id: string; label: string; icon: typeof Type; active: boolean; pick: () => void };

function RuleMenu({
  open,
  menu,
  onClose,
  ariaLabel,
  section,
  rows,
}: {
  open: boolean;
  menu: OpenMenu | null;
  onClose: () => void;
  ariaLabel: string;
  section: string;
  rows: MenuRowSpec[];
}) {
  return (
    <MusicFloatingMenu
      open={open}
      x={menu?.at.x ?? 0}
      y={menu?.at.y ?? 0}
      placement={menu?.at.placement}
      theme="library"
      onClose={onClose}
      ariaLabel={ariaLabel}
    >
      <MusicMenuSection label={section} tone={MUSIC_MENU_TONES.navigate}>
        {rows.map((row) => (
          <MusicMenuRow
            key={row.id}
            tone={MUSIC_MENU_TONES.navigate}
            label={row.label}
            active={row.active}
            icon={<row.icon size={MUSIC_MENU_ICON_SIZE} />}
            onClick={() => {
              onClose();
              if (!row.active) row.pick();
            }}
          />
        ))}
      </MusicMenuSection>
    </MusicFloatingMenu>
  );
}

/** The field, match and site menus for whichever condition opened one. */
export function RuleMenus({ rule, menu, onClose }: { rule: TagRule | undefined; menu: OpenMenu | null; onClose: () => void }) {
  const cond = rule && menu ? conditionOf(rule, menu.slot) : null;
  const slot = menu?.slot ?? "main";
  const edit = (patch: Parameters<typeof editCondition>[2]) => {
    if (rule) editCondition(rule, slot, patch);
  };
  const firstSite = TAG_RULE_SITES[0].id;

  return (
    <>
      <RuleMenu
        open={menu?.kind === "field" && !!cond}
        menu={menu}
        onClose={onClose}
        ariaLabel="Rule field"
        section="Look at"
        rows={TAG_RULE_FIELDS.map((f) => ({
          id: f.id,
          label: f.label,
          icon: RULE_FIELD_ICONS[f.id],
          active: cond?.field === f.id,
          pick: () => cond && edit(fieldSwitch(cond, f.id, firstSite)),
        }))}
      />
      <RuleMenu
        open={menu?.kind === "op" && !!cond}
        menu={menu}
        onClose={onClose}
        ariaLabel="Rule match"
        section="Match"
        rows={TAG_RULE_OPS.map((o) => ({
          id: o.id,
          label: OP_MENU_LABEL[o.id],
          icon: RULE_OP_ICONS[o.id],
          active: cond?.op === o.id,
          pick: () => edit({ op: o.id }),
        }))}
      />
      <RuleMenu
        open={menu?.kind === "site" && !!cond}
        menu={menu}
        onClose={onClose}
        ariaLabel="Rule site"
        section="Site"
        rows={TAG_RULE_SITES.map((s) => ({
          id: s.id,
          label: s.label,
          icon: s.id === "local" ? HardDrive : Globe,
          active: isTagRuleSite(cond?.text) && cond?.text === s.id,
          pick: () => edit({ text: s.id }),
        }))}
      />
    </>
  );
}
