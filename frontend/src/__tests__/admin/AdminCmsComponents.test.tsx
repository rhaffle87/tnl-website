import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import { act, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient } from "@tanstack/react-query";
import { Routes, Route } from "react-router-dom";
import { toast } from "sonner";
import AdminLogin from "@/pages/admin/AdminLogin";
import ContentManager, { type Row } from "@/pages/admin/ContentManager";
import ContentEditor from "@/pages/admin/ContentEditor";
import { RegistrarPage, ThemePage, publishedEventQuota } from "@/pages/admin/AdminScreens";
import { renderWithProviders } from "./test-utils";
import * as api from "@/lib/api/api";
import type { AuthUser, LabEvent } from "@/lib/types/types";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";
import { LocaleContext, STRINGS } from "@/lib/i18n/i18n";

function openContentAction(id: string) {
  fireEvent.click(screen.getByTestId(`content-actions-${id}`));
  return screen.getByTestId(`content-toggle-publish-${id}`);
}

function openEditorAction(id: string) {
  const menu = screen.getByTestId("content-editor-more-actions");
  if (menu.getAttribute("aria-expanded") !== "true") fireEvent.click(menu);
  return screen.getByTestId(id);
}

vi.mock("@/lib/api/api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/api")>("@/lib/api/api");
  return {
    ...actual,
    apiGet: vi.fn().mockImplementation((url: string) => {
      if (url.includes("/auth/me")) {
        return Promise.resolve({
          id: "u-admin",
          name: "Super Admin",
          email: "admin@its.ac.id",
          role: "super_admin",
        });
      }
      if (url.includes("/admin/theme")) {
        return Promise.resolve({
          draft: {
            primary_color: "#223027",
            emerald_color: "#5D8A6B",
            obsidian_color: "#0C100E",
            accent_color: "#A8977B",
            accent_hover_color: "#C2B091",
            color_surface: "#FAF7F2",
            color_body: "#1E2521",
            color_tan_text: "#6E604B",
          },
          published: {
            primary_color: "#223027",
            emerald_color: "#5D8A6B",
            accent_color: "#A8977B",
          },
          contrast: [
            { label: "Body text on surface", ratio: 14.65, passes: true },
            { label: "Accent text on button", ratio: 6.43, passes: true },
          ],
        });
      }
      if (url.includes("/admin/registrations")) {
        return Promise.resolve({
          items: [
            {
              id: "reg-1",
              event_title: "Open House TNL 2026",
              email: "peserta@its.ac.id",
              nim: "5024211001",
              status: "attended",
              data: { "f_full-name": "Ahmad Dani" },
            },
          ],
          total: 1,
          counts: { pending: 0, accepted: 0, attended: 1 },
        });
      }
      if (url.includes("/admin/content/members")) {
        if (url === "/admin/content/members/m-1") return Promise.resolve({ id: "m-1", name: "Dr. Ir. Achmad Affandi, DEA.", role: "lecturer", position: "head", division: "BPH", status: "active", is_head: true, published: true, show_nim: false });
        return Promise.resolve({
          items: [
            {
              id: "m-1",
              name: "Dr. Ir. Achmad Affandi, DEA.",
              role: "lecturer",
              position: "head",
              division: "BPH",
              status: "active",
              is_head: true,
              published: true,
              show_nim: false,
            },
          ],
          total: 1,
        });
      }
      if (url.includes("/admin/content/events")) {
        if (url === "/admin/content/events/ev-1") return Promise.resolve({ id: "ev-1", title: "Cisco Packet Tracer Training", status: "published" });
        return Promise.resolve({
          items: [{ id: "ev-1", title: "Cisco Packet Tracer Training", status: "published" }],
          total: 1,
        });
      }
      if (url.includes("/admin/media")) {
        return Promise.resolve({ items: [], total: 0, assets: [] });
      }
      if (url.includes("/public/members")) {
        return Promise.resolve([]);
      }
      return Promise.resolve({});
    }),
    apiPost: vi.fn().mockResolvedValue({ ok: true, synced: 1 }),
    apiPut: vi.fn().mockResolvedValue({ id: "ev-1", status: "draft" }),
    apiPatch: vi.fn().mockResolvedValue({ id: "ev-1", status: "draft" }),
    apiDelete: vi.fn().mockResolvedValue({ ok: true }),
  };
});

describe("Admin CMS Components", () => {
  it("duplicates an event as a draft and opens its independent CMS editor", async () => {
    vi.mocked(api.apiPost).mockResolvedValueOnce({ id: "event-copy", status: "draft", slug: "training-copy" });
    renderWithProviders(<Routes>
      <Route path="/admin/content/:resource" element={<ContentManager />} />
      <Route path="/admin/content/events/event-copy" element={<div>Independent event draft editor</div>} />
    </Routes>, { route: "/admin/content/events" });
    await screen.findByTestId("content-row-ev-1");
    fireEvent.click(screen.getByTestId("content-actions-ev-1"));
    expect(screen.getByTestId("content-public-event-ev-1")).toHaveAttribute("href", "/activity/events/ev-1");
    fireEvent.click(screen.getByTestId("content-duplicate-ev-1"));
    expect(await screen.findByText("Independent event draft editor")).toBeInTheDocument();
    expect(api.apiPost).toHaveBeenCalledWith("/admin/content/events/ev-1/duplicate");
  });

  describe("event contextual actions", () => {
    const defaultGet = vi.mocked(api.apiGet).getMockImplementation()!;
    const clients: QueryClient[] = [];

    function mountActions({
      locale = "en",
      role = "super_admin",
      divisions = [],
      active = true,
      row = { id: "ev-1", title: "Cisco Packet Tracer Training", status: "published" },
      editor = false,
    }: {
      locale?: "en" | "id";
      role?: AuthUser["role"];
      divisions?: string[];
      active?: boolean;
      row?: Row;
      editor?: boolean;
    } = {}) {
      const client = new QueryClient({ defaultOptions: {
        queries: { retry: false },
        mutations: { retry: 3, retryDelay: 0 },
      } });
      clients.push(client);
      client.setQueryData(["auth", "me"], { id: "staff", role, divisions, active });
      vi.mocked(api.apiGet).mockImplementation((url) => {
        if (url === `/admin/content/events/${row.id}`) return Promise.resolve(row) as ReturnType<typeof api.apiGet>;
        if (url.startsWith("/admin/content/events?")) return Promise.resolve({ items: [row], total: 1 }) as ReturnType<typeof api.apiGet>;
        return defaultGet(url);
      });
      renderWithProviders(
        <LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
          <AdminLocaleProvider>
            <Routes>
              <Route path="/admin/content/:resource" element={<ContentManager />} />
              <Route path="/admin/content/events/event-copy" element={<div>Independent event draft editor</div>} />
              <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
            </Routes>
          </AdminLocaleProvider>
        </LocaleContext.Provider>,
        { route: editor ? `/admin/content/events/${row.id}` : "/admin/content/events", queryClient: client },
      );
      return client;
    }

    beforeEach(() => {
      vi.mocked(api.apiPost).mockReset().mockResolvedValue({ id: "event-copy", status: "draft" });
      vi.spyOn(toast, "success").mockImplementation(() => "success");
      vi.spyOn(toast, "error").mockImplementation(() => "error");
    });

    afterEach(() => {
      vi.mocked(api.apiGet).mockImplementation(defaultGet);
      vi.mocked(api.apiPost).mockReset().mockResolvedValue({ ok: true, synced: 1 });
      vi.restoreAllMocks();
      clients.splice(0).forEach((client) => client.clear());
    });

    it.each(["en", "id"] as const)("localizes the %s duplicate action and success, invalidating only related caches", async (locale) => {
      const client = mountActions({ locale });
      const cachedPages = { pages: [{ items: [{ id: "draft-1", status: "draft" }], total: 51 }, { items: [], total: 51 }], pageParams: [0, 50] };
      const draftKey = ["admin", "content", "events", "list", "cached", "draft"];
      const otherKey = ["admin", "content", "members", "list"];
      client.setQueryData(draftKey, cachedPages);
      client.setQueryData(otherKey, { items: [] });
      client.setQueryData(["admin", "content", "events", "all"], []);
      client.setQueryData(["admin", "dashboard"], {});
      client.setQueryData(["admin", "review-queue"], {});
      const invalidate = vi.spyOn(client, "invalidateQueries");
      await screen.findByTestId("content-row-ev-1");
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      expect(screen.getByTestId("content-duplicate-ev-1")).toHaveTextContent(locale === "id" ? "Duplikasi sebagai draft" : "Duplicate as draft");
      fireEvent.click(screen.getByTestId("content-duplicate-ev-1"));
      expect(await screen.findByText("Independent event draft editor")).toBeInTheDocument();
      expect(api.apiPost).toHaveBeenCalledExactlyOnceWith("/admin/content/events/ev-1/duplicate");
      expect(toast.success).toHaveBeenCalledWith(locale === "id" ? "Acara berhasil diduplikasi sebagai draft." : "Event duplicated as a draft.");
      expect(invalidate).toHaveBeenCalledWith({ queryKey: ["admin", "content", "events"], refetchType: "none" });
      expect(client.getQueryState(draftKey)?.isInvalidated).toBe(true);
      expect(client.getQueryData(draftKey)).toEqual(cachedPages);
      expect(client.getQueryState(otherKey)?.isInvalidated).toBe(false);
      expect(client.getQueryState(["admin", "content", "events", "all"])?.isInvalidated).toBe(true);
      expect(client.getQueryState(["admin", "dashboard"])?.isInvalidated).toBe(true);
      expect(client.getQueryState(["admin", "review-queue"])?.isInvalidated).toBe(true);
    });

    it.each([
      { role: "super_admin", divisions: ["research"], allowed: true },
      { role: "editor", divisions: [], allowed: true },
      { role: "editor", divisions: ["event"], allowed: true },
      { role: "editor", divisions: ["media"], allowed: false },
      { role: "contributor", divisions: [], allowed: true },
      { role: "contributor", divisions: ["event", "media"], allowed: true },
      { role: "contributor", divisions: ["research"], allowed: false },
      { role: "registrar", divisions: ["event"], allowed: false },
      { role: "viewer", divisions: [], allowed: false },
    ] as const)("uses content:edit and division gates for $role with $divisions", async ({ role, divisions, allowed }) => {
      mountActions({ role, divisions: [...divisions] });
      await screen.findByTestId("content-row-ev-1");
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      expect(Boolean(screen.queryByTestId("content-duplicate-ev-1"))).toBe(allowed);
      expect(screen.getByTestId("content-public-event-ev-1").tagName).toBe("A");
      expect(api.apiPost).not.toHaveBeenCalled();
    });

    it.each(["en", "id"] as const)("blocks repeat requests and permits an explicit retry after %s failure", async (locale) => {
      let reject!: (error: Error) => void;
      vi.mocked(api.apiPost).mockImplementationOnce(() => new Promise((_resolve, fail) => { reject = fail; }));
      const client = mountActions({ locale });
      await screen.findByTestId("content-row-ev-1");
      fireEvent.click(screen.getByTestId("content-select-ev-1"));
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      const duplicate = screen.getByTestId("content-duplicate-ev-1");
      fireEvent.click(duplicate);
      fireEvent.click(duplicate);
      await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      const pending = screen.getByTestId("content-duplicate-ev-1");
      expect(pending).toHaveAttribute("aria-disabled", "true");
      expect(pending).toHaveAttribute("aria-busy", "true");
      expect(pending).toHaveTextContent(locale === "id" ? "Menduplikasi..." : "Duplicating...");
      fireEvent.click(pending);
      expect(api.apiPost).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("content-select-ev-1")).toBeChecked();
      expect(client.getQueryData<{ pages: { items: Row[] }[] }>(["admin", "content", "events", "list", "", "all"])?.pages[0].items[0].status).toBe("published");
      await act(async () => { reject(new Error("Request failed")); });
      await waitFor(() => expect(screen.getByTestId("content-duplicate-ev-1")).not.toHaveAttribute("aria-disabled", "true"));
      expect(api.apiPost).toHaveBeenCalledTimes(1);
      expect(toast.error).toHaveBeenCalledExactlyOnceWith(locale === "id" ? "Acara belum berhasil diduplikasi. Coba lagi." : "Could not duplicate this event. Try again.");
      expect(screen.queryByText("Independent event draft editor")).not.toBeInTheDocument();
      expect(screen.getByTestId("content-select-ev-1")).toBeChecked();
      fireEvent.click(screen.getByTestId("content-duplicate-ev-1"));
      expect(await screen.findByText("Independent event draft editor")).toBeInTheDocument();
      expect(api.apiPost).toHaveBeenCalledTimes(2);
    });

    it("stays on the list if the server response is missing the new event ID", async () => {
      vi.mocked(api.apiPost).mockResolvedValueOnce({ status: "draft" });
      mountActions();
      await screen.findByTestId("content-row-ev-1");
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      fireEvent.click(screen.getByTestId("content-duplicate-ev-1"));
      await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Could not duplicate this event. Try again."));
      expect(screen.getByTestId("content-manager-events")).toBeInTheDocument();
      expect(api.apiPost).toHaveBeenCalledTimes(1);
      expect(toast.success).not.toHaveBeenCalled();
    });

    it.each([
      { status: "published", slug: "training/packet tracer?one#two", href: "/activity/events/training%2Fpacket%20tracer%3Fone%23two" },
      { status: "published", slug: "", href: "/activity/events/ev-1" },
      { status: "draft", live_status: "published", has_draft: true, slug: "unpublished-slug", href: "/activity/events/ev-1" },
      { status: "published", live_status: "draft", href: null },
      { status: "draft", href: null },
    ])("links only live event pages using saved slugs and live status: %j", async ({ href, ...fields }) => {
      mountActions({ row: { id: "ev-1", title: "Training", ...fields } });
      await screen.findByTestId("content-row-ev-1");
      fireEvent.click(screen.getByTestId("content-actions-ev-1"));
      const link = screen.queryByTestId("content-public-event-ev-1");
      if (href) {
        expect(link?.tagName).toBe("A");
        expect(link).toHaveAttribute("href", href);
        expect(link).toHaveTextContent("Event portal");
      } else expect(link).not.toBeInTheDocument();
      expect(screen.getByTestId("content-duplicate-ev-1")).toBeInTheDocument();
    });

    it.each([
      { status: "published", slug: "training/live", href: "/activity/events/training%2Flive", locale: "id" },
      { status: "draft", live_status: "published", has_draft: true, slug: "unpublished-slug", href: "/activity/events/ev-1", locale: "en" },
      { status: "draft", href: null, locale: "en" },
    ] as const)("keeps the published portal visible while editing and in More actions for %j", async ({ href, locale, ...fields }) => {
      mountActions({ editor: true, locale, row: { id: "ev-1", title: "Training", ...fields } });
      await screen.findByTestId("content-editor-title");
      fireEvent.change(screen.getByTestId("content-field-title"), { target: { value: "Unsaved event title" } });
      const visiblePortal = screen.queryByTestId("content-event-portal-link");
      if (href) expect(visiblePortal).toHaveAttribute("href", href);
      else expect(visiblePortal).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId("content-editor-more-actions"));
      const link = screen.queryByTestId("content-editor-public-event");
      if (href) {
        expect(link?.tagName).toBe("A");
        expect(link).toHaveAttribute("href", href);
        expect(link).toHaveTextContent(locale === "id" ? "Portal acara" : "Event portal");
      } else expect(link).not.toBeInTheDocument();
      expect(screen.getByTestId("content-dirty-badge")).toBeInTheDocument();
      expect(api.apiPost).not.toHaveBeenCalled();
    });
  });

  it.each(["en", "id"] as const)("ContentEditor delegates the empty article placeholder to the %s editor locale", async (locale) => {
    renderWithProviders(
      <LocaleContext.Provider value={{ locale, setLocale: vi.fn(), t: (key) => STRINGS[locale][key] }}>
        <AdminLocaleProvider>
          <Routes>
            <Route path="/admin/content/:resource/new" element={<ContentEditor />} />
          </Routes>
        </AdminLocaleProvider>
      </LocaleContext.Provider>,
      { route: "/admin/content/posts/new" }
    );
    await waitFor(() => expect(screen.getByTestId("content-field-body-editor").querySelector("[data-placeholder]"))
      .toHaveAttribute("data-placeholder", locale === "id" ? "Tulis artikel…" : "Write the article…"));
  });

  it("AdminLogin renders sign-in form with email and password inputs", () => {
    renderWithProviders(<AdminLogin />, { route: "/admin/login" });

    expect(screen.getByLabelText("Email or username", { selector: "input" })).toBeInTheDocument();
    expect(screen.getByLabelText("Password", { selector: "input" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Sign in|Masuk/i })).toBeInTheDocument();
  });

  it("RegistrarPage renders exports and filters without Sheets or scoring controls", async () => {
    renderWithProviders(<RegistrarPage />, { route: "/admin/registrations" });

    expect(screen.getAllByText(/Registrations/i).length).toBeGreaterThan(0);
    expect(screen.queryByTestId("registrations-score-button")).toBeNull();
    expect(screen.queryByTestId("sync-sheet-btn")).toBeNull();
    fireEvent.click(screen.getByTestId("registrations-export-menu"));
    expect(await screen.findByText("Export Excel (.xlsx)")).toBeTruthy();
    expect(screen.getByText("CSV")).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(screen.queryByText("Quality")).toBeNull();
  });

  it("published event quota excludes draft events", () => {
    const events = [
      { id: "ev-1", title: "Open House", capacity: 30, status: "published" },
      { id: "ev-2", title: "Cisco Packet Tracer Training", capacity: 40, status: "draft" },
    ] as LabEvent[];

    expect(publishedEventQuota(events)).toBe(30);
  });

  it("ThemePage renders GSM theme tokens with color inputs", async () => {
    renderWithProviders(<ThemePage />, { route: "/admin/theme" });

    // Verify GSM Deep Forest token input
    const primaryInput = await screen.findByTestId("theme-gsm-primary_color");
    expect(primaryInput).toBeInTheDocument();
    expect(primaryInput).toHaveValue("#223027");

    // Verify GSM Warm Sand token input
    const accentInput = screen.getByTestId("theme-gsm-accent_color");
    expect(accentInput).toBeInTheDocument();
    expect(accentInput).toHaveValue("#a8977b");
  });

  it("RegistrarPage exposes the delete action for admin and confirms deletion", async () => {
    vi.mocked(api.apiDelete).mockClear();
    renderWithProviders(<RegistrarPage />, { route: "/admin/registrations" });

    fireEvent.click(await screen.findByTestId("registration-actions-reg-1"));
    const delBtn = await screen.findByTestId("registration-delete-reg-1");
    expect(delBtn).toBeInTheDocument();

    fireEvent.click(delBtn);

    const confirmBtn = await screen.findByTestId("registration-delete-reg-1-confirm");
    expect(confirmBtn).toBeInTheDocument();
    expect(api.apiDelete).not.toHaveBeenCalled();

    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(api.apiDelete).toHaveBeenCalledWith("/admin/registrations/reg-1");
    });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("ContentManager renders 1-click Hide/Publish toggle for events and updates status", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource" element={<ContentManager />} />
      </Routes>,
      { route: "/admin/content/events" }
    );

    await screen.findByTestId("content-row-ev-1");
    const toggleBtn = openContentAction("ev-1");
    expect(toggleBtn).toBeInTheDocument();
    expect(toggleBtn).toHaveTextContent("Hide");

    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(api.apiPut).toHaveBeenCalledWith("/admin/content/events/ev-1", { status: "draft" });
    });
  });

  it("ignores a second publish click while the first request is still in flight", async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(api.apiPut).mockClear();
    vi.mocked(api.apiPut).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource" element={<ContentManager />} />
      </Routes>,
      { route: "/admin/content/events" }
    );

    await screen.findByTestId("content-row-ev-1");
    const toggleBtn = openContentAction("ev-1");
    fireEvent.click(toggleBtn);
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    fireEvent.click(screen.getByTestId("content-actions-ev-1"));
    await waitFor(() => expect(screen.getByTestId("content-toggle-publish-ev-1")).toBeInTheDocument());
    await waitFor(() => expect(api.apiPut).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId("content-toggle-publish-ev-1")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByTestId("content-toggle-publish-ev-1")).toHaveAttribute("aria-busy", "true");
    fireEvent.click(screen.getByTestId("content-toggle-publish-ev-1"));
    expect(api.apiPut).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByTestId("content-status-ev-1")).toHaveTextContent("Draft"));

    finish({ id: "ev-1", status: "draft" });
    await waitFor(() => expect(screen.getByTestId("content-toggle-publish-ev-1")).toHaveTextContent("Publish"));
    expect(api.apiPut).toHaveBeenCalledTimes(1);
  });

  it("RegistrarPage shows the live 15s badge and can pause polling", async () => {
    renderWithProviders(<RegistrarPage />, { route: "/admin/registrations" });

    const badge = await screen.findByTestId("registrations-live-badge");
    expect(badge).toHaveTextContent("Live · 15s");
    expect(screen.getByTestId("registrations-last-updated")).toBeInTheDocument();

    // Registration management remains available while polling is live or paused.
    fireEvent.click(await screen.findByTestId("registration-actions-reg-1"));
    expect(await screen.findByTestId("registration-delete-reg-1")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    fireEvent.click(screen.getByTestId("registrations-live-toggle"));

    await waitFor(() => expect(badge).toHaveTextContent("Live paused"));
    expect(screen.getByTestId("registrations-live-toggle")).toHaveTextContent("Resume");
    fireEvent.click(screen.getByTestId("registration-actions-reg-1"));
    expect(await screen.findByTestId("registration-delete-reg-1")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
  });

  /* ---------------------------------------------------------------- *
   * List View vs dedicated Editor View (route split)                 *
   * ---------------------------------------------------------------- */

  it("ContentManager list view renders no inline edit form and links into the editor route", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource" element={<ContentManager />} />
      </Routes>,
      { route: "/admin/content/events" }
    );

    // Row + row actions still present.
    await screen.findByTestId("content-row-ev-1");
    expect(openContentAction("ev-1")).toBeInTheDocument();
    expect(screen.getByTestId("content-edit-ev-1")).toHaveAttribute("href", "/admin/content/events/ev-1");
    expect(screen.getByTestId("content-add-button")).toHaveAttribute("href", "/admin/content/events/new");

    // The old inline "Edit item" form must be gone from the list view.
    expect(screen.queryByTestId("content-save-button")).toBeNull();
    expect(screen.queryByTestId("content-cancel-button")).toBeNull();

    // Only the active filter displays its server total.
    expect(screen.getByTestId("content-filter-bar")).toBeInTheDocument();
    expect(screen.getByTestId("content-tab-all")).toHaveTextContent("All (1)");
    expect(screen.getByTestId("content-tab-draft")).toHaveTextContent(/^Draft$/);
    expect(screen.getByTestId("content-search-input")).toBeInTheDocument();
    expect(screen.getByTestId("content-table")).toBeInTheDocument();
  });

  it("ContentEditor create label follows the actual publish status", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/new" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/events/new" }
    );

    const bar = screen.getByTestId("content-editor-bar");
    expect(bar.className).toContain("sticky");
    expect(bar.className).toContain("top-0");
    expect(bar.className).toContain("z-20");

    expect(screen.getByTestId("content-editor-title")).toHaveTextContent("New Event");
    expect(screen.getByTestId("content-editor-back")).toHaveAttribute("href", "/admin/content/events");
    expect(screen.getByTestId("content-editor-status")).toHaveTextContent("Not saved");
    expect(screen.getByTestId("content-save-button").parentElement).toHaveClass("flex-wrap");
    expect(screen.getByTestId("content-save-button")).toHaveTextContent("Create as Draft");

    expect(screen.getByTestId("content-event-portal")).toHaveTextContent("automatically");
    expect(screen.queryByTestId("content-event-portal-link")).not.toBeInTheDocument();

    // Publishing the draft must update the action label, not keep a stale promise.
    fireEvent.change(screen.getByTestId("content-field-status"), { target: { value: "published" } });
    expect(screen.getByTestId("content-editor-status")).toHaveTextContent("Not saved");
    expect(screen.getByTestId("content-save-button")).toHaveTextContent("Create & Publish");

    // Bilingual tab switcher present, EN active by default.
    expect(screen.getByTestId("content-lang-en")).toBeInTheDocument();
    expect(screen.getByTestId("content-lang-id")).toBeInTheDocument();

    // Two-column editor body + sticky inspector.
    expect(screen.getByTestId("content-inspector")).toBeInTheDocument();
    expect(screen.getByTestId("content-section-publish")).toBeInTheDocument();
  });

  it("ContentEditor edit route loads the item, flags dirty state and saves via PATCH", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/events/ev-1" }
    );

    expect(await screen.findByTestId("content-editor-title")).toHaveTextContent("Cisco Packet Tracer Training");
    expect(screen.getByTestId("content-editor-status")).toHaveTextContent("Published");
    expect(screen.queryByTestId("content-dirty-badge")).toBeNull();

    fireEvent.change(screen.getByTestId("content-field-title"), { target: { value: "Updated title" } });

    expect(await screen.findByTestId("content-dirty-badge")).toHaveTextContent("Unsaved changes");
    expect(screen.getByTestId("content-save-button")).toHaveTextContent("Save draft");

    fireEvent.click(screen.getByTestId("content-save-button"));

    await waitFor(() => {
      expect(api.apiPatch).toHaveBeenCalledWith(
        "/admin/content/events/ev-1",
        expect.objectContaining({ title: "Updated title" })
      );
    });
  });

  it("EN/ID tabs keep BOTH language values in state and mark the inactive tab", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/events/ev-1" }
    );

    const enField = (await screen.findByTestId("content-field-title")) as HTMLInputElement;
    fireEvent.change(enField, { target: { value: "English headline" } });

    // Switch to Bahasa Indonesia and fill the sibling field.
    fireEvent.click(screen.getByTestId("content-lang-id"));
    const idField = screen.getByTestId("content-field-title_id") as HTMLInputElement;
    expect(idField.value).toBe("");
    fireEvent.change(idField, { target: { value: "Judul Bahasa Indonesia" } });

    // Back to English: the original value survived, and the ID tab now shows a dot.
    fireEvent.click(screen.getByTestId("content-lang-en"));
    expect((screen.getByTestId("content-field-title") as HTMLInputElement).value).toBe("English headline");
    expect(screen.getByTestId("content-lang-dot-id")).toBeInTheDocument();

    // Saving emits both values.
    fireEvent.click(screen.getByTestId("content-save-button"));
    await waitFor(() => {
      expect(api.apiPatch).toHaveBeenCalledWith(
        "/admin/content/events/ev-1",
        expect.objectContaining({ title: "English headline", title_id: "Judul Bahasa Indonesia" })
      );
    });
  });

  it("leaving the editor with unsaved changes asks for confirmation", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);

    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource" element={<ContentManager />} />
        <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/events/ev-1" }
    );

    fireEvent.change(await screen.findByTestId("content-field-title"), { target: { value: "Dirty title" } });
    await screen.findByTestId("content-dirty-badge");

    // Declining the confirm keeps us in the editor.
    fireEvent.click(openEditorAction("content-cancel-button"));
    expect(confirmSpy).toHaveBeenCalled();
    expect(screen.getByTestId("content-editor-events")).toBeInTheDocument();

    // Accepting it navigates to the list view.
    confirmSpy.mockReturnValue(true);
    fireEvent.click(openEditorAction("content-cancel-button"));
    expect(await screen.findByTestId("content-add-button")).toBeInTheDocument();

    confirmSpy.mockRestore();
  });

  /* ---------------------------------------------------------------- *
   * Design System v2 — house select & switch inside the editor      *
   * ---------------------------------------------------------------- */

  it("CMS select and boolean fields render the shared TNL Studio controls", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/:id" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/members/m-1" }
    );

    // Selects use the shared 44px target and pinned chevron.
    const position = (await screen.findByTestId("content-field-position")) as HTMLSelectElement;
    expect(position.tagName).toBe("SELECT");
    expect(position.className).toContain("appearance-none");
    expect(position).toHaveClass("h-11", "min-h-11");
    expect(position.parentElement?.className).toContain("relative");
    expect(position.parentElement?.querySelector("svg")).not.toBeNull();
    expect((screen.getByTestId("content-field-division") as HTMLSelectElement).className).toContain("appearance-none");

    // Booleans: a real switch (role + aria-checked), not a raw Yes/No checkbox.
    const head = screen.getByTestId("content-field-is_head");
    expect(head).toHaveAttribute("role", "switch");
    expect(head).toHaveClass("h-11", "w-11");
    expect(head).toHaveAttribute("aria-checked", "true");
    fireEvent.click(head);
    expect(head).toHaveAttribute("aria-checked", "false");

    expect(screen.getByTestId("content-field-published")).toHaveAttribute("role", "switch");
    expect(screen.getByTestId("content-field-show_nim")).toHaveAttribute("aria-checked", "false");

    // The inspector sidebar holds zero raw checkboxes / unstyled selects.
    const inspector = screen.getByTestId("content-inspector");
    expect(inspector.querySelectorAll('input[type="checkbox"]').length).toBe(0);
    expect(Array.from(inspector.querySelectorAll("select")).every((el) => el.className.includes("appearance-none"))).toBe(true);
  });

  /* ---------------------------------------------------------------- *
   * Draft Autosave, Recovery & Live Preview                         *
   * ---------------------------------------------------------------- */

  it("ContentEditor offers Live Preview modal with device and language switchers", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/new" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/posts/new" }
    );

    const previewBtn = screen.getByTestId("content-preview-button");
    expect(previewBtn).toBeInTheDocument();

    fireEvent.click(previewBtn);
    expect(await screen.findByTestId("content-preview-modal")).toBeInTheDocument();
    expect(screen.getByTestId("content-preview-device-desktop")).toBeInTheDocument();
    expect(screen.getByTestId("content-preview-device-mobile")).toBeInTheDocument();
    expect(screen.getByTestId("content-preview-lang-en")).toBeInTheDocument();
    expect(screen.getByTestId("content-preview-lang-id")).toBeInTheDocument();

    // Toggle device
    fireEvent.click(screen.getByTestId("content-preview-device-mobile"));
    expect(screen.getByTestId("content-preview-body").querySelector(".w-\\[390px\\]")).not.toBeNull();
  });

  it("ContentEditor displays draft recovery banner when existing local draft is found", async () => {
    localStorage.setItem(
      "tnl-draft:events:new",
      JSON.stringify({
        timestamp: new Date().toISOString(),
        form: { title: "Restored Event Draft", title_id: "Draf Acara" },
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/admin/content/:resource/new" element={<ContentEditor />} />
      </Routes>,
      { route: "/admin/content/events/new" }
    );

    expect(await screen.findByTestId("content-draft-banner")).toBeInTheDocument();
    const restoreBtn = screen.getByTestId("content-restore-draft-btn");
    fireEvent.click(restoreBtn);

    expect(screen.queryByTestId("content-draft-banner")).toBeNull();
    localStorage.removeItem("tnl-draft:events:new");
  });
});
