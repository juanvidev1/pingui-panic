import { describe, it, expect, vi } from "vitest";
import { createPanic } from "../src/core";

const panic = createPanic()

describe("Testing for Panic state handling testing", () => {
  it("Verifies if Panic is boolean", async () => {
    const status = await panic.active()

    expect(typeof status).toBe("boolean")
  })

  it("Verifies if Panic is active", async () => {
    await panic.activate("Testing activation")
    expect(await panic.active()).toBe(true)
  })

  it("Verifies if Panic is deactivated", async () => {
    await panic.resolve()
    expect(await panic.active()).toBe(false)
  })

  it("Activates the panic status", async () => {

    await panic.activate("DB execution failed")

    const status = await panic.status()

    expect(status.active).toBe(true)
  })

  it("Gets the actual status object and its properties", async () => {
    const status = await panic.status()

    expect(typeof status).toBe("object")
    expect(Object.hasOwn(status, "active")).toBe(true)
    expect(Object.hasOwn(status, "reason")).toBe(true)
    expect(Object.hasOwn(status, "activatedAt")).toBe(true)
  })

  it("Clears the Panic state", async () => {
    await panic.resolve()

    const status = await panic.active()

    expect(status).toBe(false)
  })

  it("Tests of activation function", async () => {
    // const activation = await panic.activate("Testing execution")

    const hook = vi.fn() // Mocked the function that will be passed as we don't know what would be the real execution

    panic.onActivate(hook)

    await panic.activate("DB corruption")

    expect(hook).toHaveBeenCalledTimes(1)

    expect(hook).toHaveBeenCalledWith({
      active: true,
      reason: "DB corruption",
      activatedAt: expect.any(String)
    })

  })

  it("should await async activate hooks", async () => {
    const panic = createPanic()
    
    let completed = false

    panic.onActivate(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      completed = true
    })

    await panic.activate("incident")

    expect(completed).toBe(true)
  })

  it("should be able to execute multiple hooks", async () => {
    const panic = createPanic()

    const hook1 = vi.fn()
    const hook2 = vi.fn()

    panic.onActivate(hook1)
    panic.onActivate(hook2)

    await panic.activate("incident")

    expect(hook1).toHaveBeenCalled()
    expect(hook2).toHaveBeenCalled()
  })

  it("should be ablo to call hooks on resolve", async () => {
    const hook = vi.fn()

    panic.onResolve(hook)

    await panic.resolve()

    expect(hook).toHaveBeenCalledTimes(1)

    expect(hook).toHaveBeenCalledWith({
      active: false
    })
  })

  it("should await async deactivate hooks", async () => {
    let completed = false

    panic.onResolve(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      completed = true
    })

    await panic.resolve()

    expect(completed).toBe(true)
    expect(await panic.active()).toBe(false)
  })

  it("should be able to execute multiple hooks on resolve", async () => {
    const hook1 = vi.fn()
    const hook2 = vi.fn()

    panic.onResolve(hook1)
    panic.onResolve(hook2)

    await panic.resolve()

    expect(hook1).toHaveBeenCalled()
    expect(hook2).toHaveBeenCalled()

    expect(await panic.active()).toBe(false)
  })
})