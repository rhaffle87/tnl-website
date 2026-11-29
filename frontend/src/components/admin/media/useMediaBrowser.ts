import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api/api";
import { useAdminT, type AdminStringKey } from "@/lib/i18n/admin-i18n";
import type { MediaAsset } from "@/lib/types/types";

export const MEDIA_FOLDERS = [
    { value: "all", label: "adminMediaFolderAll" as AdminStringKey },
    { value: "events", label: "adminMediaFolderEvents" as AdminStringKey },
    { value: "members", label: "adminMediaFolderMembers" as AdminStringKey },
    { value: "posts", label: "adminMediaFolderPosts" as AdminStringKey },
    { value: "partners", label: "adminMediaFolderPartners" as AdminStringKey },
    { value: "practicum", label: "adminMediaFolderTraining" as AdminStringKey },
    { value: "equipment", label: "adminMediaFolderEquipment" as AdminStringKey },
    { value: "pages", label: "adminMediaFolderPages" as AdminStringKey },
    { value: "general", label: "adminMediaFolderGeneral" as AdminStringKey },
];

export function formatMediaBytes(bytes?: number): string {
    if (!bytes || bytes <= 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

interface MediaResponse {
    items: MediaAsset[];
    folders: string[];
    total: number;
    limit: number;
    offset: number;
}

export function useMediaBrowser({
    open = true,
    defaultFolder = "all",
    accept = "all",
    pageSize = 48,
}: {
    open?: boolean;
    defaultFolder?: string;
    accept?: "image" | "document" | "all";
    pageSize?: number;
} = {}) {
    const t = useAdminT();
    const [searchQuery, setSearchQuery] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");
    const [folder, setFolder] = useState(defaultFolder || "all");
    const [kind, setKind] = useState(accept === "all" ? "all" : accept);
    const [offset, setOffset] = useState(0);
    const [allItems, setAllItems] = useState<MediaAsset[]>([]);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchQuery), 250);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        if (open && defaultFolder && defaultFolder !== "all") setFolder(defaultFolder);
    }, [open, defaultFolder]);

    useEffect(() => {
        setOffset(0);
    }, [folder, debouncedSearch, kind, open]);

    const query = useQuery<MediaResponse>({
        queryKey: ["admin", "media", "browser", folder, debouncedSearch, kind, pageSize, offset],
        queryFn: () => {
            const params = new URLSearchParams();
            if (folder && folder !== "all") params.set("folder", folder);
            if (debouncedSearch.trim()) params.set("q", debouncedSearch.trim());
            if (kind && kind !== "all") params.set("kind", kind);
            params.set("limit", String(pageSize));
            if (offset > 0) params.set("offset", String(offset));
            return apiGet<MediaResponse>(`/admin/media?${params.toString()}`);
        },
        enabled: open,
        retry: false,
    });

    useEffect(() => {
        const page = query.data?.items ?? [];
        setAllItems((previous) => offset === 0 ? page : [...previous, ...page.filter((item) => !previous.some((old) => old.id === item.id))]);
    }, [query.data, offset]);

    const items = allItems;
    const total = query.data?.total ?? items.length;

    return {
        t,
        items,
        total,
        folder,
        setFolder,
        kind,
        setKind,
        searchQuery,
        setSearchQuery,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
        isRefetching: query.isRefetching,
        hasMore: items.length < total,
        loadMore: () => setOffset((current) => current + pageSize),
    };
}
