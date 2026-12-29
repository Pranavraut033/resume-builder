/**
 * True in the Mac App Store build (`src-tauri/appstore.conf.json`): the store
 * does updates, and the sandbox rules out the assistant connections.
 */
export const IS_APPSTORE = process.env.NEXT_PUBLIC_APPSTORE === "1";
