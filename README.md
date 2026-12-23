# ReadEase

**Adaptive, Multilingual & Intelligent Reading Accessibility Platform**

Initial monorepo foundation containing:
- A Chrome Extension (Manifest V3, React, Vite, JavaScript, Tailwind CSS)
- A shared constants package (`@readease/shared`)
- A local Python FastAPI AI service with a `/health` endpoint

## Project Structure

```text
readease/
├── apps/
│   └── extension/
│       ├── public/
│       │   ├── manifest.json
│       │   └── icons/
│       ├── popup.html
│       ├── options.html
│       ├── vite.config.js
│       ├── vite.content.config.js
│       └── src/
│           ├── background/index.js
│           ├── content/index.js
│           ├── popup/Popup.jsx
│           ├── options/Options.jsx
│           ├── styles/index.css
│           └── main.jsx
├── packages/
│   └── shared/
│       └── src/
│           ├── constants.js
│           ├── languages.js
│           └── index.js
├── services/
│   └── ai-service/
│       ├── app/
│       │   ├── api/health.py
│       │   └── main.py
│       ├── tests/test_health.py
│       └── requirements.txt
├── scripts/
│   └── generate-icons.mjs
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

Additional module directories (`content-engine`, `adaptive-reader`, `translation-engine`, `intelligence`, `multimodal`, `personalization`, and AI service `models`/`pipelines`) will be added as their implementations begin.

## Supported Languages

Defined in `@readease/shared` (`packages/shared/src/languages.js`):

| Language | Code |
| --- | --- |
| English | `eng_Latn` |
| Hindi | `hin_Deva` |
| Bengali | `ben_Beng` |

## Prerequisites

- Node.js 20+
- pnpm 10+
- Python 3.10+ (with `venv`)
- Google Chrome (or any Chromium browser supporting Manifest V3)

## Setup

### 1. Install JavaScript dependencies

```bash
pnpm install
```

### 2. Regenerate extension icons (optional)

Icons are already generated in `apps/extension/public/icons/`. To regenerate them:

```bash
pnpm generate:icons
```

### 3. Set up the Python FastAPI service

```bash
cd services/ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Running Locally

### Start the FastAPI AI service

From the repository root:

```bash
pnpm dev:ai
```

Or directly inside `services/ai-service`:

```bash
source .venv/bin/activate
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Verify the health endpoint:

```bash
curl http://127.0.0.1:8000/health
```

Expected response:

```json
{
  "status": "ok",
  "service": "readease-ai-service",
  "version": "0.1.0",
  "supported_languages": [
    {"code": "eng_Latn", "label": "English"},
    {"code": "hin_Deva", "label": "Hindi"},
    {"code": "ben_Beng", "label": "Bengali"}
  ]
}
```

### Build the Chrome extension

From the repository root:

```bash
pnpm build
```

For watch mode during development:

```bash
pnpm dev
```

*(Note: watch mode rebuilds `popup.html`, `options.html`, and `background.js`; run `pnpm build` after editing `src/content/index.js` so `dist/content.js` is rebuilt as an IIFE.)*

### Load into Chrome

1. Open `chrome://extensions/` in Chrome.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `apps/extension/dist` directory.
5. Click the **ReadEase** extension icon in the toolbar to open the popup.
6. Confirm the status badge shows **AI Ready** while the FastAPI service is running.
7. Click **Open reading settings** to configure the default language or local AI service URL.

## Testing

Run the FastAPI service tests:

```bash
pnpm test:ai
```
