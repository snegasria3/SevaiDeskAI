import {
  APP_ORIGINS,
  dropFiles,
  keepFile,
  recall,
  remember,
  type FromApp,
  type Person,
} from "./store";

void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

const isApp = (url: string | undefined) => {
  if (!url) return false;
  const u = new URL(url);
  return APP_ORIGINS.includes(u.origin) && !u.pathname.startsWith("/practice/");
};

async function fromApp(
  m: FromApp,
  origin: string,
  tab: chrome.tabs.Tab,
): Promise<unknown> {
  switch (m.op) {
    case "hello":
      return { version: chrome.runtime.getManifest().version };
    case "sync": {
      const link = await recall("link");
      const sameOperator = link?.operator.id === m.link.operator.id;
      const old = sameOperator ? ((await recall("people")) ?? {}) : {};
      const people: Record<string, Person> = Object.fromEntries(
        m.people.map((p) => [p.id, p]),
      );
      // Work done in the panel wins until the web app says it has saved it.
      for (const p of Object.values(old))
        if (p.dirty && !m.saved.includes(`${p.id}@${p.at}`)) people[p.id] = p;
      if (!sameOperator) await chrome.storage.session.clear();
      await remember({ link: { ...m.link, origin }, people });
      await dropFiles((id) => id in people);
      const held = Object.keys(await chrome.storage.session.get(null));
      return {
        changed: Object.values(people).filter((p) => p.dirty),
        files: held.filter((k) => k.startsWith("file/")).map((k) => k.slice(5)),
      };
    }
    case "file":
      return { kept: await keepFile(m.person, m.file, m.data) };
    case "choose":
      return remember({ chosen: m.person });
    case "open": {
      await remember({ chosen: m.person });
      const { protocol } = new URL(m.url);
      if (protocol === "https:" || protocol === "http:") {
        const made = await chrome.tabs.create({
          url: m.url,
          windowId: tab.windowId,
        });
        if (made.id)
          await remember({
            auto: { person: m.person, tab: made.id, at: Date.now() },
          });
      }
      return {};
    }
    case "out":
      return chrome.storage.session.clear();
  }
}

// One message at a time, so two of them never overwrite each other's change.
let line: Promise<unknown> = Promise.resolve();
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (m?.to !== "background") return;
  if (
    m.type === "app" &&
    sender.tab &&
    sender.frameId === 0 &&
    isApp(sender.url)
  ) {
    const origin = new URL(sender.url!).origin;
    const { tab } = sender;
    // The browser allows this only in the same moment as the operator's press.
    if (m.body?.op === "panel") {
      chrome.sidePanel.open({ windowId: tab.windowId }).then(
        () => reply({ open: true }),
        () => reply({ open: false }),
      );
      return true;
    }
    line = line
      .then(() => fromApp(m.body, origin, tab))
      .then(
        (r) => reply(r ?? {}),
        () => reply(null),
      );
    return true;
  }
  // Pages of the extension have its own address. Scripts inside portals do not.
  if (
    m.type === "change" &&
    sender.url?.startsWith(chrome.runtime.getURL(""))
  ) {
    line = line
      .then(async () => {
        const people = (await recall("people")) ?? {};
        const p = m.person as Person;
        people[p.id] = { ...p, at: Date.now(), dirty: true };
        await remember({ people });
        await tellApp();
      })
      .then(
        () => reply(true),
        () => reply(false),
      );
    return true;
  }
});

async function appTabs() {
  const tabs = await chrome.tabs.query({
    url: [
      "https://sevaidesk-ai.vercel.app/*",
      "http://localhost/*",
      "http://127.0.0.1/*",
    ],
  });
  return tabs.filter((t) => isApp(t.url));
}
async function tellApp() {
  for (const t of await appTabs())
    void chrome.tabs
      .sendMessage(t.id!, { type: "changed" })
      .catch(() => undefined);
}

// Pages that were open before the extension came need the bridge too.
chrome.runtime.onInstalled.addListener(async () => {
  for (const t of await appTabs())
    void chrome.scripting
      .executeScript({ target: { tabId: t.id! }, files: ["bridge.js"] })
      .catch(() => undefined);
});

chrome.commands.onCommand.addListener((command) => {
  if (command === "fill")
    void chrome.runtime
      .sendMessage({ to: "panel", type: "fill" })
      .catch(() => undefined);
});
