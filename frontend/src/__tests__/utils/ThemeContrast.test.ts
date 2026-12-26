import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const css = readFileSync("src/index.css", "utf8");
const lum=(h:string)=>{const rgb=h.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4); return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
describe("Semantic interactive text palette",()=>{
 it.each([[":root","#F1F3EE"],[".dark","#101312"]])("provides legible link text on %s surfaces",(scope,bg)=>{
  const block=css.slice(css.indexOf(`${scope} {`)).split("\n}")[0];
  const token=block.match(/--tnl-link:\s*(?:var\([^,]+,\s*)?(#[0-9a-f]{6})/i)?.[1];
  expect(token,"interactive text must not reuse dark button fill").toBeDefined();
  const ratio=(Math.max(lum(token!),lum(bg))+.05)/(Math.min(lum(token!),lum(bg))+.05);
  expect(ratio).toBeGreaterThanOrEqual(4.5);
 });
 it("keeps theme-surface hero headings readable inside editorial CMS pages",()=>{
  const hero=readFileSync("src/components/site/signal-editorial.css","utf8");
  expect(hero).toMatch(/\.signal-hero\s*\{[^}]*--hero-surface:\s*var\(--gsm-bg-elevated\)/);
  expect(hero).toMatch(/\.signal-hero\s*\{[^}]*--hero-ink:\s*var\(--gsm-text-primary\)/);
  expect(hero).toMatch(/\.signal-hero h1,\s*\.editorial-content \.signal-hero h1\s*\{\s*color:\s*var\(--hero-ink\)/);
 });
 it("pairs configurable contact control backgrounds with semantic foregrounds",()=>{
  const content=readFileSync("src/pages/editorial-content.css","utf8");
  for(const selector of ['[aria-pressed="true"]','[data-testid="map-get-directions"]']){
   const rule=content.slice(content.indexOf(selector)).split("}")[0];
   expect(rule).toContain("background: var(--primary)");
   expect(rule).toContain("color: var(--primary-foreground)");
  }
 });
 it("keeps outline hover text independent from background fill",()=>{
  expect(css).toMatch(/\.tnl-btn-outline:hover[^}]*color:\s*var\(--tnl-link\)/);
 });
 it("isolates dynamic light surfaces so dark mode retains high-contrast obsidian and elevated surfaces",()=>{
  const rootBlock=css.slice(css.indexOf(":root {")).split("\n}")[0];
  const darkBlock=css.slice(css.indexOf(".dark {")).split("\n}")[0];
  expect(rootBlock).toContain("--tnl-surface: var(--tnl-surface-light");
  expect(rootBlock).toContain("--tnl-body: var(--tnl-body-light");
  expect(darkBlock).toContain("--tnl-surface: var(--gsm-bg-surface)");
  expect(darkBlock).toContain("--tnl-body: var(--gsm-text-secondary)");
 });
 it("lightens dark-mode accent text so a muted CMS accent still passes AA",()=>{
  const darkBlock=css.slice(css.indexOf(".dark {")).split("\n}")[0];
  const token=darkBlock.match(/--tnl-tan-text:\s*([^;]+);/)?.[1] ?? "";
  expect(token).toContain("color-mix");
  expect(token).toContain("white");
  expect(token).not.toMatch(/^var\(--gsm-accent/);
 });
 it("uses a dark-mode emerald token that clears AA on recessed surfaces",()=>{
  const darkBlock=css.slice(css.indexOf(".dark {")).split("\n}")[0];
  const token=darkBlock.match(/--gsm-emerald:\s*([^;]+);/)?.[1] ?? "";
  expect(token).toBe("#7FAE8D");
 });
 it("keeps dark placeholders at full token opacity",()=>{
  const darkBlock=css.slice(css.indexOf(".dark {")).split("\n}")[0];
  expect(darkBlock).toMatch(/::placeholder\s*\{[^}]*opacity:\s*1/);
 });
 it("opts body copy into prettier wrapping to avoid orphan words",()=>{
  expect(css).toMatch(/\bp\s*\{[^}]*text-wrap:\s*pretty/);
 });
 it("defines mixed emerald text tokens and accessible dark input border contrast",()=>{
  const rootBlock=css.slice(css.indexOf(":root {")).split("\n}")[0];
  const darkBlock=css.slice(css.indexOf(".dark {")).split("\n}")[0];
  expect(rootBlock).toMatch(/--tnl-emerald-text:\s*color-mix/);
  expect(darkBlock).toMatch(/--tnl-emerald-text:\s*color-mix/);
  const darkBorderMatch=darkBlock.match(/--gsm-border-input:\s*rgba\([^)]*,\s*([\d.]+)\)/);
  expect(darkBorderMatch).not.toBeNull();
  expect(Number(darkBorderMatch?.[1])).toBeGreaterThanOrEqual(0.3);
 });
 it("avoids dark-mode unreadable --tnl-green foreground text across primary admin screens",()=>{
  for(const rel of [
   "src/pages/admin/AdminDashboard.tsx",
   "src/pages/admin/AdminLayout.tsx",
   "src/pages/admin/screens/RegistrarPage.tsx",
   "src/components/admin/media/MediaPickerModal.tsx",
  ]){
   const source=readFileSync(rel,"utf8");
   expect(source,rel).not.toMatch(/text-\[var\(--tnl-green\)\]|color:\s*["']var\(--tnl-green\)["']/);
  }
 });
 it("routes light emerald through --gsm-emerald-light so runtime tokens never clobber dark AA emerald",()=>{
  const rootBlock=css.slice(css.indexOf(":root {")).split("\n}")[0];
  expect(rootBlock).toContain("--gsm-emerald: var(--gsm-emerald-light, #5D8A6B)");
  const themeTs=readFileSync("src/lib/theme/theme.ts","utf8");
  const bootstrap=readFileSync("public/theme-bootstrap.js","utf8");
  for(const src of [themeTs,bootstrap]){
   expect(src).toContain("--gsm-emerald-light");
   expect(src).not.toMatch(/setProperty\(["']--gsm-emerald["']/);
   for(const prop of ["--gsm-primary","--gsm-obsidian","--gsm-accent","--gsm-accent-hover","--tnl-tan-text-light","--tnl-surface-light","--tnl-border-light","--tnl-body-light","--tnl-green-hover"]){
    expect(src).toContain(prop);
   }
  }
 });
 it("keeps AdminLogin unified on useThemeMode and avoids low-contrast accent text or dark-invisible black borders",()=>{
  expect(readFileSync("src/pages/admin/AdminLogin.tsx","utf8")).toContain("useThemeMode");
  for(const rel of [
   "src/components/site/Primitives.tsx",
   "src/components/site/ContactForm.tsx",
   "src/pages/ContactPage.tsx",
   "src/components/admin/media/InlineMediaField.tsx",
   "src/components/admin/media/MediaPickerModal.tsx",
   "src/components/admin/media/MultiMediaField.tsx",
   "src/pages/admin/screens/MediaLibraryPage.tsx",
   "src/pages/admin/screens/RegistrarPage.tsx",
   "src/pages/admin/screens/SettingsPage.tsx",
  ]){
   const source=readFileSync(rel,"utf8");
   expect(source,rel).not.toMatch(/text-\[var\(--(?:gsm-accent|gsm-primary)\)\]|text-\[var\(--tnl-tan\)\]/);
   expect(source,rel).not.toMatch(/\bbg-black\/(?:5|10)\b|\bborder-black\/10\b/);
  }
 });
});
