// Personal account page: 2FA and password management for the signed-in user.

import { AccountSecurity } from "@/components/admin/AccountSecurity";

export function AccountPage() {
    return (
        <div data-testid="admin-account-page" className="max-w-3xl">
            <AccountSecurity />
        </div>
    );
}
