import { useState } from "react";
import { Pause, Plus, WandSparkles, X } from "lucide-react";
import { newTagEntityId, type LibraryTag, type TagRule } from "@/lib/libraryTags";
import { updateLibraryTags, useLibraryTags } from "@/lib/libraryTagsStore";
import { siteForTagName } from "@/lib/tagRuleMatch";
import { cn } from "@/lib/utils";
import { ConditionTokens, RuleMenus, type OpenMenu } from "./TagRuleCondition";
import { editRule, patchRule, rerun, ruleById } from "./tagRuleEdits";
import { ACTION_PILL, TOKEN } from "./tagRuleClasses";

/** A tag named after a site starts with that site; anything else starts from its own name in the title. */
function firstRuleFor(tag: LibraryTag, hasRules: boolean): Pick<TagRule, "field" | "op" | "text"> {
  const site = hasRules ? null : siteForTagName(tag.name);
  if (site) return { field: "site", op: "is", text: site };
  return { field: "title", op: "includes", text: hasRules ? "" : tag.name };
}

/**
 * The tag's own rules as chips ("title includes minecraft"), plus the pill that adds one.
 * New rules go to the end of the global list, which only matters when two game rules match one video.
 */
export function TagRuleChips({ tag }: { tag: LibraryTag }) {
  const allRules = useLibraryTags((s) => s.rules);
  const rules = allRules.filter((r) => r.tagId === tag.id);
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const menuRule = menu ? rules.find((r) => r.id === menu.ruleId) : undefined;
  const siteFirst = !rules.length && !!siteForTagName(tag.name);

  const addRule = () => {
    const rule: TagRule = { id: newTagEntityId("rule"), ...firstRuleFor(tag, rules.length > 0), tagId: tag.id, enabled: true };
    updateLibraryTags((s) => ({ ...s, rules: [...s.rules, rule] }));
    setFresh(rule.id);
    if (rule.text) rerun(rule, true);
  };

  const addTooltip = rules.length
    ? "Another rule that tags videos automatically"
    : siteFirst
      ? `Tags every video from ${tag.name}, now and on each download`
      : `Tags every video with ${tag.name} in its title, now and on each download`;

  return (
    <>
      {rules.map((rule) => (
        <RuleChip key={rule.id} rule={rule} autoFocus={fresh === rule.id} openMenu={setMenu} />
      ))}
      <button type="button" onClick={addRule} data-tooltip={addTooltip} className={ACTION_PILL}>
        {rules.length ? <Plus size={14} strokeWidth={2.5} /> : <WandSparkles size={14} strokeWidth={2.25} />}
        {rules.length ? "Rule" : "Auto-tag"}
      </button>
      <RuleMenus rule={menuRule} menu={menu} onClose={() => setMenu(null)} />
    </>
  );
}

/** The game page's rules sit on their own row; the tag page puts the chips in its action row instead. */
export function TagRulesPanel({ tag }: { tag: LibraryTag }) {
  return (
    <div aria-label={`Rules for ${tag.name}`} className="mb-10 flex flex-wrap items-center gap-2">
      <TagRuleChips tag={tag} />
    </div>
  );
}

const ICON_BUTTON = "flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors";

function RuleChip({
  rule,
  autoFocus,
  openMenu,
}: {
  rule: TagRule;
  autoFocus: boolean;
  openMenu: (menu: OpenMenu) => void;
}) {
  const [freshAnd, setFreshAnd] = useState(false);

  return (
    <div className="group/rule flex h-9 shrink-0 items-center gap-0.5 rounded-full bg-[color:var(--rf-well-raised)] pl-1 pr-1 text-[13px] font-semibold text-stone-200">
      <button
        type="button"
        aria-label={rule.enabled ? "Pause rule" : "Resume rule"}
        data-tooltip={rule.enabled ? "Auto-tag is on, click to pause" : "Paused, click to resume"}
        onClick={() => {
          patchRule(rule.id, { enabled: !rule.enabled });
          rerun(ruleById(rule.id), !rule.enabled);
        }}
        className={cn(
          ICON_BUTTON,
          "hover:bg-white/[0.08]",
          rule.enabled ? "text-[color:var(--accent)]" : "text-stone-500",
        )}
      >
        {rule.enabled ? <WandSparkles size={14} strokeWidth={2.25} /> : <Pause size={14} strokeWidth={2.25} />}
      </button>
      <div className={cn("flex items-center gap-0.5 transition-opacity duration-150", !rule.enabled && "opacity-50")}>
        <ConditionTokens rule={rule} slot="main" autoFocus={autoFocus} openMenu={openMenu} />
        {rule.and ? (
          <>
            <button
              type="button"
              className={cn(TOKEN, "pr-2 text-stone-500 hover:text-red-400")}
              data-tooltip="Remove the second condition"
              onClick={() => editRule(rule.id, { and: null })}
            >
              and
            </button>
            <ConditionTokens rule={rule} slot="and" autoFocus={freshAnd} openMenu={openMenu} />
          </>
        ) : (
          <button
            type="button"
            aria-label="Add a second condition"
            data-tooltip="Both must match"
            onClick={() => {
              setFreshAnd(true);
              patchRule(rule.id, { and: { field: "title", op: "includes", text: "" } });
            }}
            className={cn(ICON_BUTTON, "text-stone-500 opacity-0 hover:bg-white/[0.08] hover:text-stone-200 focus-visible:opacity-100 group-hover/rule:opacity-100")}
          >
            <Plus size={14} strokeWidth={2.5} />
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Delete rule"
        data-tooltip="Delete rule"
        onClick={() => {
          updateLibraryTags((s) => ({ ...s, rules: s.rules.filter((r) => r.id !== rule.id) }));
          rerun(undefined, false);
        }}
        className={cn(ICON_BUTTON, "text-stone-500 hover:bg-red-500/10 hover:text-red-400")}
      >
        <X size={14} strokeWidth={2.5} />
      </button>
    </div>
  );
}
