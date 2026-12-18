import { Outlet } from "react-router-dom";
import { AdminLocaleProvider } from "@/lib/i18n/admin-i18n";

export default function AdminLocaleRoute() {
    // Pathless layout route: admin copy loads lazily on /admin/* without
    // bloating the public entry bundle with Studio-only string dictionaries.
    return (
        <AdminLocaleProvider>
            <Outlet />
        </AdminLocaleProvider>
    );
}
