import type { AuthUser } from "@/lib/types/types";

export const DIVISION_SCOPES: Record<string, string[]> = {
    bph: ["*"],
    external: ["members", "partners", "media", "lab-photos", "messages", "settings", "theme"],
    academic: ["projects", "practicum", "equipment", "events", "media", "registrations"],
    research: ["projects", "posts", "publications", "media"],
    social: ["posts", "publications", "media"],
    internal: ["activities", "media"],
};

const LEGACY_DIVISION_SCOPES: Record<string, string[]> = {
    media: ["posts", "media", "partners", "members", "publications"],
    academics: ["practicum", "equipment", "projects", "events"],
    event: ["activities", "events", "registrations", "messages"],
};

export function canAccessScope(user: AuthUser | null | undefined, scope?: string): boolean {
    if (!user || !scope) return true;
    if (user.role === "super_admin") return true;
    const rawDivisions = user.divisions ?? [];
    const divisions = rawDivisions.map((d) => String(d).trim().toLowerCase()).filter(Boolean);
    if (rawDivisions.length === 0) return true;
    if (divisions.length === 0) return false;
    for (const division of divisions) {
        const allowed = DIVISION_SCOPES[division] ?? LEGACY_DIVISION_SCOPES[division];
        if (allowed && (allowed.includes("*") || allowed.includes(scope))) {
            return true;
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
