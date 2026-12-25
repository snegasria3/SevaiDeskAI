import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { api } from "../src/api";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("shows an actionable failure without exposing server errors", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response("sensitive", { status: 500 })),
  );
  render(<App />);
  await screen.findByRole("alert");
  await userEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("alert").textContent).toContain("Reload");
  expect(document.body.textContent).not.toContain("sensitive");
});
it("loads more bilingual guidance entries", async () => {
  vi.stubGlobal("fetch", async (path: string) =>
    Response.json(
      path.endsWith("jobs")
        ? []
        : Array.from({ length: 4 }, (_, i) => ({
            id: String(i),
            name: { ta: "சேவை " + i, en: "Service " + i },
            support_level: "guidance_only",
          })),
    ),
  );
  render(<App />);
  await screen.findByText("சேவை 0");
  expect(screen.queryByText("சேவை 3")).toBeNull();
  await userEvent.click(screen.getByText("அனைத்தும்"));
  await userEvent.click(screen.getByText("English"));
  expect(screen.getByText("Service 3")).toBeTruthy();
});
it("keeps session requests on the API origin", async () => {
  const fetcher = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetcher);
  await api("jobs");
  expect(fetcher).toHaveBeenCalledWith(
    "/api/jobs",
    expect.objectContaining({ credentials: "same-origin" }),
  );
});
