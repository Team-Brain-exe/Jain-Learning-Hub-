import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { addNote, _resetNotesStore } from "@/hooks/use-lesson-notes";
import { askQuestion, _resetQaStore } from "@/hooks/use-lesson-qa";

// crypto.randomUUID only exists in secure contexts (https / localhost), not on a LAN IP.
describe("ids outside a secure context", () => {
  beforeEach(() => {
    localStorage.clear();
    _resetNotesStore();
    _resetQaStore();
    vi.stubGlobal("crypto", {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it("still saves notes with unique ids", () => {
    const a = addNote("git", "1-1", "a");
    const b = addNote("git", "1-1", "b");
    expect(a?.id).toBeTruthy();
    expect(a?.id).not.toBe(b?.id);
  });

  it("still saves questions", () => {
    expect(askQuestion("git", "1-1", "A", "Q", "")?.id).toBeTruthy();
  });
});
