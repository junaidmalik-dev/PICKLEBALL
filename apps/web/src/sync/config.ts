/**
 * Names this app to Google when someone signs in. It is public, not a secret: Google accepts it only
 * from the app's own address. While it is empty, the app does not offer Google Sheets.
 */
export const GOOGLE_CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ??
  "670348662029-r8ebq33qgdj8pju676jtf7058pd96h32.apps.googleusercontent.com";
