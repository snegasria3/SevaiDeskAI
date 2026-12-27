import type { BrowserContext, Page } from "@playwright/test";

const KEY = Buffer.alloc(32, 7).toString("base64");
export const PROFILE = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Practice Operator",
  centre: "Practice Centre",
  vault_key: KEY,
};

/** An invented online account. `state.in` says whether the session is good. */
export async function online(context: BrowserContext, signedIn = true) {
  const state = { in: signedIn, calls: [] as string[] };
  await context.route("**/api/auth/**", (r) => {
    const call = new URL(r.request().url()).pathname.split("/").pop()!;
    state.calls.push(call);
    if (call === "options")
      return r.fulfill({ json: { accounts: "cloud", google: true } });
    if (call === "signin") {
      const good = r.request().postDataJSON().password === "practice words 42";
      if (!good)
        return r.fulfill({
          status: 401,
          json: { detail: { code: "bad_login" } },
        });
      state.in = true;
    }
    if (call === "session" && !state.in)
      return r.fulfill({
        status: 401,
        json: { detail: { code: "signed_out" } },
      });
    if (call === "signout" || call === "delete") state.in = false;
    if (call === "session") return r.fulfill({ json: PROFILE });
    if (call === "signup") return r.fulfill({ json: { signed_in: false } });
    return r.fulfill({ json: { signed_in: true } });
  });
  return state;
}

/** Accounts on the computer, as when no account service is set up. */
export async function deviceOnly(page: Page) {
  await page.context().unroute("**/api/auth/**");
}
