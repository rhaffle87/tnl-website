import type { Block } from "@/lib/types/types";

// Forms and dynamic catalogues have shared DOM IDs and one source of state.
// Duplicating their CMS markers keeps the first visible position per document.
const singletonTypes = new Set(["activity_tabs", "publication_list", "contact_form"]);

export function visibleCmsBlocks(blocks: Block[]): Block[] {
    const seen = new Set<string>();
    return (Array.isArray(blocks) ? blocks : []).filter(block => {
        if (!block || typeof block !== "object" || typeof block.type !== "string" || block.hidden) return false;
        if (!singletonTypes.has(block.type)) return true;
        if (seen.has(block.type)) return false;
        seen.add(block.type);
        return true;
    });
}
