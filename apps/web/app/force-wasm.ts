/**
 * The Force WASM override, kept per browser. It makes the app run models on the CPU
 * even when WebGPU works, so you can compare the two on one machine.
 * localStorage only exists in the browser: call these from clientLoader or effects.
 */
const KEY = "workbench:force-wasm";

/** Whether Force WASM is on in this browser. */
export const getForceWasm = (): boolean => localStorage.getItem(KEY) === "on";

/** Turns Force WASM on or off for this browser. */
export const setForceWasm = (on: boolean): void => localStorage.setItem(KEY, on ? "on" : "off");
