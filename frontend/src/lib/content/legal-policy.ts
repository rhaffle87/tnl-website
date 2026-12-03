import type { Block, PageDoc } from "@/lib/types/types";

export function legalCmsContent(page: Partial<Pick<PageDoc, "title" | "title_id" | "blocks">> | undefined, locale: "en" | "id") {
    const blocks = page?.blocks ?? [];
    const hero = blocks.find((block) => !block.hidden && block.type === "inner_hero");
    const title = locale === "id"
        ? hero?.props.title_id ?? hero?.props.title ?? page?.title_id ?? page?.title
        : hero?.props.title ?? hero?.props.title_id ?? page?.title ?? page?.title_id;
    const description = locale === "id"
        ? hero?.props.description_id ?? hero?.props.description
        : hero?.props.description ?? hero?.props.description_id;
    const authoredBlocks: Block[] = blocks.filter((block) =>
        !block.hidden &&
        (block.type === "rich_text" || block.type === "html") &&
        (typeof block.props.html === "string" || typeof block.props.html_id === "string")
    );
    return {
        title: typeof title === "string" ? title.trim() : "",
        description: typeof description === "string" ? description.trim() : "",
        blocks: authoredBlocks,
    };
}

