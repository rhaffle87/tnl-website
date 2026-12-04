// Personal account page: 2FA and password management for the signed-in user.

import { AccountSecurity } from "@/components/admin/AccountSecurity";
import { AdminPageHeader } from "@/pages/admin/AdminUI";
import { useAdminT } from "@/lib/i18n/admin-i18n";

export function AccountPage() {
    const t = useAdminT();
    return (
        <div data-testid="admin-account-page" className="max-w-3xl space-y-6">
            <AdminPageHeader
                title={t("adminAccount")}
                description="Manage your password, two-factor authentication, and active session security."
            />
            <AccountSecurity />
        </div>
    );
}
