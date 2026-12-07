# Frontend

The frontend is a Vue 3 + TypeScript application built with Vite. It submits
route jobs to the FastAPI backend and renders the returned GeoJSON route.

## Run

From this directory:

```powershell
npm install
npm run dev
```

For a production build, run `npm run build`; preview it locally with
`npm run preview`.

## Configure the API

The default API URL is `http://localhost:8000`, and live API mode is enabled by
default. Copy `.env.example` to `.env.local` to override settings:

```dotenv
VITE_API_BASE_URL=http://localhost:8000
VITE_USE_MOCK_API=false
```

Set `VITE_USE_MOCK_API=true` to run the simulated mission flow without the
backend. Environment values are read when Vite starts; restart the dev server
after changing them.

The live backend currently returns a single A* route. It applies the slope
weight; other optimizer and cost controls are only meaningful in mock mode.
See the [backend API guide](../backend/README.md) for backend setup and
credentials.
