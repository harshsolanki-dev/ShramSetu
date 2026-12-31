# ShramSetu — Automated Demo & Verification Checklist

Generated directly from `client/src/App.jsx` and `client/src/components/layout/AppLayout.jsx`.

---

## 0. Public & System Pages
- `PUB-01` **System Health (`/health`)**: Live API + MongoDB Atlas connection status (`connected`, latency).
- `PUB-02` **Login Page (`/login`)**: Split-screen branding with `shramsetu-icon.png`, email/password inputs, show/hide password toggle, optional Company Code toggle, Sign in button, Register link.
- `PUB-03` **Register Page (`/register`)**: Split-screen company workspace & Company Admin registration form (verified visually; demo uses existing company in `demo/.env`).

---

## 1. Company Admin Role (`company_admin` — 1366×768)
- `ADM-01` **Admin Dashboard (`/admin`)**: KPI cards (Active Projects, Active Workers, Today's Attendance, Month Payroll, Salary Pending, Low-Stock Items, Delayed Milestones, Overdue Tasks, Open Incidents, Open Site Problems), 4 Recharts charts, Refresh button, Open Reports CTA, Quick Page Search (`/`), Notification Bell.
- `ADM-02` **Users & Roles (`/admin/users`)**: User list table, Create User form (create demo Site Manager & Worker accounts), Reset Password action, Activate/Deactivate toggle.
- `ADM-03` **Projects & Sites (`/admin/projects` & `/admin/projects/:id`)**: Search & status filter, Add Project form (name, client, dates, budget, status), Project Detail view, Add Site form with Leaflet map + coordinates + attendance radius + assigned Site Manager, Edit/Archive actions.
- `ADM-04` **Workers (`/admin/workers` & `/admin/workers/:id`)**: Worker table with search & filters (type, site, status), Add Worker form (daily/monthly wage, assigned site, optional linked login account), Worker Detail page with wage history update.
- `ADM-05` **Tasks (`/admin/tasks`)**: Task list with filters, Create/Edit Task form, worker suggestion helper, Reopen completed task with reason.
- `ADM-06` **Attendance (`/admin/attendance`)**: Site QR screen (signed rotating 60s QR), Daily attendance list, Monthly view, Manual attendance marking/correction with required reason.
- `ADM-07` **Inventory (`/admin/inventory`)**: Material list, Add Material form, Stock by site table + low-stock warnings, Record Transaction form (opening, purchase, usage, transfer, adjustment), Transaction history with filters & Reverse action.
- `ADM-08` **Progress (`/admin/progress`)**: Site & project progress bars, Add/Edit Milestone form (title, deadline, weight, status), delayed milestone highlights.
- `ADM-09` **Safety (`/admin/safety`)**: Daily site PPE checklist form & inspection history, Incident log form (severity, corrective action, assigned person, open/closed).
- `ADM-10` **Site Problems (`/admin/problems`)**: Status tabs with counts, search & site/category filters, Report Review modal (photos, AI triage suggestion, separate Admin review & severity correction, Assign, Create Linked Repair Task, Report Chat, Verify & Close, Reopen/Reject).
- `ADM-11` **Payroll (`/admin/payroll` & `/admin/payroll/:id`)**: Generate monthly payroll, review day-wise breakdown & advance deductions, bonus/deduction entries, Recalculate draft, Approve (blocked for current Provisional month, allowed for completed past month), Reopen with reason, Record Salary Payment (partial/full) & Reverse payment, Download Salary Slip PDF.
- `ADM-12` **Advance Management (`/admin/payroll/advances`)**: All advance requests list, search & filters, Approve/Reject with reason, Record Advance Payment (Cash/UPI/Bank Transfer) marking PAID.
- `ADM-13` **Reports (`/admin/reports`)**: Report tabs (Attendance, Payroll, Payments & Advances, Inventory, Project Progress), filters, table preview, CSV & PDF download buttons.
- `ADM-14` **AI Assistant (`/admin/ai`)**: Read-only badge, example question chips, chat input & response with SafeMarkdown rendering, backend tools used badge, read-only refusal on destructive prompt.
- `ADM-15` **Notifications (Bell Icon)**: Unread badge, notification dropdown list, Mark read, Mark all read.
- `ADM-16` **RBAC Block (Admin)**: Verify Admin is redirected/blocked from `/manager` and `/worker` routes.

---

## 2. Site Manager Role (`site_manager` — 1366×768)
- `MGR-01` **Manager Dashboard (`/manager`)**: Assigned-sites-only KPIs (no money/payroll/budget data), Attendance Trend & Site Progress charts, Site Reports CTA.
- `MGR-02` **My Sites (`/manager/sites`)**: Assigned sites list only, no project budget visible.
- `MGR-03` **My Workers (`/manager/workers`)**: Workers on assigned sites only, no wage/salary details visible.
- `MGR-04` **Tasks (`/manager/tasks`)**: Create task for assigned site worker, filter tasks, reopen with reason.
- `MGR-05` **Attendance (`/manager/attendance`)**: Display live rotating Site QR for assigned site, view daily/monthly attendance, manual marking with reason.
- `MGR-06` **Inventory (`/manager/inventory`)**: View assigned-site stock, record material usage (no purchase prices visible).
- `MGR-07` **Progress (`/manager/progress`)**: View/add/update milestones on assigned sites, verify progress % updates.
- `MGR-08` **Safety (`/manager/safety`)**: Submit daily PPE checklist and log/update safety incident on assigned site.
- `MGR-09` **Site Problems (`/manager/problems`)**: Review, assign, chat, mark In Progress, and Resolve problem report (Admin-only Verify & Close button hidden/blocked).
- `MGR-10` **Reports (`/manager/reports`)**: Operational reports only (Attendance, Inventory without spend, Progress — Payroll/Payments hidden).
- `MGR-11` **AI Assistant (`/manager/ai`)**: Assigned-sites-only read-only badge, operational questions answered, financial/payroll prompt refused.
- `MGR-12` **Notifications (Bell Icon)**: Live site-scoped notifications (no money details).
- `MGR-13` **RBAC Block (Manager)**: Blocked from `/admin`, `/admin/payroll`, `/admin/payroll/advances`, `/admin/users`, and `/worker`.

---

## 3. Worker Role (`worker` — Phone Viewport 390×844)
- `WRK-01` **Worker Dashboard (`/worker`)**: Mobile-friendly layout, quick links, mobile bottom navigation bar (`Home`, `Attend`, `Tasks`, `Report`, `Pay`), Notification Bell.
- `WRK-02` **Attendance (`/worker/attendance`)**: Assigned site info, simulated GPS location at site, camera QR scanner check-in & check-out (if live camera QR decoding cannot be automated without bypassing, marked `NOT TESTED` for manual phone recording).
- `WRK-03` **My Tasks (`/worker/tasks`)**: View assigned tasks, update status `Assigned → In Progress → Completed`.
- `WRK-04` **Report Problem (`/worker/problems`)**: Submit new site problem report with title, category, description, and uploaded photo; view AI triage suggestion and Report Chat.
- `WRK-05` **Salary & Advance (`/worker/advances`)**: View current month earned salary, remaining balance, submit new Advance Request, view request status & history.
- `WRK-06` **Salary Slips (`/worker/slips`)**: View own approved salary slips and download PDF button.
- `WRK-07` **My Profile (`/worker/profile`)**: View own worker profile details.
- `WRK-08` **RBAC Block (Worker)**: Blocked from `/admin`, `/admin/users`, `/admin/payroll`, `/manager`, and `/manager/sites`.
