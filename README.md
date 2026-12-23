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

Core API setup:

```bash
cd services/ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 4. Install IndicTrans2 ML dependencies & download the model

The service uses the distilled 200M model `ai4bharat/indictrans2-en-indic-dist-200M` (CPU-compatible).

```bash
cd services/ai-service
source .venv/bin/activate
pip install -r requirements-ml.txt

# Optional (recommended for IndicTrans2's official IndicProcessor):
pip install git+https://github.com/VarunGumma/IndicTransToolkit.git
```

Because `ai4bharat/indictrans2-en-indic-dist-200M` is a gated Hugging Face repository:

1. Accept the model license at https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M
2. Authenticate locally with your Hugging Face token:
   ```bash
   hf auth login
   ```
   *(Or pass `HF_TOKEN=hf_...` when starting the service.)*
3. Pre-download the model weights into the local Hugging Face cache (optional; the service also downloads on first startup):
   ```bash
   hf download ai4bharat/indictrans2-en-indic-dist-200M
   ```
4. To use a local folder path instead, set `READEASE_MODEL_PATH=/path/to/indictrans2-en-indic-dist-200M`.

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

Verify the health endpoint (reports service status and model availability):

```bash
curl http://127.0.0.1:8000/health
```

Translate English text to Hindi (`hin_Deva`):

```bash
curl -X POST http://127.0.0.1:8000/translate \
  -H "Content-Type: application/json" \
  -d '{
    "text": "Reading accessibility helps everyone learn faster.\n\nReadEase adapts webpages to match your comfort.",
    "target_language": "hin_Deva"
  }'
```

Translate an array of segments to Bengali (`ben_Beng`):

```bash
curl -X POST http://127.0.0.1:8000/translate \
  -H "Content-Type: application/json" \
  -d '{
    "segments": [
      "Welcome to ReadEase.",
      "Clear typography improves comprehension."
    ],
    "target_language": "ben_Beng"
  }'
```

> **Note:** When ML dependencies or gated Hugging Face weights are not available locally, `GET /health` reports `model.model_loaded: false` with a clear `model_error`, and `POST /translate` returns HTTP `503` (`model_unavailable`) rather than any fake or hardcoded translation.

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
