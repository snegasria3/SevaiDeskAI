/** Carries messages between the SevaiDesk web page and the extension. It decides nothing. */
const place = window as unknown as { sevaideskBridge?: () => boolean };
/** False once the extension was reloaded or removed while this page stayed open. */
const alive = () => {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
};
if (!place.sevaideskBridge?.()) {
  place.sevaideskBridge = alive;
  const post = (body: object) =>
    window.postMessage(
      { from: "sevaidesk-extension", ...body },
      location.origin,
    );
  const carry = async (e: MessageEvent) => {
    if (e.source !== window || e.data?.from !== "sevaidesk-app") return;
    // An old copy stays silent, so that only the new one answers.
    if (!alive()) return removeEventListener("message", carry);
    const { id, body } = e.data;
    try {
      const reply = await chrome.runtime.sendMessage({
        to: "background",
        type: "app",
        body,
      });
      post({ id, reply });
    } catch {
      if (alive()) post({ id, reply: null });
    }
  };
  addEventListener("message", carry);
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === "changed") post({ type: "changed" });
  });
  post({ type: "ready" });
}
