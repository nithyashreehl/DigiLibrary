# DigiLibrary Frontend

The frontend is a React 18 + TypeScript application built with Vite and Tailwind CSS. It provides the Student, Librarian, and Admin interfaces for the DigiLibrary platform.

## Development

```bash
npm install
npm run dev
```

Vite starts the local development server (normally at `http://localhost:5173`).

## Production Build

```bash
npm run build
npm run preview
```

## API Configuration

Copy `.env.example` to `.env`.

- For local development, `VITE_API_URL=/api` is used with the Vite development proxy.
- For production, configure `VITE_API_URL` to point to the deployed backend API base URL.

The deployed website is https://digilibrary0.netlify.app and its backend API is https://digilibrary-api-rr3n.onrender.com.

Do not put database credentials, JWT secrets, or object-storage credentials in frontend environment variables. Vite variables prefixed with `VITE_` are exposed to the browser.
