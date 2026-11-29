// Single Instagram handle/URL parser shared by the footer, contact page and member cards.

export interface InstagramRef {
    /** Bare username, no "@". */
    username: string;
    /** Display handle, "@username". */
    handle: string;
    /** Profile URL (a full URL given as input is preserved as-is). */
    url: string;
}

export function instagramUrl(username: string): string {
    return `https://www.instagram.com/${username.replace(/^@/, "")}/`;
}

export function parseInstagram(raw?: string | null, fallback?: string): InstagramRef | null {
    const input = (raw ?? "").trim() || fallback?.trim() || "";
    if (!input) return null;
    const isUrl = /^https?:\/\//i.test(input);
    const username = isUrl
        ? input.replace(/^https?:\/\/(?:www\.)?instagram\.com\//i, "").replace(/[/?#].*$/, "")
        : input.replace(/^@/, "").replace(/\/+$/, "");
    if (!username) return null;
    return { username, handle: `@${username}`, url: isUrl ? input : instagramUrl(username) };
}
