import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { toast } from "sonner";
import ContentManager from "@/pages/admin/ContentManager";
import { MediaLibrary, UsersPage } from "@/pages/admin/AdminScreens";
import PagesList from "@/pages/admin/PagesList";
import { ConfirmButton, AdminErrorBanner } from "@/pages/admin/AdminUI";
import { AdminSwitch } from "@/components/admin/controls";
import { createTestQueryClient, renderWithProviders } from "./test-utils";

const mocks = vi.hoisted(() => ({
  apiGet: vi.fn(),
  apiDelete: vi.fn(),
  apiPatch: vi.fn(),
  apiPut: vi.fn(),
  apiPost: vi.fn(),
  failContent: false,
  contentPage: 0,
  sameIdUpdate: false,
}));

vi.mock("@/lib/api/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
  return {
    ...actual,
    apiGet: mocks.apiGet,
    apiDelete: mocks.apiDelete,
    apiPatch: mocks.apiPatch,
    apiPut: mocks.apiPut,
    apiPost: mocks.apiPost,
  };
});

function contentRows() {
  return [
    { id: "p1", title: "Published post", status: "published", cover_url: "" },
    { id: "d1", title: "Draft post", status: "draft", cover_url: "" },
  ];
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.failContent = false;
  mocks.contentPage = 0;
  mocks.sameIdUpdate = false;
  mocks.apiDelete.mockResolvedValue({ ok: true });
  mocks.apiPatch.mockResolvedValue({ ok: true });
  mocks.apiPost.mockResolvedValue({ ok: true });
  mocks.apiGet.mockImplementation((url: string) => {
    if (url.includes("/admin/content/posts")) {
      if (mocks.failContent) return Promise.reject(new Error("network down"));
      const params = new URL(url, "http://localhost").searchParams;
      const offset = Number(params.get("offset") ?? 0);
      if (params.get("status") === "draft") return Promise.resolve({ items: [contentRows()[1]], total: 1 });
      if (params.get("status") === "published") return Promise.resolve({ items: [contentRows()[0]], total: 1 });
      if (offset < 50 && mocks.contentPage === 0) {
        return Promise.resolve({ items: [contentRows()[0]], total: 2 });
      }
      if (mocks.sameIdUpdate) {
        return Promise.resolve({ items: [{ ...contentRows()[0], status: "draft" }], total: 2 });
      }
      return Promise.resolve({ items: [contentRows()[1]], total: 2 });
    }
    if (url.includes("/admin/media")) {
      return Promise.resolve({
        items: [{ id: "a1", filename: "cover.png", url: "/api/media-files/a1", kind: "image", size_bytes: 100 }],
        total: 1,
        folders: [],
      });
    }
    if (url.includes("/admin/users")) {
      return Promise.resolve({
        items: [{ id: "u1", name: "Rafli", email: "rafli@its.ac.id", role: "viewer", active: true }],
        total: 1,
      });
    }
    if (url.includes("/admin/pages/p1")) {
      return Promise.resolve({
        id: "p1",
        slug: "about",
        title: "About",
        status: "draft",
        blocks: [{ id: "b1", type: "rich_text", hidden: false, props: { title: "Hello" } }],
      });
    }
    if (url.includes("/admin/pages")) {
      return Promise.resolve({ items: [{ id: "p1", slug: "about", title: "About" }], total: 1 });
    }
    return Promise.resolve({});
  });
});

function renderContentManager(queryClient = createTestQueryClient()) {
  return renderWithProviders(
    <Routes>
      <Route path="/admin/content/:resource" element={<ContentManager />} />
    </Routes>,
    { route: "/admin/content/posts", queryClient }
  );
}

function openContentAction(id: string) {
  fireEvent.click(screen.getByTestId(`content-actions-${id}`));
  return screen.getByTestId(`content-toggle-publish-${id}`);
}

describe("admin UX/a11y audit fixes", () => {
  it.each(["posts", "publications"])("preserves native CSV export for %s after action consolidation", async (resource) => {
    mocks.apiGet.mockResolvedValue({ items: [], total: 0 });
    renderWithProviders(
      <Routes><Route path="/admin/content/:resource" element={<ContentManager />} /></Routes>,
      { route: `/admin/content/${resource}` },
    );
    if (resource === "publications") fireEvent.click(screen.getByTestId("publications-more-actions"));
    const link = await screen.findByTestId("content-export-button");
    expect(link.tagName).toBe("A");
    expect(link).toHaveAttribute("href", `/api/admin/content/${resource}/export/csv`);
    expect(link).not.toHaveAttribute("download");
  });

  it("shows an alert + retry on fetch error and never shows the empty state", async () => {
    mocks.failContent = true;
    renderContentManager();

    const alert = await screen.findByTestId("content-list-error");
    expect(alert).toHaveAttribute("role", "alert");
    expect(screen.queryByText(/No .* found|No data|Nothing/)).toBeNull();

    mocks.failContent = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByTestId("content-row-p1")).toBeInTheDocument());
  });

  it("clears bulk selection when the status tab changes so a hidden row cannot be deleted", async () => {
    mocks.contentPage = 0;
    renderContentManager();
    await screen.findByTestId("content-row-p1");

    fireEvent.click(screen.getByTestId("content-select-p1"));
    expect(screen.getByTestId("content-bulk-bar")).toHaveTextContent("1 selected");

    fireEvent.click(screen.getByTestId("content-tab-draft"));
    expect(screen.queryByTestId("content-bulk-bar")).toBeNull();
    expect(screen.queryByTestId("bulk-delete-button")).toBeNull();
    expect(screen.queryByTestId("content-row-p1")).toBeNull();
    expect(mocks.apiDelete).not.toHaveBeenCalled();
  });

  it("offers an explicit clear-filters action with a visible result count", async () => {
    renderContentManager();
    await screen.findByTestId("content-row-p1");

    fireEvent.click(screen.getByTestId("content-tab-draft"));
    fireEvent.change(screen.getByTestId("content-search-input"), { target: { value: "draft" } });
    await waitFor(() => expect(screen.getByTestId("content-search-input")).toHaveValue("draft"));

    fireEvent.click(await screen.findByTestId("content-clear-filters"));
    expect(screen.getByTestId("content-search-input")).toHaveValue("");
    expect(screen.getByTestId("content-tab-all")).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 2");
    await waitFor(() => expect(screen.getByTestId("content-row-p1")).toBeInTheDocument());
  });

  it("loads more content pages with a default-English X of Y count", async () => {
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    expect(screen.getByText("1 of 2")).toBeInTheDocument();

    mocks.contentPage = 1;
    fireEvent.click(screen.getByTestId("load-more-content"));
    await waitFor(() => expect(screen.getByTestId("content-row-d1")).toBeInTheDocument());
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    expect(screen.queryByTestId("load-more-content")).toBeNull();
  });

  it("requests draft results from the server instead of scanning unfiltered pages", async () => {
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-tab-draft"));

    await waitFor(() => expect(screen.getByTestId("content-row-d1")).toBeInTheDocument());
    expect(screen.queryByTestId("content-row-p1")).toBeNull();
    expect(screen.getByTestId("content-tab-draft")).toHaveTextContent("Draft (1)");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 1");
    expect(screen.queryByTestId("load-more-content")).toBeNull();
    expect(mocks.apiGet.mock.calls.some(([url]) => {
      const params = new URL(String(url), "http://localhost").searchParams;
      return params.get("status") === "draft" && params.get("offset") === "0";
    })).toBe(true);
  });

  it("replaces an accumulated row when a later refetch returns its updated version", async () => {
    mocks.sameIdUpdate = true;
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("load-more-content"));

    await waitFor(() => expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Draft"));
    expect(screen.getAllByTestId("content-row-p1")).toHaveLength(1);
  });

  it("hides a row in place without wiping accumulated rows or refetching the list", async () => {
    mocks.apiPut.mockResolvedValue({ ...contentRows()[0], status: "draft" });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("load-more-content"));
    await screen.findByTestId("content-row-d1");
    const listGetsBefore = mocks.apiGet.mock.calls.filter(([url]) => String(url).includes("/admin/content/posts")).length;

    fireEvent.click(openContentAction("p1"));
    expect(openContentAction("p1")).toHaveAttribute("aria-disabled", "true");
    await waitFor(() => expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Draft"));

    expect(screen.getByTestId("content-toggle-publish-p1")).toHaveTextContent("Publish");
    expect(screen.getByTestId("content-row-d1")).toBeInTheDocument();
    const listGetsAfter = mocks.apiGet.mock.calls.filter(([url]) => String(url).includes("/admin/content/posts")).length;
    expect(listGetsAfter).toBe(listGetsBefore);
  });

  it("shows the server total only on the active filter and announces the loaded result count", async () => {
    mocks.apiGet.mockResolvedValue({ items: [contentRows()[0]], total: 125 });
    renderContentManager();
    await screen.findByTestId("content-row-p1");

    expect(screen.getByTestId("content-tab-all")).toHaveTextContent("All (125)");
    expect(screen.getByTestId("content-tab-published")).toHaveTextContent(/^Published$/);
    expect(screen.getByTestId("content-tab-draft")).toHaveTextContent(/^Draft$/);
    expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 125");
    expect(screen.getByTestId("content-count")).toHaveAttribute("role", "status");
    expect(screen.getByTestId("content-count")).toHaveAttribute("aria-atomic", "true");
  });

  it("keeps the result status region mounted while initial and filtered results load", async () => {
    let resolveAll!: (value: unknown) => void;
    let resolveDraft!: (value: unknown) => void;
    mocks.apiGet.mockImplementation((url: string) => {
      if (!url.startsWith("/admin/content/posts?")) return Promise.resolve({});
      return new URL(url, "http://localhost").searchParams.get("status") === "draft"
        ? new Promise((resolve) => { resolveDraft = resolve; })
        : new Promise((resolve) => { resolveAll = resolve; });
    });
    renderContentManager();
    const status = screen.getByTestId("content-count");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toBeEmptyDOMElement();
    expect(status).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("load-more-content")).toBeNull();

    await act(async () => resolveAll({ items: [contentRows()[0]], total: 1 }));
    expect(screen.getByTestId("content-count")).toBe(status);
    await waitFor(() => expect(status).toHaveTextContent("1 of 1"));
    fireEvent.click(screen.getByTestId("content-tab-draft"));
    expect(screen.getByTestId("content-count")).toBe(status);
    expect(status).toBeEmptyDOMElement();

    await act(async () => resolveDraft({ items: [contentRows()[1]], total: 1 }));
    expect(screen.getByTestId("content-count")).toBe(status);
    await waitFor(() => expect(status).toHaveTextContent("1 of 1"));
    expect(status).toHaveAttribute("aria-busy", "false");
  });

  it("shows an unknown total honestly and continues past a full page", async () => {
    mocks.apiGet.mockImplementation(async (url: string) => {
      if (!url.startsWith("/admin/content/posts?")) return {};
      const offset = Number(new URL(url, "http://localhost").searchParams.get("offset"));
      return { items: Array.from({ length: offset === 0 ? 50 : 1 }, (_, index) => ({ id: `unknown-${offset + index}`, title: `Item ${offset + index}`, status: "draft" })) };
    });
    renderContentManager();
    await screen.findByTestId("content-row-unknown-49");
    expect(screen.getByTestId("content-tab-all")).toHaveTextContent(/^All$/);
    expect(screen.getByTestId("content-count")).toHaveTextContent("Items loaded: 50");
    fireEvent.click(screen.getByTestId("load-more-content"));
    await screen.findByTestId("content-row-unknown-50");
    expect(screen.getByTestId("content-count")).toHaveTextContent("Items loaded: 51");
    expect(screen.queryByTestId("load-more-content")).toBeNull();
  });

  it("retains the last reported server total when later pages omit it", async () => {
    mocks.apiGet.mockImplementation(async (url: string) => {
      if (!url.startsWith("/admin/content/posts?")) return {};
      const offset = Number(new URL(url, "http://localhost").searchParams.get("offset"));
      const items = Array.from({ length: offset === 100 ? 25 : 50 }, (_, index) => ({ id: `partial-${offset + index}`, title: `Item ${offset + index}`, status: "draft" }));
      return offset === 0 ? { items, total: 125 } : { items };
    });
    renderContentManager();
    const count = screen.getByTestId("content-count");
    await waitFor(() => expect(count).toHaveTextContent("50 of 125"));
    expect(screen.getByTestId("content-row-partial-49")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("load-more-content"));
    await waitFor(() => expect(count).toHaveTextContent("100 of 125"));
    expect(screen.getByTestId("content-row-partial-99")).toBeInTheDocument();
    expect(screen.getByTestId("content-tab-all")).toHaveTextContent("All (125)");
    fireEvent.click(screen.getByTestId("load-more-content"));
    await waitFor(() => expect(count).toHaveTextContent("125 of 125"));
    expect(screen.getByTestId("content-row-partial-124")).toBeInTheDocument();
    expect(screen.queryByTestId("load-more-content")).toBeNull();
  });

  it("shows the live status beside a saved draft and hides the live version instead of publishing the draft", async () => {
    const staged = { ...contentRows()[0], status: "draft", live_status: "published", has_draft: true };
    mocks.apiGet.mockResolvedValue({ items: [staged], total: 1 });
    mocks.apiPut.mockResolvedValue({ ...staged, live_status: "draft", has_draft: false });
    renderContentManager();
    await screen.findByTestId("content-row-p1");

    expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Published");
    expect(screen.getByTestId("content-draft-p1")).toHaveTextContent("Draft saved");
    openContentAction("p1");
    expect(screen.getByTestId("content-toggle-publish-p1")).toHaveTextContent("Hide");
    fireEvent.click(screen.getByTestId("content-toggle-publish-p1"));

    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalledWith("/admin/content/posts/p1", { status: "draft" }));
    await waitFor(() => expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Draft"));
    expect(screen.queryByTestId("content-draft-p1")).toBeNull();
  });

  it("restarts at the first page when filtering a list that has already loaded more", async () => {
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("load-more-content"));
    await screen.findByTestId("content-row-d1");
    fireEvent.click(screen.getByTestId("content-select-p1"));
    mocks.apiGet.mockClear();

    fireEvent.click(screen.getByTestId("content-tab-draft"));
    await waitFor(() => expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 1"));
    expect(screen.queryByTestId("content-row-p1")).toBeNull();
    expect(screen.queryByTestId("content-bulk-bar")).toBeNull();
    const requests = mocks.apiGet.mock.calls.map(([url]) => new URL(String(url), "http://localhost").searchParams);
    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((params) => params.get("status") === "draft" && params.get("offset") === "0")).toBe(true);
  });

  it("restores live and draft metadata on failure without changing an existing detail cache", async () => {
    const staged = { ...contentRows()[0], status: "draft", live_status: "published", has_draft: true };
    const detail = { ...staged, body: "Kept detail content" };
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["admin", "content", "posts", "p1"], detail);
    mocks.apiGet.mockResolvedValue({ items: [staged], total: 1 });
    let reject!: (reason: Error) => void;
    mocks.apiPut.mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
    renderContentManager(queryClient);
    await screen.findByTestId("content-row-p1");
    fireEvent.click(openContentAction("p1"));
    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Draft"));

    reject(new Error("save failed"));
    await waitFor(() => expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Published"));
    openContentAction("p1");
    expect(screen.getByTestId("content-toggle-publish-p1")).toBeEnabled();
    expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Published");
    expect(screen.getByTestId("content-draft-p1")).toHaveTextContent("Draft saved");
    expect(queryClient.getQueryData(["admin", "content", "posts", "p1"])).toEqual(detail);
  });

  it("restores each list cache's own snapshot when the same row has different cached metadata", async () => {
    const activeRow = { ...contentRows()[0], live_status: "published", has_draft: false };
    const cachedRow = { ...activeRow, title: "Older filter title", has_draft: true, status: "draft" };
    const activeKey = ["admin", "content", "posts", "list", "", "all"];
    const cachedKey = ["admin", "content", "posts", "list", "", "published"];
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(activeKey, { pages: [{ items: [activeRow], total: 1 }], pageParams: [0] });
    const cached = { pages: [{ items: [cachedRow], total: 1 }], pageParams: [0] };
    queryClient.setQueryData(cachedKey, cached);
    mocks.apiGet.mockResolvedValue({ items: [activeRow], total: 1 });
    mocks.apiPut.mockRejectedValueOnce(new Error("save failed"));
    renderContentManager(queryClient);
    await screen.findByTestId("content-row-p1");
    fireEvent.click(openContentAction("p1"));
    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalled());
    openContentAction("p1");
    expect(screen.getByTestId("content-toggle-publish-p1")).toBeEnabled();
    expect(queryClient.getQueryData(cachedKey)).toEqual(cached);
    expect(queryClient.getQueryData(activeKey)).toEqual({ pages: [{ items: [activeRow], total: 1 }], pageParams: [0] });
  });

  it("keeps loaded rows after a next-page failure and retries the failed offset", async () => {
    let failNext = true;
    mocks.apiGet.mockImplementation(async (url: string) => {
      const offset = Number(new URL(url, "http://localhost").searchParams.get("offset"));
      if (offset === 0) return { items: [contentRows()[0]], total: 2 };
      if (failNext) throw new Error("next page failed");
      return { items: [contentRows()[1]], total: 2 };
    });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("load-more-content"));
    const error = await screen.findByTestId("content-list-error");
    expect(screen.getByTestId("content-row-p1")).toBeInTheDocument();
    expect(screen.queryByTestId("content-empty")).toBeNull();

    failNext = false;
    fireEvent.click(within(error).getByRole("button", { name: "Retry" }));
    await screen.findByTestId("content-row-d1");
    expect(screen.getByTestId("content-row-p1")).toBeInTheDocument();
    expect(screen.getByTestId("content-count")).toHaveTextContent("2 of 2");
    const offsets = mocks.apiGet.mock.calls.filter(([url]) => String(url).startsWith("/admin/content/posts?")).map(([url]) => new URL(String(url), "http://localhost").searchParams.get("offset"));
    expect(offsets).toEqual(["0", "50", "50"]);
  });

  it("finds a saved draft beyond the first 50 rows and combines status with a debounced search", async () => {
    const rows = [
      ...Array.from({ length: 50 }, (_, index) => ({ id: `live-${index}`, title: `Live ${index}`, status: "published", live_status: "published", has_draft: false })),
      { id: "staged", title: "Saved candidate", status: "draft", live_status: "published", has_draft: true },
    ];
    mocks.apiGet.mockImplementation(async (url: string) => {
      const params = new URL(url, "http://localhost").searchParams;
      const status = params.get("status");
      const matching = rows.filter((row) => (!status || (status === "draft" ? row.has_draft : row.live_status === status)) && row.title.toLowerCase().includes(params.get("q")?.toLowerCase() ?? ""));
      const offset = Number(params.get("offset"));
      return { items: matching.slice(offset, offset + 50), total: matching.length };
    });
    renderContentManager();
    await screen.findByTestId("content-row-live-49");
    expect(screen.getByTestId("content-tab-all")).toHaveTextContent("All (51)");
    expect(screen.queryByTestId("content-row-staged")).toBeNull();

    fireEvent.click(screen.getByTestId("content-tab-draft"));
    await screen.findByTestId("content-row-staged");
    expect(screen.getByTestId("content-status-staged")).toHaveTextContent("Published");
    expect(screen.getByTestId("content-draft-staged")).toHaveTextContent("Draft saved");
    fireEvent.change(screen.getByTestId("content-search-input"), { target: { value: "Saved candidate" } });
    await waitFor(() => expect(mocks.apiGet.mock.calls.some(([url]) => {
      const params = new URL(String(url), "http://localhost").searchParams;
      return params.get("q") === "Saved candidate" && params.get("status") === "draft" && params.get("offset") === "0";
    })).toBe(true));
    expect(screen.queryByTestId("content-row-live-0")).toBeNull();
    await waitFor(() => expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 1"));
  });

  it("ignores a slow draft response after the user switches to published results", async () => {
    let resolveDraft!: (value: unknown) => void;
    mocks.apiGet.mockImplementation((url: string) => {
      const status = new URL(url, "http://localhost").searchParams.get("status");
      return status === "draft"
        ? new Promise((resolve) => { resolveDraft = resolve; })
        : Promise.resolve({ items: [contentRows()[0]], total: 1 });
    });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-tab-draft"));
    fireEvent.click(screen.getByTestId("content-tab-published"));
    await screen.findByTestId("content-row-p1");

    await act(async () => resolveDraft({ items: [contentRows()[1]], total: 1 }));
    expect(screen.getByTestId("content-row-p1")).toBeInTheDocument();
    expect(screen.queryByTestId("content-row-d1")).toBeNull();
    expect(screen.getByTestId("content-tab-published")).toHaveTextContent("Published (1)");
    expect(screen.getByTestId("content-tab-draft")).toHaveTextContent(/^Draft$/);
  });

  it("refreshes a filtered list and its total after a successful status change", async () => {
    let published = true;
    mocks.apiGet.mockImplementation(async (url: string) => {
      const filtered = new URL(url, "http://localhost").searchParams.get("status") === "published";
      return { items: filtered && !published ? [] : [{ ...contentRows()[0], status: published ? "published" : "draft", live_status: published ? "published" : "draft" }], total: filtered && !published ? 0 : 1 };
    });
    mocks.apiPut.mockImplementation(async () => {
      published = false;
      return { ...contentRows()[0], status: "draft", live_status: "draft", has_draft: false };
    });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-tab-published"));
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-select-p1"));
    fireEvent.click(openContentAction("p1"));

    await waitFor(() => expect(screen.getByTestId("content-tab-published")).toHaveTextContent("Published (0)"));
    expect(screen.queryByTestId("content-row-p1")).toBeNull();
    expect(screen.getByTestId("content-count")).toHaveTextContent("0 of 0");
    expect(screen.getByTestId("content-empty")).toHaveTextContent("No items match this filter.");
    expect(screen.queryByTestId("content-bulk-bar")).toBeNull();
  });

  it("never sends a hidden selected row in a later bulk action", async () => {
    let rows = [contentRows()[0], { ...contentRows()[1], status: "published" }];
    mocks.apiGet.mockImplementation(async (url: string) => url.startsWith("/admin/content/posts?") ? { items: rows, total: rows.length } : {});
    mocks.apiPut.mockImplementation(async () => {
      rows = rows.filter((row) => row.id !== "p1");
      return { ...contentRows()[0], status: "draft", live_status: "draft", has_draft: false };
    });
    mocks.apiPost.mockImplementation(async () => {
      rows = [];
      return { updated: 1, skipped: [] };
    });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-tab-published"));
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-select-p1"));
    fireEvent.click(screen.getByTestId("content-select-d1"));
    fireEvent.click(openContentAction("p1"));
    await waitFor(() => expect(screen.queryByTestId("content-row-p1")).toBeNull());
    expect(screen.getByTestId("content-bulk-bar")).toHaveTextContent("1 selected");
    fireEvent.click(screen.getByTestId("bulk-actions-menu"));
    fireEvent.click(screen.getByTestId("bulk-delete-button"));
    fireEvent.keyDown(await screen.findByTestId("bulk-delete-button-slide-thumb"), { key: "End" });
    await waitFor(() => expect(mocks.apiPost).toHaveBeenCalledWith("/admin/content/posts/bulk", { ids: ["d1"], action: "delete" }));
  });

  it("does not roll back a successful update to another row when one status request fails", async () => {
    const staged = { ...contentRows()[0], status: "draft", live_status: "published", has_draft: true };
    mocks.apiGet.mockResolvedValue({ items: [staged, contentRows()[1]], total: 2 });
    let rejectFirst!: (reason: Error) => void;
    mocks.apiPut.mockImplementation((url: string) => url.endsWith("/p1")
      ? new Promise((_resolve, reject) => { rejectFirst = reject; })
      : Promise.resolve({ ...contentRows()[1], status: "published", live_status: "published", has_draft: false }));
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(openContentAction("p1"));
    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalledTimes(1));
    fireEvent.click(openContentAction("d1"));
    await waitFor(() => expect(screen.getByTestId("content-status-d1")).toHaveTextContent("Published"));
    openContentAction("d1");
    expect(screen.getByTestId("content-toggle-publish-d1")).toHaveTextContent("Hide");

    await act(async () => rejectFirst(new Error("first save failed")));
    openContentAction("p1");
    expect(screen.getByTestId("content-toggle-publish-p1")).toBeEnabled();
    expect(screen.getByTestId("content-status-p1")).toHaveTextContent("Published");
    expect(screen.getByTestId("content-draft-p1")).toHaveTextContent("Draft saved");
    expect(screen.getByTestId("content-status-d1")).toHaveTextContent("Published");
  });

  it("refreshes filtered totals when another row mutation cancels a successful update's refresh and then fails", async () => {
    const first = { ...contentRows()[0], live_status: "published", has_draft: false };
    const second = { ...contentRows()[1], status: "published", live_status: "published", has_draft: false };
    let firstHidden = false;
    let filteredGets = 0;
    let resolveOldRefresh!: (value: unknown) => void;
    mocks.apiGet.mockImplementation((url: string) => {
      if (!url.startsWith("/admin/content/posts?")) return Promise.resolve({});
      if (new URL(url, "http://localhost").searchParams.get("status") === "published") {
        filteredGets++;
        if (filteredGets === 2) return new Promise((resolve) => { resolveOldRefresh = resolve; });
        return Promise.resolve({ items: firstHidden ? [second] : [first, second], total: firstHidden ? 1 : 2 });
      }
      return Promise.resolve({ items: [first, second], total: 2 });
    });
    mocks.apiPut.mockImplementation((url: string) => {
      if (url.endsWith("/d1")) return Promise.reject(new Error("second update failed"));
      firstHidden = true;
      return Promise.resolve({ ...first, status: "draft", live_status: "draft" });
    });
    renderContentManager();
    await screen.findByTestId("content-row-p1");
    fireEvent.click(screen.getByTestId("content-tab-published"));
    await screen.findByTestId("content-row-p1");
    fireEvent.click(openContentAction("p1"));
    await waitFor(() => expect(resolveOldRefresh).toBeTypeOf("function"));
    fireEvent.click(openContentAction("d1"));
    await waitFor(() => expect(mocks.apiPut).toHaveBeenCalledTimes(2));
    openContentAction("d1");
    expect(screen.getByTestId("content-toggle-publish-d1")).toBeEnabled();

    await act(async () => resolveOldRefresh({ items: [second], total: 1 }));
    await waitFor(() => expect(screen.getByTestId("content-tab-published")).toHaveTextContent("Published (1)"));
    expect(screen.queryByTestId("content-row-p1")).toBeNull();
    expect(screen.getByTestId("content-status-d1")).toHaveTextContent("Published");
    expect(screen.getByTestId("content-count")).toHaveTextContent("1 of 1");
  });

  it("ConfirmButton is a real dialog: Escape cancels and double submit is guarded", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <ConfirmButton label="Delete" confirmLabel="Delete it" question="Are you sure?" onConfirm={onConfirm} testId="probe" />
    );

    fireEvent.click(screen.getByTestId("probe"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(document.activeElement).toBe(screen.getByTestId("probe-cancel"));

    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("probe"));
    const accept = screen.getByTestId("probe-confirm");
    fireEvent.click(accept);
    fireEvent.click(accept);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("renders a generic error banner as an alert with a retry action", () => {
    const onRetry = vi.fn();
    renderWithProviders(<AdminErrorBanner message="Gagal memuat" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Gagal memuat");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("associates the AdminSwitch label with its control when an id is provided", () => {
    renderWithProviders(
      <AdminSwitch label="Publish now" checked={false} onCheckedChange={() => {}} id="publish-switch" />
    );
    const control = screen.getByLabelText("Publish now");
    expect(control).toHaveAttribute("id", "publish-switch");
    expect(control).toHaveAttribute("aria-checked", "false");
  });

  it("asks for confirmation before a user access change", async () => {
    renderWithProviders(<UsersPage />);
    await screen.findByTestId("user-row-u1");

    fireEvent.click(screen.getByTestId("users-actions-u1"));
    fireEvent.click(await screen.findByTestId("user-toggle-u1"));
    expect(screen.getByTestId("confirm-dialog")).toHaveAttribute("role", "dialog");
    expect(screen.getByTestId("confirm-accept")).toBeInTheDocument();
    expect(mocks.apiPatch).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId("confirm-cancel"));
    expect(screen.queryByTestId("confirm-dialog")).toBeNull();

    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId("users-actions-u1"));
    fireEvent.click(await screen.findByTestId("user-toggle-u1"));
    fireEvent.click(screen.getByTestId("confirm-accept"));
    await waitFor(() => expect(mocks.apiPatch).toHaveBeenCalledWith("/admin/users/u1", { active: false }));
  });

  it("reports clipboard rejection instead of claiming success", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const errSpy = vi.spyOn(toast, "error").mockImplementation(() => "" as never);
    const okSpy = vi.spyOn(toast, "success").mockImplementation(() => "" as never);

    renderWithProviders(<MediaLibrary />);
    fireEvent.click(await screen.findByTestId("media-actions-a1"));
    const copy = await screen.findByTestId("media-copy-a1");
    expect(screen.getByTestId("media-actions-a1")).toHaveAccessibleName("Actions for cover.png");
    expect(copy).toHaveAccessibleName("Copy link");
    fireEvent.click(copy);

    await waitFor(() => expect(errSpy).toHaveBeenCalledWith("Could not copy the link."));
    expect(okSpy).not.toHaveBeenCalled();
    errSpy.mockRestore();
    okSpy.mockRestore();
  });

  it("paginates the users list with a default-English X of Y count", async () => {
    mocks.apiGet.mockImplementation((url: string) => {
      if (url.includes("/admin/users")) {
        const items = Array.from({ length: 51 }, (_, i) => ({
          id: `u${i}`,
          name: `User ${i}`,
          email: `u${i}@its.ac.id`,
          role: "viewer",
          active: true,
        }));
        return Promise.resolve({ items, total: items.length });
      }
      return Promise.resolve({});
    });

    renderWithProviders(<UsersPage />);
    await screen.findByTestId("user-row-u49");
    expect(screen.getByText("50 of 51")).toBeInTheDocument();
    expect(screen.queryByTestId("user-row-u50")).toBeNull();

    fireEvent.click(screen.getByTestId("load-more-users"));
    await screen.findByTestId("user-row-u50");
    expect(screen.getByText("51 of 51")).toBeInTheDocument();
    expect(screen.queryByTestId("load-more-users")).toBeNull();
  });

  it("shows inline pages-json-error for invalid widget properties JSON", async () => {
    renderWithProviders(<PagesList />);
    fireEvent.click(await screen.findByTestId("page-card-about"));
    await screen.findByTestId("page-builder-about");

    fireEvent.click(screen.getByTestId("block-edit-b1"));
    fireEvent.change(screen.getByLabelText("Widget properties JSON"), { target: { value: "{ broken" } });
    expect(screen.getByTestId("pages-json-error")).toHaveAttribute("role", "alert");
    expect(screen.getByTestId("block-props-save-b1")).toBeDisabled();
  });
});
