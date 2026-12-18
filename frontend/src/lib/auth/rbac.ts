import type { AuthUser } from "@/lib/types/types";

export const DIVISION_SCOPES: Record<string, string[]> = {
    bph: ["*"],
    external: ["members", "partners", "media", "lab-photos", "messages", "settings", "theme"],
    academic: ["projects", "practicum", "equipment", "events", "media", "registrations"],
    research: ["projects", "posts", "publications", "media"],
    social: ["posts", "publications", "media"],
    internal: ["activities", "media"],
};

const LEGACY_DIVISION_OF: Record<string, string> = {
    posts: "media",
    practicum: "academics",
    activities: "event",
    events: "event",
    equipment: "research",
};

const LEGACY_DIVISIONS = new Set(["media", "academics", "event"]);

export function canAccessScope(user: AuthUser | null | undefined, scope?: string): boolean {
    if (!user || !scope) return true;
    if (user.role === "super_admin") return true;
    const divisions = (user.divisions ?? []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
    if (divisions.length === 0) return true;
    for (const division of divisions) {
        const allowed = DIVISION_SCOPES[division];
        if (allowed) {
            if (allowed.includes("*") || allowed.includes(scope)) return true;
        } else if (LEGACY_DIVISIONS.has(division)) {
            const needed = LEGACY_DIVISION_OF[scope];
            if (!needed || needed === division) return true;
        }
    }
    return false;
}

export function canSeePrivateMemberFields(user: AuthUser | null | undefined): boolean {
    if (!user) return false;
    if (user.role === "super_admin") return true;
    if (user.role !== "editor") return false;
    const divisions = (user.divisions ?? []).map((d) => String(d).trim().toLowerCase()).filter(Boolean);
    return divisions.length === 0 || divisions.includes("bph");
}
