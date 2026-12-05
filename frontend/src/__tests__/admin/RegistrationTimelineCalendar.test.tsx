import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { RegistrationTimelineChart } from "@/pages/admin/screens/RegistrarPage";
import type { LabEvent, Registration } from "@/lib/types/types";

afterEach(cleanup);
const event = { title: "Workshop", reg_open_date: "2026-12-02", registration_deadline: "2026-12-03" } as LabEvent;
const entry = (created_at: string) => ({ created_at }) as Registration;

describe("registration timeline calendar", () => {
    it("reports zero loaded registrations and zero peak for an empty result page", () => {
        render(<RegistrationTimelineChart event={event} items={[]} />);
        expect(screen.getByText("Loaded registrations: 0")).toBeInTheDocument();
        expect(screen.getByText("Peak: 0 / day")).toBeInTheDocument();
        expect(screen.getByText("Current result page only. Filters apply.")).toBeInTheDocument();
    });

    it("uses the configured opening date and groups timestamp submissions by WIB", () => {
        render(<RegistrationTimelineChart event={event} items={[
            entry("2026-12-01T17:01:00Z"), entry("2026-12-02T16:59:00Z"), entry("2026-12-02T17:00:00Z"),
        ]} />);
        expect(screen.getByText(/2026-12-02.*2026-12-03/)).toBeInTheDocument();
        expect(screen.getByTitle("12-02: 2 registrations (cumulative 2)")).toBeInTheDocument();
        expect(screen.getByTitle("12-03: 1 registrations (cumulative 3)")).toBeInTheDocument();
    });

    it("covers submissions after day90 while keeping the number of bars bounded", () => {
        const { container } = render(<RegistrationTimelineChart event={{ ...event, reg_open_date: "2026-01-01", registration_deadline: "2026-12-31" }} items={[
            entry("2026-01-01T12:00:00Z"), entry("2026-07-01T12:00:00Z"), entry("2026-12-31T12:00:00Z"),
        ]} />);
        const bars = container.querySelectorAll("[title]");
        expect(bars.length).toBeLessThanOrEqual(24);
        expect(Array.from(bars).at(-1)).toHaveAttribute("title", expect.stringContaining("cumulative 3"));
        expect(Array.from(bars).reduce((sum, bar) => sum + Number(bar.getAttribute("title")!.match(/: (\d+) registrations/)![1]), 0)).toBe(3);
    });
});
