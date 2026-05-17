import { describe, it, expect, vi } from "vitest";
import { MemoryStore } from "../src/stores/memory-store";

const store = new MemoryStore()

describe("Functions for testing memory store module", () => {
  it("should start the module with active as false", async () => {
    const initialStatus = await store.getState()

    expect(initialStatus.active).toBe(false)
  })

  it("should change the state on store module", async () => {
    await store.setState({ active: true, activatedAt: "2026-05-17", reason: "Test" })
    const res = await store.getState()
    
    expect(typeof res).toBe("object")
    expect(res.active).toBe(true)
    expect(Object.hasOwn(res, "active")).toBe(true)
    expect(Object.hasOwn(res, "activatedAt")).toBe(true)
    expect(Object.hasOwn(res, "reason")).toBe(true)
  })

  it("sould clear the state for panic", async () => {
    await store.clearState()
    const res = await store.getState()

    expect(res.active).toBe(false)
  })
})