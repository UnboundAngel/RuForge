import type { TagRule, TagRuleCondition, TagRuleField } from "@/lib/libraryTags";
import { updateLibraryTags, useLibraryTags } from "@/lib/libraryTagsStore";
import { runTagRulesOnLibrary } from "@/lib/libraryTagSync";
import { conditionReady, type TagRuleSite } from "@/lib/tagRuleMatch";

/** `main` is the rule's own condition, `and` the optional second one. */
export type RuleSlot = "main" | "and";

export function patchRule(id: string, patch: Partial<TagRule>): void {
  updateLibraryTags((s) => ({ ...s, rules: s.rules.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
}

export function ruleById(id: string): TagRule | undefined {
  return useLibraryTags.getState().rules.find((r) => r.id === id);
}

function ruleLive(rule: TagRule): boolean {
  return rule.enabled && !!rule.tagId && conditionReady(rule) && (!rule.and || conditionReady(rule.and));
}

/** Rerun after a change; the count toast only when the rule can tag something. */
export function rerun(rule: TagRule | undefined, announce: boolean): void {
  void runTagRulesOnLibrary(announce && rule && ruleLive(rule) ? { announce: [rule.tagId] } : undefined);
}

export function editRule(id: string, patch: Partial<TagRule>): void {
  patchRule(id, patch);
  rerun(ruleById(id), true);
}

export function conditionOf(rule: TagRule, slot: RuleSlot): TagRuleCondition | null {
  if (slot === "and") return rule.and ?? null;
  return { field: rule.field, op: rule.op, text: rule.text };
}

export function editCondition(rule: TagRule, slot: RuleSlot, patch: Partial<TagRuleCondition>): void {
  if (slot === "main") {
    editRule(rule.id, patch);
    return;
  }
  if (!rule.and) return;
  editRule(rule.id, { and: { ...rule.and, ...patch } });
}

/** A site rule only means "is"; leaving one drops the site id, which is no use as text. */
export function fieldSwitch(from: TagRuleCondition, field: TagRuleField, site: TagRuleSite): Partial<TagRuleCondition> {
  if (field === "site") return { field, op: "is", text: site };
  if (from.field === "site") return { field, op: "includes", text: "" };
  return { field };
}
