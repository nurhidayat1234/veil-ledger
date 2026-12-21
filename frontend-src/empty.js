// Empty shim for Node built-ins referenced (but not used in browser
// single-thread mode) by @fhevm/sdk when bundling for the browser.
export default {};
export const pathToFileURL = () => new URL("about:blank");
export const fileURLToPath = () => "";
