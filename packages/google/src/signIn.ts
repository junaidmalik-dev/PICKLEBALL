/** Google's browser sign-in. The access token is held in memory only and lasts about an hour. */

/** Lets the app reach only the files it created itself. */
const SCOPE = "https://www.googleapis.com/auth/drive.file";
const SCRIPT = "https://accounts.google.com/gsi/client";
/** A token this close to its end is not worth starting a sync with. */
const MARGIN_MS = 60_000;

export type SignInProblem = "script" | "blocked" | "closed" | "denied" | "failed";
export class SignInError extends Error {
  override name = "SignInError";
  constructor(
    readonly problem: SignInProblem,
    detail = "",
  ) {
    super(`${problem} ${detail}`.trim());
  }
}

interface TokenResponse {
  access_token?: string;
  expires_in?: number | string;
  scope?: string;
  error?: string;
}
interface TokenClient {
  requestAccessToken: () => void;
}
interface GoogleOauth {
  initTokenClient: (config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback: (error: { type?: string }) => void;
  }) => TokenClient;
  revoke: (token: string, done: (result?: { successful?: boolean }) => void) => void;
}
const oauth = () =>
  (globalThis as { google?: { accounts?: { oauth2?: GoogleOauth } } }).google?.accounts?.oauth2;

export class GoogleSignIn {
  private current: { value: string; expiresAt: number } | null = null;

  constructor(
    private clientId: string,
    private now: () => number = Date.now,
  ) {}

  /** Loads Google's script. Call it before the button is tapped, so the pop-up counts as wanted. */
  load(): Promise<void> {
    if (oauth()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT;
      script.async = true;
      const fail = () => {
        script.remove();
        reject(new SignInError("script"));
      };
      script.onload = () => (oauth() ? resolve() : fail());
      script.onerror = fail;
      document.head.append(script);
    });
  }

  /** The token, if there is one that will last. */
  get token(): string | null {
    return this.current && this.current.expiresAt - MARGIN_MS > this.now() ? this.current.value : null;
  }

  /** Google no longer accepts the token. */
  forget() {
    this.current = null;
  }

  /** Opens Google's pop-up. It must run directly from a tap, or the browser blocks the pop-up. */
  request(): Promise<string> {
    return new Promise((resolve, reject) => {
      const google = oauth();
      if (!google) return reject(new SignInError("script"));
      google
        .initTokenClient({
          client_id: this.clientId,
          scope: SCOPE,
          callback: ({ access_token, expires_in, scope, error }) => {
            if (error === "access_denied") return reject(new SignInError("denied"));
            if (error || !access_token) return reject(new SignInError("failed", error));
            // People can sign in and still leave the permission unticked.
            if (!scope?.split(" ").includes(SCOPE)) return reject(new SignInError("denied"));
            this.current = {
              value: access_token,
              expiresAt: this.now() + Number(expires_in ?? 0) * 1000,
            };
            resolve(access_token);
          },
          error_callback: ({ type }) => {
            if (type === "popup_failed_to_open") return reject(new SignInError("blocked"));
            if (type === "popup_closed") return reject(new SignInError("closed"));
            reject(new SignInError("failed", type));
          },
        })
        .requestAccessToken();
    });
  }

  /** Withdraws the permission. Returns whether Google confirmed it. */
  revoke(): Promise<boolean> {
    const { token } = this;
    const google = oauth();
    this.forget();
    if (!token || !google) return Promise.resolve(false);
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 10_000);
      google.revoke(token, (result) => {
        clearTimeout(timer);
        resolve(result?.successful === true);
      });
    });
  }
}
