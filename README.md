# DigiLibrary – Digital College Library Management System

> A full-stack digital library platform with separate Student, Librarian, and Admin portals. It manages physical book circulation and shelf locations alongside a subject-wise e-book library with online PDF reading.

## Live Application

- **Website:** https://digilibrary0.netlify.app
- **Backend API:** https://digilibrary-api-rr3n.onrender.com
- **API health check:** https://digilibrary-api-rr3n.onrender.com/api/health

The deployed application was manually checked after deployment. The health endpoint reported a successful API response, a connected Neon PostgreSQL database, and S3 storage.

## Project Overview

Traditional library workflows can make it difficult to check book availability, track borrowed books, manage reservations, calculate overdue fines, and access digital study material. DigiLibrary brings these activities into one web application with role-based access.

## User Portals and Features

### Student
- Register and log in securely.
- Search and browse the physical book catalogue.
- View book availability and physical shelf information.
- View current loans, due dates, and outstanding fines.
- Reserve books and manage reservations.
- Receive in-app notifications.
- Browse subject-wise e-books and read PDFs online.
- Download e-books only when download permission is granted.

### Librarian
- Use the circulation desk to issue and return books.
- Look up student and loan information.
- Manage reservations and waiting lists.
- Review fine information and perform permitted fine actions.
- View in-app alerts, including overdue-book notifications.

### Administrator
- View library statistics and dashboard information.
- Manage the book catalogue and physical shelf details.
- Manage student and staff accounts.
- Manage e-books, including PDF uploads and deletion.
- Access administrative library information.

## Main Modules

1. **Authentication and roles** – JWT-based authentication, password hashing, and role-based access control.
2. **Book catalogue and shelf locator** – physical book search, availability, and shelf-location details.
3. **Circulation** – book issue and return operations with inventory updates.
4. **Reservations** – book holds and waiting-list management.
5. **Fines** – overdue fine calculation, payment tracking, and permitted waiver actions.
6. **Notifications** – in-app reminders and alerts for relevant library events.
7. **E-book library** – subject-wise PDF catalogue, authenticated online reading, and permission-controlled downloads.
8. **Administration** – catalogue, users, e-books, and library statistics.

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, Lucide React |
| Backend | Node.js, Express.js, TypeScript |
| API | REST endpoints using JSON |
| Database | Neon PostgreSQL, accessed through the `pg` package |
| E-book storage | S3-compatible object storage |
| Authentication and security | JWT, bcryptjs, Helmet, CORS, Zod validation |
| File handling | Multer and AWS SDK S3 client |
| Notifications | In-app notification service with node-cron scheduling |
| Frontend hosting | Netlify |
| Backend hosting | Render |
| Development tools | Visual Studio Code, Git, GitHub, Google Antigravity |

## System Architecture

```text
Student / Librarian / Admin
           |
           v
React + TypeScript Frontend
       (Netlify)
           |
           | HTTPS REST API (JSON + JWT)
           v
Node.js + Express + TypeScript Backend
              (Render)
           /       |        \
          v        v         v
   Neon PostgreSQL  In-app    S3-compatible
     Database      Notifications  Object Storage
                   (scheduled
                    reminders)
```

The frontend communicates with the backend through REST APIs. The backend uses Neon PostgreSQL for application data and S3-compatible object storage for e-book PDF files. PDF access is handled through authenticated backend routes.

## Repository Structure

```text
DigiLibrary/
├── frontend/          # React application
├── backend/           # Express API and services
├── database/          # SQL schema and database notes
├── documentation/     # Testing and project documentation
├── ai-service/        # Reserved project directory; not part of the deployed runtime
├── netlify.toml       # Netlify frontend build configuration
├── render.yaml        # Render backend service configuration
└── README.md
```

## Local Development Setup

### Prerequisites
- Node.js and npm
- A PostgreSQL database for persistent local development (the deployed project uses Neon PostgreSQL)

### 1. Clone the repository

```bash
git clone https://github.com/nithyashreehl/DigiLibrary.git
cd DigiLibrary
```

### 2. Configure and run the backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env` and enter your own local configuration. Do not commit real credentials.

Important backend variables:

| Variable | Purpose |
|---|---|
| `PORT` | Backend server port (default 5000) |
| `DATABASE_URL` | PostgreSQL connection string |
| `USE_IN_MEMORY_PG` | Set to `false` when using the PostgreSQL database |
| `JWT_SECRET` | Secret used to sign authentication tokens |
| `CORS_ORIGIN` | Allowed frontend origin(s) |
| `REMINDER_CRON_SCHEDULE` | Schedule for in-app notification reminders |
| `EBOOK_STORAGE_PROVIDER` | Storage provider, such as `s3` |
| `S3_BUCKET` | Object-storage bucket name |
| `AWS_REGION` | Storage region |
| `AWS_ENDPOINT_URL_S3` | S3-compatible endpoint, if required |
| `AWS_ACCESS_KEY_ID` | Storage access key |
| `AWS_SECRET_ACCESS_KEY` | Storage secret key |

Start the backend:

```bash
npm run dev
```

The local API runs at `http://localhost:5000` by default.

### 3. Configure and run the frontend

Open a second terminal:

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env`. For local development, configure `VITE_API_URL=/api` as documented in the example file.

Start the frontend:

```bash
npm run dev
```

Vite serves the local frontend at `http://localhost:5173` by default.

## Deployment Configuration

The current deployment is:

| Component | Platform | Deployed address |
|---|---|---|
| Frontend | Netlify | https://digilibrary0.netlify.app |
| Backend | Render | https://digilibrary-api-rr3n.onrender.com |
| Database | Neon PostgreSQL | Connected to the deployed backend |
| E-book files | S3-compatible object storage | Accessed by the backend |

The frontend's production API URL is configured using `VITE_API_URL`. The backend's allowed frontend origin is configured using `CORS_ORIGIN`. Database and storage credentials are configured as deployment environment variables and are intentionally not stored in this repository.

## API Overview

The backend exposes REST API routes under `/api`. Main route groups include:

| Route group | Purpose |
|---|---|
| `/api/health` | API and database health information |
| `/api/auth` | Registration, login, and current-user authentication |
| `/api/books` | Physical book catalogue |
| `/api/loans` | Issue, return, and fine-related operations |
| `/api/reservations` | Book reservations and waiting lists |
| `/api/users` | User-related operations |
| `/api/notifications` | In-app notifications |
| `/api/ebooks` | E-book catalogue and PDF access |
| `/api/admin` | Administrative statistics and functions |

Refer to the route files in `backend/src/routes/` for the implemented endpoint details and access rules.

## Notifications: Important Implementation Note

DigiLibrary currently implements **in-app notifications**. The backend notification service schedules reminders such as upcoming book due dates, upcoming fine due dates, and overdue-book alerts. These notifications are stored in the database and shown inside the application.

**Email delivery is not part of the current deployed notification flow.** Do not interpret scheduled in-app reminders as emails being sent.

## Testing and Verification

The repository contains backend integration tests in `backend/tests/api.test.ts` and testing notes in [documentation/TESTING.md](documentation/TESTING.md).

Build and test commands:

```bash
cd backend
npm test
npm run build
```

```bash
cd frontend
npm run build
```

The live backend health endpoint can be checked at:

https://digilibrary-api-rr3n.onrender.com/api/health

The deployed website was also manually opened and checked after deployment.

## Security Notes

- Passwords are hashed using bcryptjs.
- JWT authentication and role-based middleware protect application routes.
- Helmet and CORS are used for HTTP security and origin control.
- Database operations use parameterized SQL queries.
- Environment files and credentials must remain out of version control.
- E-book files are stored in object storage and served through authenticated backend routes with permission checks.

## AI-Assisted Development

Google Antigravity was used as an AI-assisted development environment during implementation and debugging. The application itself runs using the technologies and services listed in this README.

## Future Improvements

Potential future enhancements include barcode or RFID support, richer analytics, and more advanced recommendation capabilities. These are future possibilities and should not be confused with the features currently implemented in the deployed application.

---

**Repository:** https://github.com/nithyashreehl/DigiLibrary  
**Live website:** https://digilibrary0.netlify.app

## Project Team

The following members are part of the DigiLibrary project team and have collaborator access to this repository:

- [@nithyashreehl](https://github.com/nithyashreehl)
- [@Laas2007](https://github.com/Laas2007)
- [@niharikasingh850](https://github.com/niharikasingh850)
- [@poojaacs25](https://github.com/poojaacs25)

