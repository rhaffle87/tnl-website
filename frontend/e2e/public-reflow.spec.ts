import { expect, test, type Page } from "@playwright/test";
import type { Activity, Equipment, Member, Partner, PracticumModule, Project, Publication } from "../src/lib/types/types";

const art = "/assets/events/portal-network.svg";
const stamp = "2026-12-01T00:00:00Z";
const block = (type: string, props: Record<string, unknown>) => ({ id: type, type, props });
const hero = (title: string, title_id: string) => block("inner_hero", {
  title, title_id, description: "Teaching, research and collaboration.", description_id: "Pengajaran, riset dan kolaborasi.",
});
const event = {
  id: "fixture-event", slug: "research-day", title: "Research, Ideas and Collaboration", title_id: "Riset, Ide dan Kolaborasi",
  type: "recruitment", status: "published", live_status: "published", start_date: "2026-12-02", end_date: "2026-12-05",
  registration_deadline: "2026-12-06", event_status: "ongoing", registration_state: "open", registration_open: true,
  description: "Explore practical research with the laboratory team.", description_id: "Jelajahi riset terapan bersama tim laboratorium.",
  location: "B-301 / ITS", hero_image: art, modules: [], contacts: [{ name: "Programme team", email: "team@example.test" }],
  form_fields: [{ type: "text", label: "Full name", required: true, options: [] }], gallery_images: [], poster_urls: [], documentation: [],
};
const pages: Record<string, unknown[]> = {
  home: [block("hero", {
    title: "Telecommunication Network Laboratory", title_id: "Laboratorium Jaringan Telekomunikasi",
    intro: "Teaching and applied research at ITS.", intro_id: "Pengajaran dan riset terapan di ITS.", image_url: art,
    image_alt: "Network illustration", primary_label: "Explore the laboratory", primary_url: "/activity", secondary_label: "Events", secondary_url: "/activity?tab=events",
  }), block("about", {
    heading: "About the Laboratory", heading_id: "Tentang Laboratorium",
    body: "A teaching and applied research laboratory at the Department of Electrical Engineering, ITS. Run by faculty, researchers, and student assistants, TNL bridges undergraduate network practicum, core infrastructure research, and industry training.",
    body_id: "Laboratorium pengajaran dan riset terapan di Departemen Teknik Elektro ITS. Dikelola oleh dosen, peneliti, dan asisten mahasiswa, TNL menjembatani praktikum jaringan, riset infrastruktur inti, serta pelatihan industri.",
    location: "Room B-301, Building B (3rd Floor) · Electrical Engineering, ITS", location_id: "Ruang B-301, Gedung B (Lt. 3) · Teknik Elektro ITS",
    tiles: [
      { name: "Vision", name_id: "Visi", eyebrow: "01 · VISION", eyebrow_id: "01 · VISI", description: "Advancing industry-grade network practicum and applied research across enterprise networking, optical fiber transport, and cloud infrastructure.", description_id: "Mengembangkan praktikum jaringan berstandar industri dan riset terapan di bidang jaringan enterprise, fiber optik, serta infrastruktur cloud." },
      { name: "Testbeds & Hardware", name_id: "Fasilitas & Testbed", eyebrow: "02 · TESTBEDS & HARDWARE", eyebrow_id: "02 · FASILITAS & TESTBED", items: ["3-Node Proxmox Cloud Cluster", "Cisco & MikroTik Core Racks", "Optical Fusion Splicing Benches", "Ettus USRP B210 SDR"], items_id: ["Klaster Cloud Proxmox 3 Node", "Rak Routing Cisco & MikroTik", "Meja Splicing Serat Optik", "SDR Ettus USRP B210"] },
    ],
  }), block("news_feed", { heading: "Laboratory news", heading_id: "Berita laboratorium", show_filters: false, count: 3 }), block("partners", {}), block("cta_band", {
    eyebrow: "ROOM B-301 · SURABAYA", eyebrow_id: "RUANG B-301 · SURABAYA",
    title: "Interested in collaborating with Laboratory TNL?", title_id: "Tertarik berkolaborasi dengan Laboratorium TNL?",
    body: "We welcome joint research, industrial testbed partnerships, certified training, and academic initiatives at Institut Teknologi Sepuluh Nopember.",
    body_id: "Kami terbuka untuk riset bersama, kemitraan testbed industri, pelatihan tersertifikasi, dan inisiatif akademik di Institut Teknologi Sepuluh Nopember.",
    button_label: "Collaborate with us", button_label_id: "Kolaborasi Riset", button_url: "/contact",
  })],
  member: [hero("People and researchers", "Tim dan peneliti"), block("member_sections", {})],
  activity: [hero("Laboratory activities", "Aktivitas laboratorium"), block("activity_tabs", {})],
  news: [hero("News and stories", "Berita dan cerita"), block("news_feed", { heading: "Laboratory news", show_filters: true })],
  publications: [hero("Publications", "Publikasi"), block("publication_list", {})],
  contact: [hero("Contact the laboratory", "Hubungi laboratorium"), block("contact_panel", {}), block("contact_form", {})],
  "research-guide": [hero("Research guide", "Panduan riset"), block("about", { heading: "Getting started", body: "Contact the laboratory to discuss a research visit." })],
};
const post = {
  id: "story", slug: "research-story", title: "Inside the network laboratory", title_id: "Di dalam laboratorium jaringan",
  excerpt: "A public laboratory story.", body: "<p>Teaching and research connect through practical laboratory work.</p>",
  body_id: "<p>Pengajaran dan riset bertemu melalui praktik di laboratorium.</p>", category: "research", tags: [], status: "published",
  author: "TNL", created_at: stamp, published_at: stamp, cover_url: art, cover_alt: "Network illustration", seo: {}, related: [],
};
const posts = [
  post,
  { ...post, id: "measurement-story", slug: "practical-network-measurement", title: "Practical network measurement", title_id: "Praktik pengukuran jaringan", excerpt: "Teaching and research meet in the network testbed.", excerpt_id: "Pengajaran dan riset bertemu di testbed jaringan." },
  { ...post, id: "collaboration-story", slug: "student-research-collaboration", title: "Student research collaboration", title_id: "Kolaborasi riset mahasiswa", excerpt: "Students develop ideas together in the laboratory.", excerpt_id: "Mahasiswa mengembangkan ide bersama di laboratorium." },
];
const recordState = { order: 1, published: true, needs_review: false, issues: [], created_at: stamp, updated_at: stamp };
const memberBase = {
  ...recordState, status: "active", show_nim: false, show_personal_email: false,
  photo_url: art, photo_alt: "Laboratory profile fixture", expertise: ["Computer Networks"], social: {}, projects: [],
};
const members: Member[] = [
  { ...memberBase, id: "person", name: "Laboratory Researcher", role: "lecturer", position: "head", position_label: "Head of Laboratory", is_head: true,
    bio: "Teaching and research in programmable networks.", bio_id: "Pengajaran dan riset jaringan terprogram.", email_public: "researcher@example.test" },
  { ...memberBase, id: "researcher", name: "Laboratory Network Researcher", role: "researcher", position: "researcher", position_label: "Network Researcher", is_head: false,
    bio: "Practical research in network design, measurement and automation.", bio_id: "Riset terapan perancangan, pengukuran dan otomasi jaringan.",
    email_public: "network.researcher@example.test", social: { linkedin: "https://example.test/researcher", instagram: "tnl_research_fixture" } },
  { ...memberBase, id: "assistant", name: "Laboratory Research Assistant", role: "assistant", position: "head", position_label: "Head of Research", division: "Research", batch: "2026", is_head: false,
    bio: "Supporting laboratory teaching and practical research.", bio_id: "Mendukung pengajaran dan riset terapan laboratorium." },
];
const paper: Publication = {
  ...recordState, id: "paper", title: "Programmable networks for practical research", authors: "TNL Research Team", year: 2026,
  ptype: "Journal", status: "published", venue: "Laboratory reference catalogue", doi: "10.1000/fixture", tags: ["Computer Networks"],
  abstract: "A full publication abstract for accessible reading and disclosure checks.",
  linked_member_ids: ["researcher"], linked_members: [{ id: "researcher", name: "Laboratory Network Researcher", role: "researcher" }],
};
const conferencePaper: Publication = {
  ...paper, id: "conference-paper", title: "Practical network measurement and telecommunications research", year: 2025,
  ptype: "International Conference Proceedings", doi: "10.1109/InternationalTelecommunications.2026.12345678",
};
const equipment: Equipment = {
  ...recordState, id: "equipment", name: "Network testbed", name_id: "Testbed jaringan", specs: "A programmable laboratory platform for network design and measurement.",
  specs_id: "Platform laboratorium terprogram untuk perancangan dan pengukuran jaringan.", category: "networking", status: "available", quantity: 2,
  location: "B-301 / ITS", photo_url: art, photo_alt: "Network testbed illustration", gallery_images: [],
};
const project: Project = {
  ...recordState, id: "network-research", kind: "rd", title: "Programmable networks for practical research", title_id: "Jaringan terprogram untuk riset terapan", year: "2026",
  description: "Students explore network design, measurement and collaboration.", description_id: "Mahasiswa menjelajahi perancangan dan pengukuran jaringan.",
  focus: "Network automation and measurement", cluster: "Computer Networks", tags: ["Network automation", "Programmable networks"],
  background: "A deterministic public research fixture.", modules: [], impact: [], images: [], is_testbed: false, status: "published", verified: true,
};
const practicum: PracticumModule = {
  ...recordState, id: "module", code: "TNL-NET-01", semester: "2026/2027", name: "Computer networking", name_id: "Jaringan komputer",
  description: "Build and measure a local network.", description_id: "Bangun dan ukur jaringan lokal.", cover_image: art, gallery_images: [],
  available_to_download: true, can_access_modules: true, resources_restricted: false,
  resources: [{ id: "guide", title: "Computer networking laboratory guide", file_url: art, file_type: "pdf", size_bytes: 409600 }],
  shifts: [{ id: "shift", day: "Monday", time_slot: "08:00-10:00", coordinator_name: "Teaching team", room: "B-301" }],
};
const activity: Activity = {
  ...recordState, id: "activity", title: "Laboratory fieldwork", title_id: "Kunjungan laboratorium", description: "Students explore network infrastructure.",
  description_id: "Mahasiswa menjelajahi infrastruktur jaringan.", category: "visit", cover_image: art, gallery_images: [art], images: [], date: "2026-12-01",
};
const partners: Partner[] = [
  { ...recordState, id: "research-partner", name: "Research Partner", logo_url: art, url: "https://example.test/research" },
  { ...recordState, id: "network-centre", name: "Network Research Centre", logo_url: art, url: "https://example.test/network-centre", order: 2 },
  { ...recordState, id: "teaching-alliance", name: "Laboratory Teaching Alliance", logo_url: art, url: "https://example.test/teaching", order: 3 },
];
const collections: Record<string, unknown> = {
  "/public/equipment": [equipment], "/public/projects": [project, { ...project, id: "network-testbed", title: "Programmable laboratory testbed", title_id: "Testbed laboratorium terprogram", is_testbed: true }],
  "/public/practicum": [practicum], "/public/publications": [paper, conferencePaper], "/public/members": members, "/public/activities": [activity], "/public/partners": partners,
};

async function fixtures(page: Page, locale: "en" | "id") {
  await page.addInitScript(value => localStorage.setItem("tnl-locale", value), locale);
  await page.route("**/api/**", route => {
    const path = new URL(route.request().url()).pathname.slice(4);
    if (route.request().method() !== "GET") return route.fulfill({ status: 405, json: { detail: "Reflow checks never submit data" } });
    if (path === "/public/settings") return route.fulfill({ json: { site_title: "TNL ITS", theme: {}, seo: {}, announcement: { enabled: false }, contact: { email: "lab@example.test" }, social: {} } });
    if (path.startsWith("/public/pages/")) {
      const slug = path.split("/").at(-1)!;
      return route.fulfill({ json: { id: slug, slug, status: "published", blocks: pages[slug] ?? [] } });
    }
    if (path === "/public/events") return route.fulfill({ json: [event] });
    if (path.startsWith("/public/events/")) return route.fulfill({ json: event });
    if (path === "/public/posts") return route.fulfill({ json: { items: posts, total: posts.length, categories: ["research"] } });
    if (path === "/public/posts/research-story") return route.fulfill({ json: post });
    if (path === "/verify/EXAMPLE") return route.fulfill({ json: { valid: true, name: "Example participant", event_title: event.title, code: "EXAMPLE", message: "Valid certificate" } });
    if (path in collections) return route.fulfill({ json: collections[path] });
    return route.fulfill({ status: 404, json: { detail: "Not found" } });
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1:5246)/, route => route.abort());
}

const routes = [
  "/", "/member", "/activity?tab=rd", "/activity?tab=practicum", "/activity?tab=events", "/activity?tab=assistant",
  "/activity/events/research-day", "/open-house", "/news", "/news/research-story", "/publications", "/contact", "/terms", "/privacy",
  "/verify", "/verify/EXAMPLE", "/p/research-guide", "/missing-page",
];

for (const locale of ["en", "id"] as const) {
  test(`public headings and controls reflow without clipping (${locale})`, async ({ page }, info) => {
    await fixtures(page, locale);
    const evidence: unknown[] = [];
    const failures: unknown[] = [];
    const capturedScales = new Set<number>();
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("main h1")).toHaveCount(1);
      await expect(page.locator("main h1")).toBeVisible();
      if (route === "/") await expect(page.getByTestId("block-cta-band")).toBeVisible();
      const populatedContent: Record<string, string[]> = {
        "/": ["about-body", "about-location-line", "about-topic-0", "about-topic-1", "about-testbed-item-3", "news-card-research-story", "news-card-practical-network-measurement", "news-card-student-research-collaboration", "partner-research-partner", "partner-network-research-centre", "partner-laboratory-teaching-alliance"],
        "/member": ["assistant-card-assistant", "member-card-email-researcher", "member-card-linkedin-researcher", "member-card-instagram-researcher"],
        "/activity?tab=rd": ["project-card-network-research", "project-card-network-testbed", "equipment-card-equipment"],
        "/activity?tab=practicum": ["practicum-card-module"],
        "/activity?tab=assistant": ["activity-row-activity"],
        "/publications": ["publication-paper", "publication-conference-paper"],
      };
      for (const testId of populatedContent[route] ?? []) await expect(page.getByTestId(testId)).toBeVisible();
      if (route === "/publications") {
        await page.getByTestId("publications-type-filter").selectOption(conferencePaper.ptype);
        await expect(page.getByTestId("publication-link-conference-paper")).toBeVisible();
        await page.locator(".publication-abstract summary").click();
      }
      await page.evaluate(() => document.fonts.ready);
      for (const scale of [100, 200]) {
        await page.evaluate(async value => {
          document.documentElement.style.fontSize = `${value}%`;
          await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        }, scale);
        const geometry = await page.evaluate(viewportWidth => {
          const tolerance = 2;
          const issues: { text: string; reason: string; left?: number; right?: number; limit?: number }[] = [];
          const heading = document.querySelector<HTMLElement>("main h1")!;
          const box = heading.getBoundingClientRect();
          const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const text = walker.currentNode;
            if (!text.textContent?.trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            for (const rect of range.getClientRects()) {
              if (rect.left < Math.max(0, box.left) - tolerance || rect.right > Math.min(viewportWidth, box.right) + tolerance) {
                issues.push({ text: text.textContent.trim(), reason: "heading text escapes its box or viewport", left: rect.left, right: rect.right, limit: Math.min(viewportWidth, box.right) });
              }
              for (let parent = heading.parentElement; parent; parent = parent.parentElement) {
                const style = getComputedStyle(parent);
                const frame = parent.getBoundingClientRect();
                if (["hidden", "clip"].includes(style.overflowX) && (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance)) {
                  issues.push({ text: text.textContent.trim(), reason: `heading clipped by ${parent.className}`, left: rect.left, right: rect.right, limit: frame.right });
                }
              }
            }
          }
          for (const target of document.querySelectorAll<HTMLElement>(".signal-cta-title, .signal-cta-note, .signal-cta-action")) {
            const frame = target.getBoundingClientRect();
            const textNodes = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
            while (textNodes.nextNode()) {
              const text = textNodes.currentNode;
              if (!text.textContent?.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(text);
              for (const rect of range.getClientRects()) {
                if (rect.left < Math.max(0, frame.left) - tolerance || rect.right > Math.min(viewportWidth, frame.right) + tolerance) {
                  issues.push({ text: text.textContent.trim(), reason: `CTA band text escapes ${target.className}`, left: rect.left, right: rect.right, limit: Math.min(viewportWidth, frame.right) });
                }
              }
            }
            if (target.matches("a") && (frame.width < 44 || frame.height < 44)) issues.push({ text: target.textContent?.trim() || "CTA band action", reason: "CTA band action loses its 44px target" });
            for (const icon of target.querySelectorAll("svg")) {
              const rect = icon.getBoundingClientRect();
              if (rect.left < frame.left - tolerance || rect.right > frame.right + tolerance) issues.push({ text: "CTA band action arrow", reason: "CTA band icon is clipped", left: rect.left, right: rect.right, limit: frame.right });
              const iconStyle = getComputedStyle(icon);
              if (parseFloat(iconStyle.width) < 16 || parseFloat(iconStyle.height) < 16) issues.push({ text: "CTA band action arrow", reason: "CTA band icon content collapses below 16px", right: parseFloat(iconStyle.width), limit: 16 });
            }
          }
          const controls = [...document.querySelectorAll<HTMLElement>("main button, main a[href], main input:not([type=hidden]), main select, main textarea, .signal-header-controls button, .signal-header-controls a")];
          for (const control of controls) {
            const rect = control.getBoundingClientRect();
            const style = getComputedStyle(control);
            if (!rect.width || !rect.height || style.visibility === "hidden" || control.closest('.sr-only, [hidden], [inert], [aria-hidden="true"]')) continue;
            if (control.closest("details:not([open])") && !control.closest("summary")) continue;
            let scrollsLocally = false;
            let scrollsVerticallyLocally = false;
            let clipLeft = -Infinity;
            let clipRight = Infinity;
            let clipTop = -Infinity;
            let clipBottom = Infinity;
            for (let parent = control.parentElement; parent; parent = parent.parentElement) {
              const parentStyle = getComputedStyle(parent);
              const frame = parent.getBoundingClientRect();
              if (parent !== document.body && parent !== document.documentElement) {
                if (["auto", "scroll"].includes(parentStyle.overflowX) && parent.scrollWidth > parent.clientWidth + tolerance) scrollsLocally = true;
                if (["auto", "scroll"].includes(parentStyle.overflowY) && parent.scrollHeight > parent.clientHeight + tolerance) scrollsVerticallyLocally = true;
              }
              if (["hidden", "clip"].includes(parentStyle.overflowX)) {
                clipLeft = Math.max(clipLeft, frame.left);
                clipRight = Math.min(clipRight, frame.right);
              }
              if (["hidden", "clip"].includes(parentStyle.overflowY)) {
                clipTop = Math.max(clipTop, frame.top);
                clipBottom = Math.min(clipBottom, frame.bottom);
              }
            }
            const label = control.getAttribute("data-testid") || control.getAttribute("aria-label") || control.textContent?.trim().slice(0, 90) || control.tagName;
            if (!scrollsLocally && (rect.left < -tolerance || rect.right > viewportWidth + tolerance)) {
              issues.push({ text: label, reason: "control escapes viewport", left: rect.left, right: rect.right, limit: viewportWidth });
            }
            if (!scrollsLocally && (rect.left < clipLeft - tolerance || rect.right > clipRight + tolerance)) issues.push({ text: label, reason: "control clipped horizontally by container", left: rect.left, right: rect.right, limit: clipRight });
            if (!scrollsVerticallyLocally && (rect.top < clipTop - tolerance || rect.bottom > clipBottom + tolerance)) issues.push({ text: label, reason: "control clipped vertically by container", limit: clipBottom });
            if (control.matches('a[data-testid^="member-card-email-"], a[data-testid^="member-card-linkedin-"], a[data-testid^="member-card-instagram-"]')) {
              const card = control.closest(".member-card-body")!.getBoundingClientRect();
              if (rect.width < 44 || rect.height < 44) issues.push({ text: control.getAttribute("data-testid")!, reason: "member social link loses its 44px target", right: rect.width, limit: 44 });
              if (rect.left < card.left - tolerance || rect.right > card.right + tolerance) issues.push({ text: control.getAttribute("data-testid")!, reason: "member social link escapes card body", left: rect.left, right: rect.right, limit: card.right });
            }
          }
          if (document.documentElement.scrollWidth > viewportWidth + 1) issues.push({ text: "document", reason: "page scrolls sideways", right: document.documentElement.scrollWidth, limit: viewportWidth });
          // Inspect each rendered text node once: aggregate element ranges would
          // also include hidden disclosure content and locally scrolling tables.
          const offenders: { tag: string; className: string; testId: string | null; text: string; left: number; right: number; limitLeft: number; limitRight: number }[] = [];
          const secondaryText = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
          while (secondaryText.nextNode()) {
            const text = secondaryText.currentNode;
            const node = text.parentElement;
            if (!node || !text.textContent?.trim() || node.closest('h1, .sr-only, [hidden], [inert], [aria-hidden="true"]')) continue;
            const box = node.getBoundingClientRect();
            if (!box.width || !box.height) continue;
            let ignored = false;
            let limitLeft = 0;
            let limitRight = viewportWidth;
            const verticalClips: DOMRect[] = [];
            // Preserve text inside its nearest layout box even when overflow
            // would stay inside the viewport and overlap a neighbouring column.
            let layout: HTMLElement | null = node;
            while (layout && ["inline", "contents"].includes(getComputedStyle(layout).display)) layout = layout.parentElement;
            if (layout) {
              const frame = layout.getBoundingClientRect();
              limitLeft = Math.max(limitLeft, frame.left);
              limitRight = Math.min(limitRight, frame.right);
            }
            for (let parent: HTMLElement | null = node; parent; parent = parent.parentElement) {
              const style = getComputedStyle(parent);
              const frame = parent.getBoundingClientRect();
              if (["hidden", "collapse"].includes(style.visibility) || style.display === "none" || parseFloat(style.opacity) === 0) { ignored = true; break; }
              if (parent.matches("details:not([open])") && !node.closest("summary")) { ignored = true; break; }
              // Ellipsized labels/excerpts are deliberate. Plain overflow:hidden
              // alone is not exempt, because it can conceal a real reflow defect.
              if (style.textOverflow === "ellipsis" && style.overflowX === "hidden") { ignored = true; break; }
              if (parseInt(style.webkitLineClamp, 10) > 0 && ["hidden", "clip"].includes(style.overflowY)) { ignored = true; break; }
              if (parent !== document.body && parent !== document.documentElement && ["auto", "scroll"].includes(style.overflowX) && parent.scrollWidth > parent.clientWidth + tolerance) { ignored = true; break; }
              if (["hidden", "clip"].includes(style.overflowX)) {
                limitLeft = Math.max(limitLeft, frame.left);
                limitRight = Math.min(limitRight, frame.right);
              }
              if (["hidden", "clip"].includes(style.overflowY)) verticalClips.push(frame);
            }
            if (ignored) continue;
            const range = document.createRange();
            range.selectNodeContents(text);
            const escaped = [...range.getClientRects()].filter(rect => {
              if (!rect.width || !rect.height) return false;
              // Closed accordion panels can retain layout boxes; text fully
              // outside a vertical clip is not visible content to audit.
              if (verticalClips.some(frame => rect.bottom <= frame.top + .5 || rect.top >= frame.bottom - .5)) return false;
              return rect.left < limitLeft - tolerance || rect.right > limitRight + tolerance;
            });
            if (!escaped.length) continue;
            const offender = {
              tag: node.tagName, className: node.className, testId: node.getAttribute("data-testid"), text: text.textContent.trim().slice(0, 90),
              left: Math.min(...escaped.map(rect => rect.left)), right: Math.max(...escaped.map(rect => rect.right)), limitLeft, limitRight,
            };
            offenders.push(offender);
            issues.push({ text: offender.text, reason: `visible secondary text escapes ${offender.tag.toLowerCase()} ${offender.testId || offender.className}`.trim(), left: offender.left, right: offender.right, limit: limitRight });
          }
          return { heading: heading.textContent, fontSize: getComputedStyle(heading).fontSize, documentWidth: document.documentElement.scrollWidth, viewportWidth, issues, offenders: offenders.slice(0, 20) };
        }, page.viewportSize()!.width);
        evidence.push({ route, scale, ...geometry });
        if (route === "/") {
          await page.screenshot({ path: info.outputPath(`home-${locale}-${scale}.png`), fullPage: true });
        }
        if (geometry.issues.length) {
          failures.push({ route, scale, ...geometry });
          if (!capturedScales.has(scale)) {
            await page.screenshot({ path: info.outputPath(`clipping-${locale}-${scale}.png`), fullPage: true });
            capturedScales.add(scale);
          }
        }
      }
    }
    await info.attach("public-reflow-geometry", { body: JSON.stringify(evidence, null, 2), contentType: "application/json" });
    expect(failures.length, JSON.stringify(failures.slice(0, 3), null, 2)).toBe(0);
  });
}
