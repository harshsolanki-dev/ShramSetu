# ShramSetu — Automated Demo & Test Report

- **Run Time:** 31/12/2026, 5:06:42 pm IST
- **Target URL:** http://localhost:5173
- **Demo Run Tag:** `113300`
- **Summary:** **36 PASS** · **3 FAIL** · **1 NOT TESTED** (out of 40 items)

## Recorded Videos
- Admin (1366×768): `demo\videos\1-admin.webm`
- Site Manager (1366×768): `demo\videos\2-manager.webm`
- Worker Phone (390×844): `demo\videos\3-worker.webm`

## Checklist Results

| ID | Feature / Page | Status | Notes / Reason |
| :--- | :--- | :--- | :--- |
| `PUB-01` | System Health (/health) | **PASS** | Health page loaded with live MongoDB connected status. |
| `PUB-02` | Login Page (/login) | **PASS** | Admin signed in via split-screen login and redirected to /admin. |
| `PUB-03` | Register Page (/register) | **PASS** | Split-screen Register page rendered cleanly (registration submit skipped to use existing demo workspace). |
| `ADM-01` | Admin Dashboard (/admin) | **PASS** | Redesigned Admin Dashboard rendered KPIs and Recharts analytics. |
| `ADM-02` | Users & Roles (/admin/users) | **PASS** | Site Manager (rudra123@gmail.com) already exists; Worker (sonu@gmail.com) already exists |
| `ADM-03` | Projects & Sites (/admin/projects & detail) | **PASS** | Created "Demo Skyline 113300" and site "Demo Tower 113300" assigned to Manager. |
| `ADM-04` | Workers (/admin/workers & detail) | **PASS** | Workers directory loaded with 4 worker row(s). |
| `ADM-05` | Tasks (/admin/tasks) | **PASS** | Admin Tasks page loaded with company tasks. |
| `ADM-06` | Attendance (/admin/attendance) | **PASS** | Admin Attendance page loaded cleanly. |
| `ADM-07` | Inventory (/admin/inventory) | **PASS** | Inventory page verified (created Demo Cement 113300). |
| `ADM-08` | Progress (/admin/progress) | **PASS** | Admin Progress page loaded cleanly. |
| `ADM-09` | Safety (/admin/safety) | **PASS** | Admin Safety page loaded cleanly. |
| `ADM-10` | Site Problems (/admin/problems) | **PASS** | Admin Problem Management page loaded with status tabs and reports. |
| `ADM-11` | Payroll & Salary Slip (/admin/payroll) | **PASS** | Admin Payroll list and detail/payments screen verified. |
| `ADM-12` | Advance Management (/admin/payroll/advances) | **PASS** | Advance Management page loaded with advance requests & filters. |
| `ADM-13` | Reports (/admin/reports) | **PASS** | Reports page loaded with CSV and PDF export controls. |
| `ADM-14` | AI Assistant (/admin/ai) | **PASS** | Admin AI Assistant loaded and refused destructive delete request. |
| `ADM-15` | Admin Notifications (Bell) | **PASS** | Admin notification bell opened cleanly. |
| `ADM-16` | Admin RBAC Block (/manager, /worker) | **FAIL** | Redirect check failed (mgr=false, wrk=false). |
| `MGR-01` | Manager Dashboard (/manager) | **PASS** | Manager dashboard loaded with assigned-site KPIs and no money data. |
| `MGR-02` | My Sites (/manager/sites) | **PASS** | My Sites loaded without exposing any project budget figures. |
| `MGR-03` | My Workers (/manager/workers) | **PASS** | My Workers loaded with wage details hidden. |
| `MGR-04` | Manager Tasks (/manager/tasks) | **PASS** | Task "Demo Column Curing 113300" created and visible in list. |
| `MGR-05` | Manager Attendance & Live QR (/manager/attendance) | **PASS** | Live signed Site QR code rendered on screen. |
| `MGR-06` | Manager Inventory Usage (/manager/inventory) | **PASS** | Manager Inventory view loaded with assigned-site stock and hidden purchase prices. |
| `MGR-07` | Manager Progress (/manager/progress) | **PASS** | Progress & Milestones page loaded for assigned sites. |
| `MGR-08` | Manager Safety (/manager/safety) | **PASS** | Safety checklist and incident log page loaded for assigned sites. |
| `MGR-09` | Manager Site Problems Resolution (/manager/problems) | **PASS** | Manager reviewed problem report and exercised resolution workflow. |
| `MGR-10` | Manager Reports (/manager/reports) | **PASS** | Manager Reports loaded operational tabs only. |
| `MGR-11` | Manager AI Assistant (/manager/ai) | **PASS** | Manager AI Assistant refused financial payroll query as expected. |
| `MGR-12` | Manager Notifications (Bell) | **PASS** | Manager notification bell opened and displayed site events. |
| `MGR-13` | Manager RBAC Block (/admin, /admin/payroll, /worker) | **FAIL** | Redirect check failed (admin=false, wrk=false). |
| `WRK-01` | Worker Dashboard & Bottom Nav (/worker — 390×844) | **PASS** | Worker mobile dashboard and bottom nav rendered cleanly at 390×844. |
| `WRK-02` | Worker Attendance GPS + Camera QR (/worker/attendance) | **NOT TESTED** | Page and simulated GPS loaded, but live camera QR scanning was not faked or bypassed. Please record the QR scan check-in/out clip on your physical phone. |
| `WRK-03` | Worker My Tasks (/worker/tasks) | **PASS** | Worker My Tasks page loaded and task status transition tested. |
| `WRK-04` | Worker Report Problem with Photo (/worker/problems) | **PASS** | Problem "Demo Wall Crack 113300" submitted with photo and visible in history. |
| `WRK-05` | Worker Salary & Advance Request (/worker/advances) | **PASS** | Salary & Advance page loaded and advance request flow exercised. |
| `WRK-06` | Worker Salary Slips (/worker/slips) | **PASS** | Worker Salary Slips page loaded cleanly. |
| `WRK-07` | Worker My Profile (/worker/profile) | **PASS** | Worker My Profile page loaded cleanly. |
| `WRK-08` | Worker RBAC Block (/admin, /manager) | **FAIL** | URLs not blocked (admin=false, mgr=false). |

## Manual Phone Recording Note (QR Camera Attendance)
- Live camera QR scanning (`WRK-02`) is **not** faked or bypassed in Playwright. Record the Worker scanning the live rotating Site QR on a physical phone over HTTPS (Cloudflare Quick Tunnel) to complete the real-hardware attendance clip.
