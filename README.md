# FoodFlow Backend

**FoodFlow: Food Ordering and Inventory Management System.** This is the ITEC 116 final project backend prototype.

It turns the Laboratory Activity 04 database design, the Laboratory Activity 05 REST API design and the Laboratory Activity 06 security design into a working NestJS application.

| Component | Technology |
|---|---|
| Backend Framework | NestJS 11 |
| ORM | TypeORM |
| Database | MySQL 8 (MariaDB 10.5+ also works) |
| Authentication | JWT (passport-jwt) + bcrypt password hashing |
| Validation | class-validator / class-transformer |
| Rate Limiting | @nestjs/throttler |
| API Testing | Postman (collection in `postman/`) |

---

## 1. Setup

### Requirements
- Node.js 20 or newer
- MySQL Server running locally (XAMPP, WAMP, MySQL Workbench, or Docker)

### Steps

```bash
npm install
cp .env.example .env
```

Open `.env` and set your MySQL credentials:

```
DB_HOST=localhost
DB_PORT=3306
DB_USERNAME=root
DB_PASSWORD=your_mysql_password
DB_NAME=foodflow_db
JWT_SECRET=any-long-random-string
JWT_EXPIRES_IN=3600
```

Then seed and start the server:

```bash
npm run seed
npm run start:dev
```

`npm run seed` does the following:

- creates the `foodflow_db` database if it does not exist yet;
- rebuilds every table;
- adds the Lab 04 CHECK constraints;
- inserts the sample data.

You can run it again at any time to reset the database to a clean state.

The API runs at **http://localhost:3000/api/v1**.

### Seeded accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@foodflow.com | Admin@123 |
| Staff | staff@foodflow.com | Staff@123 |
| Customer | alex@example.com | Customer@123 |
| Customer | maria@example.com | Customer@123 |
| Customer | juan@example.com | Customer@123 |

The seed also adds the following sample data:

- **11 food items** in four categories: Meals, Snacks, Desserts and Drinks. Halo-Halo is marked unavailable.
- **11 inventory records.** Three of them are already at or below their reorder level, so the low-stock endpoint has data to show.
- **6 orders** covering every status: Pending, Preparing, Ready, Completed and Cancelled.

---

## 2. Database Design (from Lab 04)

| Table | Primary Key | Foreign Keys | Relationship |
|---|---|---|---|
| Customer | CustomerID | — | Customer 1:M Orders |
| FoodItem | FoodItemID | — | FoodItem 1:M OrderItem, FoodItem 1:1 Inventory |
| Orders | OrderID | CustomerID → Customer | Orders 1:M OrderItem |
| OrderItem | OrderItemID | OrderID → Orders, FoodItemID → FoodItem | |
| Inventory | InventoryID | FoodItemID → FoodItem (UNIQUE) | |

Table and column names follow the Lab 04 Data Dictionary exactly (`CustomerID`, `FoodName`, `StockQuantity`, and so on). JSON fields use camelCase (`customerId`, `foodName`, `stockQuantity`), as Lab 05 specifies.

The constraints from the Data Dictionary are enforced in two places:

- **In the database:** `UNIQUE (Email)`, `UNIQUE (FoodItemID)` on Inventory, and the CHECK constraints `Price >= 0`, `TotalAmount >= 0`, `Quantity > 0`, `UnitPrice >= 0`, `StockQuantity >= 0` and `ReorderLevel >= 0`.
- **In the application:** through DTO validation.

Foreign key rules:

- Deleting an order cascades to its order items.
- Deleting a food item cascades to its inventory record.
- A food item that is referenced by an order item cannot be deleted.
- A customer who has orders cannot be deleted.

**One addition to Lab 04:** the `Customer` table has a `Role` column (`Customer`, `Staff` or `Admin`). Lab 06 needs role-based access control, and this column is what makes it possible. Staff and admin accounts are stored in the same table.

---

## 3. API Endpoints (28 total)

**Access legend:**

- **Public:** no token needed.
- **Auth:** any logged-in user.
- **Owner:** a customer can access only their own records. Staff and Admin can access all records.

### Auth
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 1 | POST | /api/v1/auth/register | Public | 201 |
| 2 | POST | /api/v1/auth/login | Public (rate-limited) | 200 |
| 3 | GET | /api/v1/auth/me | Auth | 200 |

### Customers
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 4 | GET | /api/v1/customers?search=&role=&page=&pageSize= | Staff, Admin | 200 |
| 5 | GET | /api/v1/customers/{id} | Owner, Staff, Admin | 200 |
| 6 | GET | /api/v1/customers/{id}/orders | Owner, Staff, Admin | 200 |
| 7 | PATCH | /api/v1/customers/{id} | Owner, Admin (only an Admin can change `role`) | 200 |
| 8 | DELETE | /api/v1/customers/{id} | Admin | 204 |

### Food Items
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 9 | GET | /api/v1/food-items?category=&availability=&search=&page=&pageSize= | Public | 200 |
| 10 | GET | /api/v1/food-items/{id} | Public | 200 |
| 11 | POST | /api/v1/food-items | Admin | 201 |
| 12 | PUT | /api/v1/food-items/{id} | Admin | 200 |
| 13 | PATCH | /api/v1/food-items/{id} | Admin | 200 |
| 14 | DELETE | /api/v1/food-items/{id} | Admin | 204 |

### Inventory
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 15 | GET | /api/v1/inventory | Staff, Admin | 200 |
| 16 | GET | /api/v1/inventory/low-stock | Staff, Admin | 200 |
| 17 | GET | /api/v1/inventory/{id} | Staff, Admin | 200 |
| 18 | PATCH | /api/v1/inventory/{id} | Staff, Admin | 200 |

### Orders
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 19 | GET | /api/v1/orders?customerId=&status=&page=&pageSize= | Auth (customers see only their own orders) | 200 |
| 20 | GET | /api/v1/orders/{id} | Owner, Staff, Admin | 200 |
| 21 | POST | /api/v1/orders | Auth | 201 |
| 22 | PATCH | /api/v1/orders/{id} | Staff, Admin (a customer may only cancel their own Pending order) | 200 |
| 23 | DELETE | /api/v1/orders/{id} | Admin, or the owning customer while the order is Pending | 204 |
| 24 | GET | /api/v1/orders/{id}/order-items | Owner, Staff, Admin | 200 |
| 25 | POST | /api/v1/orders/{id}/order-items | Owner, Staff, Admin | 201 |

### Order Items
| # | Method | Endpoint | Access | Success |
|---|---|---|---|---|
| 26 | GET | /api/v1/order-items/{id} | Owner, Staff, Admin | 200 |
| 27 | PATCH | /api/v1/order-items/{id} | Owner, Staff, Admin | 200 |
| 28 | DELETE | /api/v1/order-items/{id} | Owner, Staff, Admin | 204 |

### Error status codes used
The API returns the following error codes:

| Code | Meaning |
|---|---|
| 400 | Validation failed or invalid status change |
| 401 | Missing, invalid or expired token |
| 403 | Your role or ownership does not allow the action |
| 404 | Record not found |
| 409 | Duplicate value, insufficient stock, or record still referenced |
| 429 | Too many requests |
| 500 | Server error |

Every error uses the Lab 05 standard error format:

```json
{
  "success": false,
  "statusCode": 404,
  "message": "Food item not found.",
  "errors": ["Food item not found."],
  "timestamp": "2026-10-24T09:30:00.000Z"
}
```

---

## 4. Business Rules

### Creating an order
When an order is placed, the server sets:

- `orderStatus` to `Pending`;
- `orderDate` to the current time, unless the request provides one;
- `totalAmount` to the sum of `quantity × unitPrice` across the order's items.

The client never sends `totalAmount`. It is recalculated whenever the order's items change.

An order can include its items in the same request:

```json
{ "items": [ { "foodItemId": 1, "quantity": 2 }, { "foodItemId": 9, "quantity": 1 } ] }
```

- A customer's order is always placed under their own account.
- Staff and Admin must include a `customerId`.

### Stock
- **Deducted** whenever an item is added to an order or its quantity is increased.
- **Returned** whenever an item is removed, its quantity is decreased, the order is cancelled, or an unfinished order is deleted.
- **Not enough stock:** the request is rejected with 409.
- **Unavailable food item:** the request is rejected with 400.

### Order status flow

```
Pending → Preparing → Ready → Completed
Pending or Preparing → Cancelled
```

Any other status change returns 400.

### Who can change an order's items
- **Customers:** only while the order is Pending.
- **Staff and Admin:** while the order is Pending or Preparing.

### Item prices
`unitPrice` defaults to the food item's current price. Only Staff and Admin can override it.

### Inventory records
- Creating a food item automatically creates its inventory record. `stockQuantity` and `reorderLevel` are optional in the request.
- Editing an inventory record updates `lastUpdated` automatically.

### Security (Lab 06)
- **Passwords:** hashed with bcrypt and never returned in any response.
- **Password policy:** at least 8 characters, with at least one letter and one number.
- **JWT:** sent as `Authorization: Bearer <token>`. It expires after `JWT_EXPIRES_IN` seconds.
- **Rate limits:** login allows 10 requests per minute. The whole API allows 120 requests per minute per client.
- **Input validation:** unknown fields are rejected, and all inputs are type-checked.

---

## 5. Testing with Postman

1. Import `postman/FoodFlow.postman_collection.json` into Postman.
2. Run `npm run seed` so the database starts in a known state.
3. Run the **Auth** folder first. The three login requests save `adminToken`, `staffToken` and `customerToken` to the collection variables automatically.
4. Run the other folders, or click **Run collection** to run all 39 requests in order. Every request includes a status-code test.

The collection also includes negative cases: 401 with no token, 403 for the wrong role, 409 for a referenced record, and 400 for an invalid status change.

---

## 6. Project Structure

```
src/
  auth/            register, login, JWT strategy
  customers/       Customer entity + CRUD
  food-items/      FoodItem entity + CRUD (PUT and PATCH)
  inventory/       Inventory entity + stock management
  orders/          Orders entity + order lifecycle
  order-items/     OrderItem entity + stock-aware line items
  common/          guards, decorators, enums, error filter, pagination
  database/        TypeORM options + seed script
postman/           Postman collection
```

---

## 7. Git

```bash
git init
git add .
git commit -m "FoodFlow backend prototype"
git branch -M main
git remote add origin https://github.com/<your-username>/foodflow-backend.git
git push -u origin main
```

`.env`, `node_modules` and `dist` are already listed in `.gitignore`.
