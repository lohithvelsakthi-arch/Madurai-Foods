# 🏭 Madurai Foods — Order-to-Audit ERP System

A production-grade, full-stack **Manufacturing ERP (Enterprise Resource Planning)** web application designed specifically for a packaged South Indian food manufacturer (e.g., Traditional Rice Murukku, Madras Spicy Mixture).

---

## 🌟 Core Features & Modules

### 1. 📊 Executive Operations Dashboard
- **Live Business KPIs**: Invoiced revenue, total GST collected, order volume, completed batches, scrap dough, and damaged pouch tracking.
- **Low Stock Warning Alert Banner**: Real-time alerts whenever flour, oil, spices, or pouches fall below their minimum reorder thresholds.
- **Quick Action Bar**: Shortcuts to book orders, log production runs, and inward inventory in seconds.

### 2. 📦 Sales Orders & Field Booking
- **Multi-Product Line Item Builder**: Field salesmen can select retailer/distributor customers, check credit ceilings, and add multi-item orders with automated 5% GST calculation.
- **Status Filter Tabs**: `All`, `SUBMITTED`, `APPROVED`, `INVOICED`, `DISPATCHED`, `REJECTED`.
- **Order Lifecycle Actions**:
  - `Approve` / `Reject` incoming orders.
  - Convert approved orders into **GST Tax Invoices** with a single click.
  - `Mark as Dispatched`: Automatically deducts finished goods from inventory and records movement ledger audit trails.

### 3. ⚙️ Production & Batch Costing (Down to the Paisa)
- **Bill of Materials (BOM) Recipes**: Standardized ingredient proportions (e.g. 40kg Rice Flour + 10L Cooking Oil + 1.2kg Spices + 200 Pouches + 10 Cartons = 200 pkts Murukku).
- **Yield Variance & Cost Calculation**: Calculates yield variances, labour, overheads, and true cost per packet down to integer paisa.
- **Automated Stock Deduction**: Deducts raw materials and packaging materials on batch completion, adding finished packets to stock.

### 4. 🧾 Rule 46 Compliant GST Invoicing
- **Auto Tax Classification**:
  - **Tamil Nadu (Intra-State)**: 2.5% CGST + 2.5% SGST.
  - **Inter-State (e.g. Karnataka)**: 5.0% IGST.
- **Printable Tax Invoice Modal**: Complete B2B tax invoice formatted with Seller GSTIN (`33AABCM1234F1Z9`), Buyer GSTIN, HSN Code `19059020`, tax breakdowns, and print button.

### 5. 🌾 Multi-Tier Inventory & Audit Ledger
- **Categorized Tracking**: Raw Materials, Packaging Materials, Finished Goods.
- **Inward & Adjustment Modal**: Record incoming shipments from suppliers or physical count adjustments.
- **Immutable Movement Ledger**: Complete chronological audit trail (`OPENING`, `PURCHASE`, `PRODUCTION_ISSUE`, `PRODUCTION_RECEIPT`, `DISPATCH`, `ADJUSTMENT`).

---

## 🛠️ Technology Stack

- **Backend**: Node.js, Express.js (ES Modules)
- **Database**: SQLite (via `sqlite3` driver with atomic transaction support & foreign key constraints)
- **Architecture**: All monetary values stored strictly as **integer paisa** (no floating point arithmetic issues)
- **Security**: JWT authentication, bcryptjs password hashing, Helmet, CORS
- **Frontend**: Single-page application using React 18, Tailwind CSS, Axios, and Babel

---

## 🚀 Quick Start Guide

### 1. Prerequisites
- [Node.js](https://nodejs.org/) (v18+)
- [Git](https://git-scm.com/)

### 2. Installation & Database Setup
```bash
# Clone the repository
git clone https://github.com/lohithvelsakthi-arch/Madurai-Foods.git
cd Madurai-Foods/backend

# Install dependencies
npm install

# Run database migrations and seed demo data
npm run migrate
npm run seed
```

### 3. Start the Server
```bash
# In the backend directory
npm start
```
The server will start listening at:
👉 **http://localhost:4000**

---

## 🔑 Demo Credentials

All accounts share the default password: **`Password@123`**

| Role | Email |
| :--- | :--- |
| **👑 Owner** | `owner@maduraifoods.in` |
| **🏭 Factory Admin** | `admin@maduraifoods.in` |
| **⚙️ Supervisor** | `supervisor@maduraifoods.in` |
| **📊 Auditor** | `auditor@maduraifoods.in` |
| **💼 Salesman** | `salesman.a@maduraifoods.in` |

---

## 📡 API Overview

- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/orders` — List sales orders with status and customer info
- `POST /api/orders` — Create new sales order
- `PATCH /api/orders/:id/status` — Update order status (with auto-stock deduction on DISPATCH)
- `GET /api/production` — List batch production runs
- `POST /api/production` — Log batch run with BOM auto-deduction
- `GET /api/invoices` — List generated GST tax invoices
- `POST /api/invoices/create-from-order` — Generate tax invoice from approved order
- `GET /api/inventory/raw-materials` — View raw material stocks
- `GET /api/inventory/packaging-materials` — View packaging material stocks
- `GET /api/inventory/product-variants` — View finished goods inventory
- `POST /api/inventory/adjust` — Inward stock or audit adjustment
- `GET /api/reports/dashboard` — Executive metrics summary
