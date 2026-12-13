import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

function invalidateSessionOn401(error: unknown, queryKey?: readonly unknown[]) {
    if (
        !(error instanceof Error) ||
        error.name !== "ApiError" ||
        (error as { status?: unknown }).status !== 401
    ) {
        return;
    }
    if (queryKey && queryKey[0] === "auth" && queryKey[1] === "me") return;
    queryClient.removeQueries({ queryKey: ["admin"] });
    queryClient.setQueryData(["auth", "me"], null);
    void queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
}

// Exported so lib/session can wipe it at session boundaries — cached data outlives logout.
export const queryClient = new QueryClient({
    queryCache: new QueryCache({
        onError: (error, query) => invalidateSessionOn401(error, query.queryKey),
    }),
    mutationCache: new MutationCache({
        onError: (error) => invalidateSessionOn401(error),
    }),
});
