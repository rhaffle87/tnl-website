import { Suspense, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { LazyMotion, MotionConfig } from "motion/react";
import { Toaster } from "@/components/ui/sonner";
import RouteErrorBoundary from "@/components/RouteErrorBoundary";
import { lazyWithRetry as lazy } from "@/lib/utils/lazy";
import { useMe } from "@/lib/api/hooks";
import { canAccessScope } from "@/lib/auth/rbac";
import type { AuthUser } from "@/lib/types/types";
import SiteLayout, { LocaleProvider } from "@/components/site/SiteLayout";
import { useLocale } from "@/lib/i18n/i18n";
import Home from "@/pages/Home";

const loadMotionFeatures = () => import("@/lib/motion/features").then((m) => m.default);
const AdminLocaleRoute = lazy(() => import("@/lib/i18n/AdminLocaleRoute"));

// Public secondary routes — code-split to keep initial landing bundle light
const MemberPage = lazy(() => import("@/pages/MemberPage"));
const ActivityPage = lazy(() => import("@/pages/ActivityPage"));
const EventDetailPage = lazy(() => import("@/pages/EventDetailPage"));
const EventAnnouncementPage = lazy(() => import("@/pages/EventAnnouncementPage"));
const NewsPage = lazy(() => import("@/pages/NewsPage"));
const NewsArticlePage = lazy(() => import("@/pages/NewsPage").then((m) => ({ default: m.NewsArticlePage })));
const PublicationsPage = lazy(() => import("@/pages/PublicationsPage"));
const ContactPage = lazy(() => import("@/pages/ContactPage"));
const OpenHousePage = lazy(() => import("@/pages/OpenHousePage"));
const DynamicCmsPage = lazy(() => import("@/pages/UtilityPages").then((m) => ({ default: m.DynamicCmsPage })));
const NotFoundPage = lazy(() => import("@/pages/UtilityPages").then((m) => ({ default: m.NotFoundPage })));
const PrivacyPage = lazy(() => import("@/pages/UtilityPages").then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import("@/pages/UtilityPages").then((m) => ({ default: m.TermsPage })));
const VerifyPage = lazy(() => import("@/pages/UtilityPages").then((m) => ({ default: m.VerifyPage })));

// Admin routes — code-split so public visitors never download CMS logic
const AdminLogin = lazy(() => import("@/pages/admin/AdminLogin"));
const AdminPasswordReset = lazy(() => import("@/pages/admin/AdminLogin").then((m) => ({ default: m.AdminPasswordReset })));
const AdminEmailConfirm = lazy(() => import("@/pages/admin/AdminLogin").then((m) => ({ default: m.AdminEmailConfirm })));
const AdminInviteAccept = lazy(() => import("@/pages/admin/AdminLogin").then((m) => ({ default: m.AdminInviteAccept })));
const AdminLayout = lazy(() => import("@/pages/admin/AdminLayout"));
const AdminDashboard = lazy(() => import("@/pages/admin/AdminDashboard"));
const AuditLogPage = lazy(() => import("@/pages/admin/AdminDashboard").then((m) => ({ default: m.AuditLogPage })));
const MaintainerGuidePage = lazy(() => import("@/pages/admin/AdminDashboard").then((m) => ({ default: m.MaintainerGuidePage })));
const ReviewQueuePage = lazy(() => import("@/pages/admin/AdminDashboard").then((m) => ({ default: m.ReviewQueuePage })));
const ContentManager = lazy(() => import("@/pages/admin/ContentManager"));
const ContentEditor = lazy(() => import("@/pages/admin/ContentEditor"));
const PagesList = lazy(() => import("@/pages/admin/PagesList"));
const LabPhotosPage = lazy(() => import("@/pages/admin/LabConsentScreens").then((m) => ({ default: m.LabPhotosPage })));
const PublicationImportPage = lazy(() => import("@/pages/admin/LabConsentScreens").then((m) => ({ default: m.PublicationImportPage })));
const ApiKeysPage = lazy(() => import("@/pages/admin/screens/ApiKeysPage").then((m) => ({ default: m.ApiKeysPage })));
const InboxPage = lazy(() => import("@/pages/admin/screens/InboxPage").then((m) => ({ default: m.InboxPage })));
const MediaLibrary = lazy(() => import("@/pages/admin/screens/MediaLibraryPage").then((m) => ({ default: m.MediaLibrary })));
const RegistrarPage = lazy(() => import("@/pages/admin/screens/RegistrarPage").then((m) => ({ default: m.RegistrarPage })));
const SettingsPage = lazy(() => import("@/pages/admin/screens/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const ThemePage = lazy(() => import("@/pages/admin/screens/ThemePage").then((m) => ({ default: m.ThemePage })));
const AccountPage = lazy(() => import("@/pages/admin/screens/AccountPage").then((m) => ({ default: m.AccountPage })));
const UsersPage = lazy(() => import("@/pages/admin/screens/UsersPage").then((m) => ({ default: m.UsersPage })));

function RouteFallback() {
    return (
        <div className="flex min-h-[calc(100dvh-73px)] items-center justify-center p-8" aria-live="polite" aria-busy="true">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--gsm-primary)] border-t-transparent" />
        </div>
    );
}

function RequireRole({ roles, scope, children }: { roles: AuthUser["role"][]; scope?: string; children: ReactNode }) {
    const { locale } = useLocale();
    const { data: user, isLoading, isError, error, refetch } = useMe();
    if (isLoading) return <RouteFallback />;
    if (isError) {
        if ((error as { status?: number } | null)?.status === 401) {
            return <Navigate to="/admin/login" replace />;
        }
        return (
            <div role="alert" className="mx-auto max-w-md rounded-xl border border-[var(--tnl-border)] bg-[var(--tnl-surface)] p-6 text-center">
                <p className="text-sm text-[var(--tnl-body)]">
                    {locale === "id"
                        ? "Tidak dapat memverifikasi izin akses Anda saat ini."
                        : "Unable to verify your permissions right now."}
                </p>
                <button type="button" onClick={() => void refetch()} className="tnl-btn tnl-btn-primary mt-4">
                    {locale === "id" ? "Coba lagi" : "Try again"}
                </button>
            </div>
        );
    }
    if (!user) return <Navigate to="/admin/login" replace />;
    if (!roles.includes(user.role) || !canAccessScope(user, scope)) return <Navigate to="/admin" replace />;
    return <>{children}</>;
}

export default function App() {
    return (
        <LocaleProvider>
            <LazyMotion features={loadMotionFeatures} strict>
                <MotionConfig reducedMotion="user">
                <RouteErrorBoundary>
                <Suspense fallback={<RouteFallback />}>
                    <Routes>
                    {/* Admin — TNL Studio */}
                    <Route element={<AdminLocaleRoute />}>
                    <Route path="/admin/login" element={<AdminLogin />} />
                    <Route path="/admin/reset-password" element={<AdminPasswordReset />} />
                    <Route path="/admin/confirm-email" element={<AdminEmailConfirm />} />
                    <Route path="/admin/invite/:token" element={<AdminInviteAccept />} />
                    <Route path="/admin" element={<AdminLayout />}>
                        <Route index element={<AdminDashboard />} />
                        <Route path="pages" element={<RequireRole roles={["super_admin", "editor"]} scope="pages"><PagesList /></RequireRole>} />
                        <Route path="content/:resource" element={<RequireRole roles={["super_admin", "editor", "contributor", "viewer"]}><ContentManager /></RequireRole>} />
                        <Route path="content/:resource/new" element={<RequireRole roles={["super_admin", "editor", "contributor"]}><ContentEditor /></RequireRole>} />
                        <Route path="content/:resource/:id" element={<RequireRole roles={["super_admin", "editor", "contributor", "viewer"]}><ContentEditor /></RequireRole>} />
                        <Route path="publications/import" element={<RequireRole roles={["super_admin", "editor", "contributor"]} scope="publications"><PublicationImportPage /></RequireRole>} />
                        <Route path="media" element={<RequireRole roles={["super_admin", "editor", "contributor"]} scope="media"><MediaLibrary /></RequireRole>} />
                        <Route path="lab-photos" element={<RequireRole roles={["super_admin", "editor"]} scope="lab-photos"><LabPhotosPage /></RequireRole>} />
                        <Route path="registrations" element={<RequireRole roles={["super_admin", "editor", "registrar"]} scope="registrations"><RegistrarPage /></RequireRole>} />
                        <Route path="inbox" element={<RequireRole roles={["super_admin", "editor", "registrar"]} scope="messages"><InboxPage /></RequireRole>} />
                        <Route path="review" element={<RequireRole roles={["super_admin", "editor", "contributor", "viewer"]}><ReviewQueuePage /></RequireRole>} />
                        <Route path="theme" element={<RequireRole roles={["super_admin", "editor"]} scope="theme"><ThemePage /></RequireRole>} />
                        <Route path="settings" element={<RequireRole roles={["super_admin", "editor"]} scope="settings"><SettingsPage /></RequireRole>} />
                        <Route path="account" element={<AccountPage />} />
                        <Route path="users" element={<RequireRole roles={["super_admin"]}><UsersPage /></RequireRole>} />
                        <Route path="api-keys" element={<RequireRole roles={["super_admin"]}><ApiKeysPage /></RequireRole>} />
                        <Route path="audit" element={<RequireRole roles={["super_admin", "editor", "registrar", "viewer"]}><AuditLogPage /></RequireRole>} />
                        <Route path="guide" element={<MaintainerGuidePage />} />
                    </Route>
                    </Route>

                    {/* Public site */}
                    <Route element={<SiteLayout />}>
                        <Route path="/" element={<Home />} />
                        <Route path="/member" element={<MemberPage />} />
                        <Route path="/activity" element={<ActivityPage />} />
                        <Route path="/activity/events/:slug" element={<EventDetailPage />} />
                        <Route path="/activity/events/:slug/announcement" element={<EventAnnouncementPage />} />
                        <Route path="/announcement/:slug" element={<EventAnnouncementPage />} />
                        <Route path="/open-house" element={<OpenHousePage />} />
                        <Route path="/news" element={<NewsPage />} />
                        <Route path="/news/:slug" element={<NewsArticlePage />} />
                        <Route path="/publications" element={<PublicationsPage />} />
                        <Route path="/contact" element={<ContactPage />} />
                        <Route path="/terms" element={<TermsPage />} />
                        <Route path="/privacy" element={<PrivacyPage />} />
                        <Route path="/verify" element={<VerifyPage />} />
                        <Route path="/verify/:code" element={<VerifyPage />} />
                        <Route path="/p/:slug" element={<DynamicCmsPage />} />
                        <Route path="*" element={<NotFoundPage />} />
                    </Route>
                </Routes>
            </Suspense>
            </RouteErrorBoundary>
            </MotionConfig>
            </LazyMotion>
            <Toaster richColors />
        </LocaleProvider>
    );
}
