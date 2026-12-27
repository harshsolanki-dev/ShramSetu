# ShramSetu — Architecture, MongoDB Schema & Role Permissions

> **Stack:** React + Vite, Tailwind CSS v4, shadcn/ui (JavaScript only), Node.js, Express 5, MongoDB, Mongoose, JWT & bcrypt (Module 1).  
> **Planned additions:** Socket.IO, Recharts, Leaflet, Gemini API (read-only).

---

## 1. System Architecture

```mermaid
flowchart LR
  subgraph Client["Frontend (client/) — React + Vite"]
    UI["Pages & shadcn/ui Components"]
    API["API Client (fetch + JWT later)"]
    Maps["Leaflet (Maps / Geofence - later)"]
    Charts["Recharts (Dashboards - later)"]
    WS["Socket.IO Client (Live Alerts - later)"]
  end

  subgraph Server["Backend (server/) — Node.js + Express"]
    MW["Middleware: Helmet, CORS, Auth/RBAC (later), Error Handler"]
    Routes["REST Routes (/api/*)"]
    Controllers["Controllers (Request / Response)"]
    Services["Services (Business Logic & Calculations)"]
    Models["Mongoose Models"]
  end

  subgraph Data["Database & External Services"]
    DB[("MongoDB")]
    AI["Gemini API (Read-only explanation - later)"]
  end

  UI --> API
  Maps --> UI
  Charts --> UI
  WS -.-> Server
  API -->|HTTPS JSON| MW
  MW --> Routes --> Controllers --> Services --> Models --> DB
  Services -.->|Aggregated figures only| AI
```

### Core Architectural Rules
1. **Multi-tenant isolation:** Every business collection stores `companyId`. The server reads `companyId` from the authenticated user's token (never trusting `companyId` from the request body) and filters every query with it.
2. **Server-side authorization:** UI hides forbidden buttons for UX, but the Express middleware enforces role + site ownership on every endpoint.
3. **Backend calculates all numbers:** Attendance hours, geofence distance, payroll gross/deductions/net, inventory stock, and dashboard reports are computed strictly in backend services.
4. **Read-only AI Assistant:** The backend runs safe, company-scoped MongoDB aggregations first, passes only those calculated summaries to Gemini, and Gemini explains them in plain English—never writing to the database or inventing figures.

---

## 2. Planned Folder Structure

```text
ShramSetu/
├── README.md
├── .gitignore
├── docs/
│   └── ARCHITECTURE.md          # This blueprint
│
├── client/                      # React + Vite (JavaScript only)
│   ├── .env.example
│   ├── components.json          # shadcn/ui config (tsx: false)
│   ├── index.html
│   ├── jsconfig.json            # @/* path alias
│   ├── package.json
│   ├── vite.config.js           # Tailwind v4 + /api dev proxy
│   └── src/
│       ├── index.css            # Tailwind v4 + theme tokens
│       ├── main.jsx
│       ├── App.jsx              # Health-check setup page (today)
│       ├── lib/
│       │   ├── api.js           # Backend fetch helper
│       │   └── utils.js         # cn() class helper for shadcn/ui
│       ├── components/          # Added as modules are built
│       │   ├── ui/              # shadcn/ui primitives (Button, Card, etc.)
│       │   └── layout/          # Sidebar, Header, ProtectedRoute
│       ├── context/             # AuthContext, SocketContext (later)
│       ├── hooks/               # Custom React hooks (later)
│       └── pages/               # One folder per module (later)
│
└── server/                      # Node.js + Express + Mongoose
    ├── .env.example
    ├── package.json
    └── src/
        ├── server.js            # Entry point, DB connect, graceful shutdown
        ├── app.js               # Express middleware & route mounting
        ├── config/
        │   ├── env.js           # Environment variable parsing
        │   └── db.js            # Mongoose connection + ping helper
        ├── routes/
        │   └── health.routes.js # GET /api/health (today)
        ├── middleware/          # auth, authorizeRoles, validate, error (later)
        ├── models/              # Mongoose schemas (later)
        ├── controllers/         # Thin HTTP handlers (later)
        ├── services/            # Payroll, Stock, Attendance, AI logic (later)
        ├── sockets/             # Socket.IO handlers (later)
        └── utils/               # Geofence math, date helpers, QR helpers (later)
```

---

## 3. MongoDB Collections Design

> **Conventions**
> - Every collection uses `{ timestamps: true }` (`createdAt`, `updatedAt`).
> - Every business collection (all except `companies`) has `companyId: ObjectId (ref: companies, required)`.
> - Money values use `Number` (rounded to 2 decimal places in service layer) or `Decimal128` if strict paise precision is needed later. Keep one currency per company (`INR` default).
> - Geo coordinates follow GeoJSON order: `[longitude, latitude]`.

### 3.1 `companies` (Root tenant)
| Field | Type | Notes |
| --- | --- | --- |
| `name` | `String` (req) | Company name |
| `code` | `String` (req, unique) | Short company code (e.g. `SHRM01`) |
| `email`, `phone`, `address` | `String` | Contact info |
| `gstNumber` | `String` | Optional tax ID |
| `logoUrl` | `String` | Optional logo |
| `settings` | `Object` | `{ defaultShiftHours: 8, defaultGeofenceMeters: 150, currency: 'INR', timezone: 'Asia/Kolkata' }` |
| `status` | `String` | `'active' \| 'suspended'` |

Indexes: `{ code: 1 }` unique.

### 3.2 `users` (Authentication & roles)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `name` | `String` (req) | Full name |
| `email` | `String` (req) | Lowercased login email |
| `phone` | `String` | Optional phone |
| `passwordHash` | `String` (req, `select: false`) | bcrypt hash |
| `role` | `String` (req) | `'company_admin' \| 'site_manager' \| 'worker'` |
| `assignedSiteIds` | `[ObjectId]` | ref `sites` (for `site_manager` scoping) |
| `workerId` | `ObjectId` | optional ref `workers` (if `role === 'worker'`) |
| `isActive` | `Boolean` | Default `true` |
| `lastLoginAt` | `Date` | Last successful login |

Indexes: `{ companyId: 1, email: 1 }` unique, `{ companyId: 1, role: 1 }`, `{ workerId: 1 }` sparse.

*(Why separate `users` and `workers`? Workers can be added on-site for attendance/payroll immediately without forcing every worker to have an app login.)*

### 3.3 `projects`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `name` | `String` (req) | Project name |
| `code` | `String` (req) | Project code |
| `clientName` | `String` | Client / owner |
| `description` | `String` | Scope summary |
| `startDate`, `expectedEndDate` | `Date` | Schedule |
| `budget` | `Number` | Planned budget |
| `status` | `String` | `'planned' \| 'active' \| 'on_hold' \| 'completed' \| 'cancelled'` |
| `createdBy` | `ObjectId` | ref `users` |

Indexes: `{ companyId: 1, code: 1 }` unique, `{ companyId: 1, status: 1 }`.

### 3.4 `sites`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `projectId` | `ObjectId` (req) | ref `projects` |
| `name` | `String` (req) | Site name |
| `code` | `String` (req) | Site code |
| `address` | `String` | Human-readable address |
| `location` | `GeoJSON Point` | `{ type: 'Point', coordinates: [lng, lat] }` |
| `geofenceRadiusMeters` | `Number` | Default `150` |
| `qrTokenHash` | `String` | Active rotating QR secret hash |
| `qrExpiresAt` | `Date` | QR expiry timestamp |
| `managerIds` | `[ObjectId]` | ref `users` |
| `status` | `String` | `'active' \| 'paused' \| 'completed'` |

Indexes: `{ companyId: 1, projectId: 1 }`, `{ companyId: 1, code: 1 }` unique, `{ location: '2dsphere' }`.

### 3.5 `workers`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `userId` | `ObjectId` | optional ref `users` |
| `employeeCode` | `String` (req) | e.g. `WRK-001` |
| `name` | `String` (req) | Worker full name |
| `phone` | `String` (req) | Contact number |
| `trade` | `String` | e.g. `mason`, `electrician`, `carpenter`, `helper` |
| `wageType` | `String` (req) | `'daily' \| 'monthly'` |
| `wageRate` | `Number` (req) | Rate per day (if `daily`) or per month (if `monthly`) |
| `overtimeHourlyRate` | `Number` | Default `0` |
| `assignedSiteId` | `ObjectId` | ref `sites` |
| `joiningDate` | `Date` | Start date |
| `emergencyContact` | `Object` | `{ name, phone, relation }` |
| `idProof` | `Object` | `{ type, lastFour }` (avoid storing raw IDs openly) |
| `paymentDetails` | `Object` | `{ upiId, bankName, accountLastFour, ifsc }` |
| `isActive` | `Boolean` | Default `true` |
| `createdBy` | `ObjectId` | ref `users` |

Indexes: `{ companyId: 1, employeeCode: 1 }` unique, `{ companyId: 1, assignedSiteId: 1, isActive: 1 }`, `{ companyId: 1, wageType: 1 }`.

### 3.6 `tasks`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `projectId` | `ObjectId` (req) | ref `projects` |
| `siteId` | `ObjectId` (req) | ref `sites` |
| `milestoneId` | `ObjectId` | optional ref `milestones` |
| `title` | `String` (req) | Task title |
| `description` | `String` | Instructions |
| `assignedWorkerIds` | `[ObjectId]` | ref `workers` |
| `assignedBy` | `ObjectId` | ref `users` |
| `priority` | `String` | `'low' \| 'medium' \| 'high' \| 'critical'` |
| `status` | `String` | `'todo' \| 'in_progress' \| 'blocked' \| 'completed'` |
| `progressPercent` | `Number` | `0` to `100` |
| `dueDate` | `Date` | Target deadline |
| `completedAt` | `Date` | Set by backend when status becomes `completed` |

Indexes: `{ companyId: 1, siteId: 1, status: 1 }`, `{ companyId: 1, assignedWorkerIds: 1, status: 1 }`, `{ companyId: 1, dueDate: 1 }`.

### 3.7 `attendance` (QR + GPS)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `projectId` | `ObjectId` (req) | ref `projects` |
| `siteId` | `ObjectId` (req) | ref `sites` |
| `workerId` | `ObjectId` (req) | ref `workers` |
| `date` | `String` (req) | `'YYYY-MM-DD'` in company timezone |
| `checkIn` | `Object` | `{ time: Date, location: GeoJSON Point, distanceMeters: Number, qrVerified: Boolean, gpsVerified: Boolean }` |
| `checkOut` | `Object` | Same structure as `checkIn` |
| `hoursWorked` | `Number` | Calculated by backend |
| `overtimeHours` | `Number` | Calculated by backend |
| `status` | `String` | `'present' \| 'half_day' \| 'absent' \| 'on_leave'` |
| `verificationStatus` | `String` | `'verified' \| 'flagged' \| 'manual_override'` |
| `markedBy` | `ObjectId` | ref `users` (for manual override or manager scan) |
| `notes` | `String` | Override reason / remark |

Indexes: `{ companyId: 1, workerId: 1, date: 1 }` **unique**, `{ companyId: 1, siteId: 1, date: 1 }`, `{ companyId: 1, verificationStatus: 1 }`.

### 3.8 `payrolls` (Rate snapshot preserved)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `workerId` | `ObjectId` (req) | ref `workers` |
| `projectId` | `ObjectId` | optional ref `projects` |
| `siteId` | `ObjectId` | optional ref `sites` |
| `periodStart`, `periodEnd` | `Date` (req) | Pay cycle range |
| `periodLabel` | `String` (req) | e.g. `'2026-12'` |
| **`wageTypeSnapshot`** | `String` (req) | `'daily' \| 'monthly'` used at calculation time |
| **`wageRateSnapshot`** | `Number` (req) | Exact wage rate used at calculation time |
| **`overtimeRateSnapshot`** | `Number` (req) | Exact overtime rate used at calculation time |
| `totalDaysInPeriod` | `Number` | Calendar/working days basis |
| `daysPresent`, `halfDays` | `Number` | Counted from `attendance` |
| `overtimeHours` | `Number` | Summed from `attendance` |
| `grossPay`, `overtimePay` | `Number` | Computed by backend |
| `advanceDeducted` | `Number` | Sum of `transactions` (`type: 'advance'`) applied |
| `otherDeductions`, `bonuses` | `Number` | Adjustments |
| `netPay` | `Number` | `grossPay + overtimePay + bonuses - advanceDeducted - otherDeductions` |
| `amountPaid`, `balanceDue` | `Number` | Updated from `transactions` (`type: 'payroll_payment'`) |
| `status` | `String` | `'draft' \| 'approved' \| 'partially_paid' \| 'paid'` |
| `generatedBy`, `approvedBy` | `ObjectId` | ref `users` |
| `approvedAt` | `Date` | Approval timestamp |

Indexes: `{ companyId: 1, workerId: 1, periodStart: 1, periodEnd: 1 }` **unique**, `{ companyId: 1, periodLabel: 1, status: 1 }`.

### 3.9 `transactions` (Unified advances & payments ledger)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `workerId` | `ObjectId` (req) | ref `workers` |
| `siteId` | `ObjectId` | optional ref `sites` |
| `payrollId` | `ObjectId` | optional ref `payrolls` |
| `type` | `String` (req) | `'advance' \| 'payroll_payment' \| 'bonus' \| 'deduction' \| 'refund'` |
| `amount` | `Number` (req, > 0) | Positive amount; direction is determined by `type` |
| `paymentMethod` | `String` (req) | `'cash' \| 'upi' \| 'bank_transfer' \| 'cheque'` |
| `referenceNumber` | `String` | UPI/UTR/receipt number |
| `transactionDate` | `Date` (req) | Date of payment/advance |
| `notes` | `String` | Description |
| `status` | `String` | `'completed' \| 'voided'` |
| `recordedBy` | `ObjectId` (req) | ref `users` |

Indexes: `{ companyId: 1, workerId: 1, transactionDate: -1 }`, `{ companyId: 1, type: 1, transactionDate: -1 }`, `{ companyId: 1, payrollId: 1 }`.

### 3.10 `materials` (Company catalog)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `name` | `String` (req) | e.g. `OPC Cement 53 Grade` |
| `sku` | `String` (req) | e.g. `MAT-CEM-53` |
| `category` | `String` | e.g. `cement`, `steel`, `sand`, `electrical` |
| `unit` | `String` (req) | e.g. `bag`, `kg`, `ton`, `cubic_ft`, `piece` |
| `defaultReorderLevel` | `Number` | Low-stock alert threshold |
| `isActive` | `Boolean` | Default `true` |

Indexes: `{ companyId: 1, sku: 1 }` unique, `{ companyId: 1, category: 1 }`.

### 3.11 `siteInventories` (Current stock summary per site + material)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `siteId` | `ObjectId` (req) | ref `sites` |
| `materialId` | `ObjectId` (req) | ref `materials` |
| `openingQty` | `Number` | Default `0` |
| `purchasedQty` | `Number` | Default `0` |
| `transferredInQty` | `Number` | Default `0` |
| `usedQty` | `Number` | Default `0` |
| `transferredOutQty` | `Number` | Default `0` |
| `currentStock` | `Number` | **Always:** `openingQty + purchasedQty + transferredInQty - usedQty - transferredOutQty` |
| `reorderLevel` | `Number` | Site override or catalog default |
| `lastMovementAt` | `Date` | Last ledger update |

Indexes: `{ companyId: 1, siteId: 1, materialId: 1 }` **unique**, `{ companyId: 1, currentStock: 1 }`.

### 3.12 `stockMovements` (Append-only inventory audit ledger)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `siteId` | `ObjectId` (req) | ref `sites` |
| `materialId` | `ObjectId` (req) | ref `materials` |
| `type` | `String` (req) | `'opening' \| 'purchase' \| 'transfer_in' \| 'used' \| 'transfer_out'` |
| `quantity` | `Number` (req, > 0) | Always positive |
| `unitCost`, `totalCost` | `Number` | Optional purchase cost (`totalCost` computed by backend) |
| `counterpartySiteId` | `ObjectId` | ref `sites` (for transfers) |
| `transferGroupId` | `ObjectId` | Links paired `transfer_out` and `transfer_in` records |
| `supplierName`, `invoiceNumber` | `String` | Optional purchase metadata |
| `movementDate` | `Date` (req) | Date of movement |
| `notes` | `String` | Remarks |
| `recordedBy` | `ObjectId` (req) | ref `users` |

Indexes: `{ companyId: 1, siteId: 1, materialId: 1, movementDate: -1 }`, `{ companyId: 1, transferGroupId: 1 }`.

### 3.13 `milestones`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `projectId` | `ObjectId` (req) | ref `projects` |
| `siteId` | `ObjectId` | optional ref `sites` |
| `title` | `String` (req) | e.g. `Foundation Pour Complete` |
| `description` | `String` | Details |
| `targetDate`, `completedDate` | `Date` | Schedule tracking |
| `weightPercent` | `Number` | Share of overall project progress (`0–100`) |
| `progressPercent` | `Number` | Current completion (`0–100`) |
| `status` | `String` | `'not_started' \| 'in_progress' \| 'delayed' \| 'completed'` |
| `updatedBy` | `ObjectId` | ref `users` |

Indexes: `{ companyId: 1, projectId: 1, targetDate: 1 }`.

### 3.14 `safetyIncidents`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `projectId` | `ObjectId` (req) | ref `projects` |
| `siteId` | `ObjectId` (req) | ref `sites` |
| `reportedBy` | `ObjectId` (req) | ref `users` |
| `type` | `String` (req) | `'incident' \| 'near_miss' \| 'hazard' \| 'ppe_violation' \| 'inspection'` |
| `severity` | `String` (req) | `'low' \| 'medium' \| 'high' \| 'critical'` |
| `title`, `description` | `String` (req) | Summary & details |
| `incidentDate` | `Date` (req) | When it occurred |
| `involvedWorkerIds` | `[ObjectId]` | ref `workers` |
| `correctiveAction` | `String` | Action taken |
| `status` | `String` | `'open' \| 'investigating' \| 'resolved' \| 'closed'` |
| `resolvedBy` | `ObjectId` | ref `users` |
| `resolvedAt` | `Date` | Resolution timestamp |

Indexes: `{ companyId: 1, siteId: 1, severity: 1, status: 1 }`, `{ companyId: 1, incidentDate: -1 }`.

### 3.15 `notifications`
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `recipientUserId` | `ObjectId` (req) | ref `users` |
| `type` | `String` (req) | `'attendance' \| 'task' \| 'payroll' \| 'inventory' \| 'safety' \| 'milestone' \| 'system'` |
| `title`, `message` | `String` (req) | Notification text |
| `entityType` | `String` | e.g. `'task'`, `'safetyIncident'`, `'payroll'` |
| `entityId` | `ObjectId` | Record to link to |
| `isRead` | `Boolean` | Default `false` |
| `readAt` | `Date` | Read timestamp |

Indexes: `{ companyId: 1, recipientUserId: 1, isRead: 1, createdAt: -1 }`.

### 3.16 `aiLogs` (Read-only AI audit trail)
| Field | Type | Ref / Notes |
| --- | --- | --- |
| `companyId` | `ObjectId` (req) | ref `companies` |
| `userId` | `ObjectId` (req) | ref `users` |
| `role` | `String` (req) | Role at query time |
| `prompt` | `String` (req) | User question |
| `contextSummary` | `Mixed` | Pre-calculated backend metrics sent to Gemini |
| `response` | `String` (req) | Plain-language explanation |
| `referencedModules` | `[String]` | e.g. `['payroll', 'attendance']` |

Indexes: `{ companyId: 1, userId: 1, createdAt: -1 }`.

*(Note: **Module 12 — Reports** has no dedicated collection; reports are computed dynamically via MongoDB aggregation pipelines scoped by `companyId` and role.)*

---

## 4. Role Permissions Matrix (RBAC)

> **Key rule:** `company_admin` = whole company; `site_manager` = **assigned sites only**; `worker` = **own records only**. Every rule is enforced on the Express backend.

| Module | Company Admin (`company_admin`) | Site Manager (`site_manager`) | Worker (`worker`) |
| --- | --- | --- | --- |
| **1. Auth & Roles** | Full: register/invite/deactivate users, assign roles & sites | Read/update own profile only | Read/update own profile only |
| **2. Projects & Sites** | Full CRUD, configure geofence & rotate QR codes | Read assigned projects/sites; view & rotate site QR for assigned sites | Read basic info of assigned site only |
| **3. Workers** | Full CRUD, set/change wage type & wage rates, assign sites | Read workers on assigned sites; optionally add/propose workers (no wage-rate edits) | Read own profile & wage rate only |
| **4. Tasks** | Full CRUD across all sites | Full CRUD & assign tasks on assigned sites | Read own assigned tasks; update progress/status on own tasks |
| **5. Attendance (QR+GPS)** | Read all; approve flagged entries; manual override | Read assigned sites; mark/scan attendance & request/note overrides for assigned sites | Check-in / check-out via QR+GPS for self; read own attendance history |
| **6. Payroll** | Generate, edit drafts, approve, freeze, and view all payrolls | Read-only attendance summary (no company payroll edits or approvals) | Read own approved/paid payroll records (payslips) only |
| **7. Advances & Payments** | Create advances, payroll payments, bonuses, deductions; void entries; read all | Request/record site advance (if enabled by admin, optional) & view assigned site workers' advance status | Read own advances & payment history only |
| **8. Materials & Inventory** | Full CRUD on catalog; opening stock, purchases, transfers, usage across all sites | Record `used`, `transfer_in`/`out` requests, and view stock on assigned sites; request purchases | No access (or read-only if assigned later) |
| **9. Milestones & Progress** | Full CRUD across all projects | Update progress % & status for milestones on assigned sites | Read-only assigned site milestones (optional) |
| **10. Safety** | Full CRUD, investigate, resolve & close all incidents | Report incidents, view & update corrective actions on assigned sites | Report safety hazard/incident; read own reported incidents |
| **11. AI Assistant (read-only)** | Ask about company-wide calculated metrics | Ask about assigned site metrics only (no company payroll totals) | Ask about own attendance, tasks, and payslip explanations |
| **12. Reports** | Full company-wide reports & CSV/PDF export | Operational reports for assigned sites only (attendance, tasks, stock, safety) | No company reports (own summary only) |
| **13. Notifications** | Read & mark own notifications read | Read & mark own notifications read | Read & mark own notifications read |
