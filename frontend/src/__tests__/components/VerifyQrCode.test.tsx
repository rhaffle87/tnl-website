import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { encodeQrMatrix, VerifyQrCode } from "@/components/site/VerifyQrCode";

describe("VerifyQrCode", () => {
    it("encodes valid ISO/IEC 18004 matrix dimensions and finder patterns", () => {
        const matrix = encodeQrMatrix("https://labtnl.site/verify/TNL-2026-DEMO");
        const n = matrix.length;
        // Versions 1..6 satisfy 17 + 4*version
        expect([21, 25, 29, 33, 37, 41]).toContain(n);
        // Top-left finder corner (0,0) and inner center (3,3) are dark; ring (1,1) is light
        expect(matrix[0][0]).toBe(true);
        expect(matrix[3][3]).toBe(true);
        expect(matrix[1][1]).toBe(false);
        // Top-right and bottom-left finder centers are dark
        expect(matrix[3][n - 4]).toBe(true);
        expect(matrix[n - 4][3]).toBe(true);
    });

    it("renders an accessible crisp SVG with quiet zone", () => {
        render(<VerifyQrCode value="https://labtnl.site/verify/ABC-123" label="QR code for ABC-123" size={120} />);
        const svg = screen.getByRole("img", { name: "QR code for ABC-123" });
        expect(svg).toHaveAttribute("shape-rendering", "crispEdges");
        expect(svg).toHaveAttribute("width", "120");
        expect(svg.querySelector("rect")).toHaveAttribute("fill", "#ffffff");
        expect(svg.querySelector("path")?.getAttribute("d")).toBeTruthy();
    });
});
