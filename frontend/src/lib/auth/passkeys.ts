/** Browser WebAuthn / Passkey helpers with Signal API sync and graceful fallbacks. */

export interface PasskeyCredentialItem {
    id: string;
    name: string;
    device_type: "singleDevice" | "multiDevice" | string;
    backed_up: boolean;
    aaguid: string;
    transports: string[];
    registered_at: number | null;
    last_used_at: number | null;
}

export interface PasskeyListResponse {
    rp_id: string;
    user_id: string;
    credentials: PasskeyCredentialItem[];
}

export interface PasskeyCapabilities {
    supported: boolean;
    platformAuthenticator: boolean;
    conditionalGet: boolean;
}

type SignalApiSurface = typeof PublicKeyCredential & {
    getClientCapabilities?: () => Promise<{
        passkeyPlatformAuthenticator?: boolean;
        conditionalGet?: boolean;
    }>;
    parseCreationOptionsFromJSON?: (options: Record<string, unknown>) => PublicKeyCredentialCreationOptions;
    parseRequestOptionsFromJSON?: (options: Record<string, unknown>) => PublicKeyCredentialRequestOptions;
    signalUnknownCredential?: (options: { rpId: string; credentialId: string }) => Promise<void>;
    signalAllAcceptedCredentials?: (options: {
        rpId: string;
        userId: string;
        allAcceptedCredentialIds: string[];
    }) => Promise<void>;
    signalCurrentUserDetails?: (options: {
        rpId: string;
        userId: string;
        name: string;
        displayName: string;
    }) => Promise<void>;
};

const B64URL_RE = /^[A-Za-z0-9_-]+$/;

/** Strict unpadded Base64URL validator required by the WebAuthn Signal API. */
export function isValidBase64Url(value: unknown): value is string {
    return typeof value === "string" && value.length > 0 && value.length % 4 !== 1 && B64URL_RE.test(value);
}

function b64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
    const padded = input.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(input.length / 4) * 4, "=");
    const bin = atob(padded);
    const buf = new ArrayBuffer(bin.length);
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
}

function bytesToB64Url(input: ArrayBuffer): string {
    const bytes = new Uint8Array(input);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function getPk(): SignalApiSurface | null {
    if (typeof window === "undefined" || typeof window.PublicKeyCredential === "undefined") return null;
    return window.PublicKeyCredential as SignalApiSurface;
}

export async function getPasskeyCapabilities(): Promise<PasskeyCapabilities> {
    const pk = getPk();
    if (!pk || typeof navigator === "undefined" || !navigator.credentials) {
        return { supported: false, platformAuthenticator: false, conditionalGet: false };
    }
    if (typeof pk.getClientCapabilities === "function") {
        try {
            const caps = await pk.getClientCapabilities();
            return {
                supported: true,
                platformAuthenticator: Boolean(caps.passkeyPlatformAuthenticator),
                conditionalGet: Boolean(caps.conditionalGet),
            };
        } catch {
            // Fall through to legacy feature detection
        }
    }
    let platformAuthenticator = false;
    if (typeof pk.isUserVerifyingPlatformAuthenticatorAvailable === "function") {
        try {
            platformAuthenticator = await pk.isUserVerifyingPlatformAuthenticatorAvailable();
        } catch {
            platformAuthenticator = false;
        }
    }
    let conditionalGet = false;
    if (typeof pk.isConditionalMediationAvailable === "function") {
        try {
            conditionalGet = await pk.isConditionalMediationAvailable();
        } catch {
            conditionalGet = false;
        }
    }
    return { supported: true, platformAuthenticator, conditionalGet };
}

export function parseCreationOptions(raw: Record<string, unknown>): PublicKeyCredentialCreationOptions {
    const pk = getPk();
    if (pk && typeof pk.parseCreationOptionsFromJSON === "function") {
        return pk.parseCreationOptionsFromJSON(raw);
    }
    const user = (raw.user ?? {}) as Record<string, unknown>;
    const exclude = Array.isArray(raw.excludeCredentials) ? (raw.excludeCredentials as Array<Record<string, unknown>>) : [];
    return {
        ...(raw as unknown as PublicKeyCredentialCreationOptions),
        challenge: b64UrlToBytes(String(raw.challenge ?? "")),
        user: {
            ...(user as unknown as PublicKeyCredentialUserEntity),
            id: b64UrlToBytes(String(user.id ?? "")),
        },
        excludeCredentials: exclude.map((item) => ({
            ...(item as unknown as PublicKeyCredentialDescriptor),
            id: b64UrlToBytes(String(item.id ?? "")),
        })),
    };
}

export function parseRequestOptions(raw: Record<string, unknown>): PublicKeyCredentialRequestOptions {
    const pk = getPk();
    if (pk && typeof pk.parseRequestOptionsFromJSON === "function") {
        return pk.parseRequestOptionsFromJSON(raw);
    }
    const allow = Array.isArray(raw.allowCredentials) ? (raw.allowCredentials as Array<Record<string, unknown>>) : [];
    return {
        ...(raw as unknown as PublicKeyCredentialRequestOptions),
        challenge: b64UrlToBytes(String(raw.challenge ?? "")),
        allowCredentials: allow.map((item) => ({
            ...(item as unknown as PublicKeyCredentialDescriptor),
            id: b64UrlToBytes(String(item.id ?? "")),
        })),
    };
}

export function serializeCredential(credential: PublicKeyCredential): Record<string, unknown> {
    const withJson = credential as PublicKeyCredential & { toJSON?: () => unknown };
    if (typeof withJson.toJSON === "function") {
        return withJson.toJSON() as unknown as Record<string, unknown>;
    }
    const resp = credential.response;
    const base: Record<string, unknown> = {
        id: credential.id,
        rawId: bytesToB64Url(credential.rawId),
        type: credential.type,
        clientExtensionResults: credential.getClientExtensionResults(),
    };
    if ("attestationObject" in resp) {
        const att = resp as AuthenticatorAttestationResponse;
        base.response = {
            clientDataJSON: bytesToB64Url(att.clientDataJSON),
            attestationObject: bytesToB64Url(att.attestationObject),
            transports: typeof att.getTransports === "function" ? att.getTransports() : [],
        };
    } else {
        const ass = resp as AuthenticatorAssertionResponse;
        base.response = {
            clientDataJSON: bytesToB64Url(ass.clientDataJSON),
            authenticatorData: bytesToB64Url(ass.authenticatorData),
            signature: bytesToB64Url(ass.signature),
            userHandle: ass.userHandle ? bytesToB64Url(ass.userHandle) : null,
        };
    }
    return base;
}

export async function signalUnknownCredentialSafe(rpId: string | undefined, credentialId: unknown): Promise<void> {
    const pk = getPk();
    if (!pk || typeof pk.signalUnknownCredential !== "function") return;
    if (!rpId || !isValidBase64Url(credentialId)) return;
    try {
        await pk.signalUnknownCredential({ rpId, credentialId });
    } catch (err) {
        console.warn("signalUnknownCredential warning:", err);
    }
}

export async function signalAllAcceptedCredentialsSafe(
    rpId: string | undefined,
    userId: string | undefined,
    credentialIds: unknown[],
): Promise<void> {
    const pk = getPk();
    if (!pk || typeof pk.signalAllAcceptedCredentials !== "function") return;
    if (!rpId || !isValidBase64Url(userId) || !credentialIds.every(isValidBase64Url)) {
        console.warn("signalAllAcceptedCredentials skipped: invalid server rpId or Base64URL IDs.");
        return;
    }
    try {
        await pk.signalAllAcceptedCredentials({ rpId, userId, allAcceptedCredentialIds: credentialIds });
    } catch (err) {
        console.warn("signalAllAcceptedCredentials warning:", err);
    }
}

export async function signalCurrentUserDetailsSafe(
    rpId: string | undefined,
    userId: string | undefined,
    name: string,
    displayName: string,
): Promise<void> {
    const pk = getPk();
    if (!pk || typeof pk.signalCurrentUserDetails !== "function") return;
    if (!rpId || !isValidBase64Url(userId)) return;
    try {
        await pk.signalCurrentUserDetails({ rpId, userId, name, displayName });
    } catch (err) {
        console.warn("signalCurrentUserDetails warning:", err);
    }
}

export function suggestPasskeyName(): string {
    if (typeof navigator === "undefined") return "Passkey";
    const ua = navigator.userAgent;
    if (/iPhone/i.test(ua)) return "iPhone";
    if (/iPad/i.test(ua)) return "iPad";
    if (/Macintosh|Mac OS X/i.test(ua)) return "Mac";
    if (/Android/i.test(ua)) return "Android";
    if (/Windows/i.test(ua)) return "Windows";
    if (/Linux/i.test(ua)) return "Linux";
    return "Passkey";
}
