import { describe, it, expect } from "vitest";
import {
  PUBLISH_CHECKLIST,
  requiredChecklist,
  checklistProgress,
  parseChecklist,
  serializeChecklist,
  assertPublishable,
  PublishBlockedError,
} from "@/lib/publishChecklist";

const allChecked = () => {
  const state = parseChecklist(null);
  for (const k of Object.keys(state)) state[k] = true;
  return state;
};

describe("parseChecklist", () => {
  it("defaults everything to false", () => {
    const state = parseChecklist(null);
    expect(Object.keys(state)).toHaveLength(PUBLISH_CHECKLIST.length);
    expect(Object.values(state).every((v) => v === false)).toBe(true);
  });

  it("reads saved true values and drops unknown keys", () => {
    const state = parseChecklist(JSON.stringify({ visual: true, ghost: true }));
    expect(state.visual).toBe(true);
    expect(state.ghost).toBeUndefined();
  });

  it("survives invalid json", () => {
    expect(parseChecklist("{oops").visual).toBe(false);
  });
});

describe("serializeChecklist", () => {
  it("round-trips through parse", () => {
    const state = parseChecklist(null);
    state.visual = true;
    expect(parseChecklist(serializeChecklist(state))).toEqual(state);
  });
});

describe("requiredChecklist", () => {
  it("drops the unchecked-similarity waiver when similarity was verified", () => {
    expect(requiredChecklist(true).some((i) => i.key === "similarityWaiver")).toBe(false);
    expect(requiredChecklist(false).some((i) => i.key === "similarityWaiver")).toBe(true);
  });

  it("is exactly one item longer when similarity was not verified", () => {
    expect(requiredChecklist(false).length).toBe(requiredChecklist(true).length + 1);
  });
});

describe("checklistProgress", () => {
  it("reports incomplete and redline gaps", () => {
    const state = parseChecklist(null);
    state.visual = true;
    const p = checklistProgress(state, true);
    expect(p.done).toBe(1);
    expect(p.total).toBe(requiredChecklist(true).length);
    expect(p.ready).toBe(false);
    expect(p.redlineMissing.length).toBeGreaterThan(0);
  });

  it("is ready when all checked and similarity was verified", () => {
    expect(checklistProgress(allChecked(), true).ready).toBe(true);
    expect(checklistProgress(allChecked(), true).redlineMissing).toHaveLength(0);
  });

  it("demands the waiver when similarity was never checked", () => {
    const state = allChecked();
    state.similarityWaiver = false;
    const p = checklistProgress(state, false);
    expect(p.ready).toBe(false);
    expect(p.redlineMissing.some((l) => l.includes("自行承担搬运风险"))).toBe(true);
  });

  it("is ready when the waiver is ticked on an unchecked script", () => {
    expect(checklistProgress(allChecked(), false).ready).toBe(true);
  });
});

describe("assertPublishable", () => {
  it("throws when redline items are unchecked", () => {
    const state = allChecked();
    state.noBookCover = false;
    expect(() => assertPublishable(serializeChecklist(state), null, true)).toThrow(PublishBlockedError);
  });

  it("passes when all redline items are checked", () => {
    expect(() => assertPublishable(serializeChecklist(allChecked()), null, true)).not.toThrow();
  });

  it("rejects a stored-complete schedule when the incoming checklist regresses", () => {
    const regressed = { ...allChecked(), similarity: false };
    expect(() =>
      assertPublishable(serializeChecklist(allChecked()), serializeChecklist(regressed), true)
    ).toThrow(PublishBlockedError);
  });

  it("treats a missing checklist as nothing checked", () => {
    expect(() => assertPublishable(null, null, true)).toThrow(PublishBlockedError);
  });

  it("blocks publishing a script whose similarity was never checked, until the waiver is ticked", () => {
    const withoutWaiver = { ...allChecked(), similarityWaiver: false };
    expect(() => assertPublishable(serializeChecklist(withoutWaiver), null, false)).toThrow(
      PublishBlockedError
    );
    expect(() => assertPublishable(serializeChecklist(allChecked()), null, false)).not.toThrow();
  });
});
