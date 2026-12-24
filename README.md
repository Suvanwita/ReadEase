# ReadEase

**Adaptive, Multilingual & Intelligent Reading Accessibility Platform**

A local-first Chrome Extension (Manifest V3) paired with a Python FastAPI AI service that makes existing webpages easier to read, translate into Hindi and Bengali, understand, listen to, and study — without leaving the original website or using paid cloud APIs.

---

## 1. Project Introduction

ReadEase overlays non-destructive accessibility tools directly on top of existing webpages and inside an isolated Shadow DOM Clean Reading Mode. All user preferences, reading profiles, reading history, exercise progress, and translation caches stay strictly local in the browser.

## 2. Problem Statement

Web content is frequently cluttered with advertisements, sidebars, dense typography, unfamiliar vocabulary, and language barriers. Readers with diverse accessibility or multilingual needs are forced to juggle separate tools or leave the webpage altogether. ReadEase unifies extraction, adaptive presentation, Indic translation, AI understanding, narration, and comprehension checks in one local workflow.

## 3. Core Features

- **Clean Reading Mode & Content Extraction**: Uses Mozilla Readability to extract articles while preserving headings, paragraphs, lists, links, images, code blocks, and tables. Excludes navigation, ads, sidebars, and tracking pixels. Restores the original webpage cleanly on exit.
- **Adaptive Reading Engine**: Customize font size, font weight, accessible font families (including dyslexia-friendly mode), letter/word spacing, line height, paragraph spacing, 4 color themes (Light, Dark, Warm, High Contrast), horizontal **Reading Ruler** (pointer & touch), **Focus Mode**, and user-defined **Reading Profiles**.
- **In-Page Multilingual Translation**: Translates the whole webpage, Readability-located main article, or selected text into **Hindi (`hin_Deva`)** or **Bengali (`ben_Beng`)** via local **IndicTrans2**, always translating from the original English snapshot so switching languages never compounds errors. Includes a debounced `MutationObserver` for dynamic content and **IndexedDB** caching.
- **Intelligent Content Understanding**:
  - Text simplification (`basic`, `intermediate`, `detailed`) with numeric/measurement preservation tracking.
  - Hierarchical article summarization (DistilBART).
  - Vocabulary assistant (difficult words, optional spaCy POS, WordNet definitions, sentence context).
  - Contextual explanations using surrounding article text.
  - Key concept extraction.
- **Multimodal Reading Assistant (TTS)**: Browser-native Web Speech API (`SpeechSynthesis`) narration with play/pause/resume/stop, speed control (`0.75×`–`2×`), dynamic voice selection, sentence highlighting with auto-scroll, and reading-position resume.
- **Comprehension Support**: Generates grounded multiple-choice and short-answer questions (FLAN-T5), evaluates answers against source sentences, displays important concepts, and saves exercise results locally per article.
- **Local Personalization**: Persists preferences, profiles, reading positions, bounded reading history (50 entries), comprehension progress, and translation cache using `chrome.storage.local` and IndexedDB with safe recovery for missing or invalid data.

## 4. Architecture

```text
Chrome Extension (MV3)
├── Popup (React + Tailwind)          ──┐
├── Options (Adaptive Controls)       ──┼── chrome.storage.local & IndexedDB
├── Background Service Worker         ──┼── http://127.0.0.1:8000 (FastAPI)
└── Content Script (Shadow DOM UI)    ──┘
      ├── @readease/content-engine
      ├── @readease/adaptive-reader
      ├── @readease/translation-engine
      ├── @readease/multimodal
      └── @readease/personalization

FastAPI AI Service (Python)
├── GET  /health
├── POST /translate                   (IndicTrans2, CPU/CUDA)
├── POST /simplify, /explain          (FLAN-T5)
├── POST /summarize                   (DistilBART)
├── POST /vocabulary, /concepts       (NLP + optional spaCy/WordNet)
└── POST /comprehension/generate, /evaluate
```

## 5. Technology Stack

- **Extension**: Chrome Manifest V3, React 18, Vite 6, JavaScript (ESM), Tailwind CSS v4, Mozilla Readability, Web Speech API, IndexedDB, Chrome Storage API.
- **AI Service**: Python 3.10+, FastAPI, Uvicorn, Pydantic v2, PyTorch, Hugging Face Transformers, IndicTrans2, FLAN-T5, DistilBART, spaCy, NLTK WordNet.
- **Testing**: Vitest, axe-core, Node `node:test`, Playwright Core, Pytest.

## 6. Folder Structure

```text
readease/
├── apps/
│   └── extension/
│       ├── public/                  # manifest.json & icons
│       ├── popup.html / options.html
│       ├── vite.config.js / vite.content.config.js
│       └── src/
│           ├── background/          # MV3 service worker & API proxy
│           ├── content/             # Reader, audio bar, tooltip, panels
│           ├── components/          # Reusable AdaptiveControls
│           ├── popup/               # Extension popup UI
│           ├── options/             # Dedicated adaptive settings & history
│           ├── styles/              # Tailwind + Indic font fallbacks
│           └── main.jsx
├── packages/
│   ├── shared/                      # Language codes, storage keys, messages
│   ├── content-engine/              # Readability extraction & sanitizer
│   ├── adaptive-reader/             # Themes, typography, ruler, focus mode
│   ├── translation-engine/          # DOM translator, cache, article locator
│   ├── multimodal/                  # SpeechSynthesis controller & segmenter
│   └── personalization/             # Profile validation & progress IndexedDB
├── services/
│   └── ai-service/
│       ├── app/
│       │   ├── api/                 # health, translate, intelligence, comprehension
│       │   ├── models/              # Singleton model managers
│       │   ├── pipelines/           # Preprocessing, inference, postprocessing, NLP
│       │   └── main.py
│       ├── tests/                   # Pytest suites
│       ├── requirements.txt         # Core FastAPI dependencies
│       └── requirements-ml.txt      # Optional ML/NLP model dependencies
├── scripts/
│   └── generate-icons.mjs
├── tests/                           # Node, Vitest + axe-core, Playwright E2E
├── package.json
├── pnpm-workspace.yaml
├── vitest.config.js
└── README.md
```

## 7. Prerequisites

- Node.js 20+
- pnpm 10+
- Python 3.10+ (with `venv`)
- Google Chrome or Chromium

## 8. Installation Instructions

```bash
# Install all workspace JS dependencies
pnpm install

# Set up Python virtualenv for core FastAPI service
cd services/ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cd ../..
```

## 9. Extension Setup

Build the production extension bundle into `apps/extension/dist`:

```bash
pnpm build
```

For watch mode while editing UI/background code:

```bash
pnpm dev
```

*(Run `pnpm build` after modifying content scripts so `dist/content.js` is rebuilt as an IIFE.)*

## 10. AI Service Setup

Start the FastAPI service from the repository root:

```bash
pnpm dev:ai
```

Verify health and model availability:

```bash
curl http://127.0.0.1:8000/health
```

## 11. Model Download Instructions

To enable live neural translation, simplification, summarization, explanations, question generation, and WordNet definitions:

```bash
cd services/ai-service
source .venv/bin/activate
pip install -r requirements-ml.txt

# Optional recommended pre/postprocessor for IndicTrans2
pip install git+https://github.com/VarunGumma/IndicTransToolkit.git

# Optional NLTK WordNet corpus and spaCy English model
python -c "import nltk; nltk.download('wordnet'); nltk.download('omw-1.4')"
python -m spacy download en_core_web_sm
```

For **IndicTrans2** (`ai4bharat/indictrans2-en-indic-dist-200M`, gated Hugging Face repo):

1. Accept the license at https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M
2. Authenticate locally:
   ```bash
   hf auth login
   ```
   *(Or pass `HF_TOKEN=hf_...` when starting the service.)*
3. Download weights:
   ```bash
   hf download ai4bharat/indictrans2-en-indic-dist-200M
   ```

Environment overrides supported:
- `READEASE_MODEL_NAME` / `READEASE_MODEL_PATH` (translation)
- `READEASE_SIMPLIFY_MODEL` (default: `google/flan-t5-small`)
- `READEASE_SUMMARIZE_MODEL` (default: `sshleifer/distilbart-cnn-12-6`)

## 12. How to Run Locally

| Task | Command |
| --- | --- |
| Install JS dependencies | `pnpm install` |
| Start extension watch build | `pnpm dev` |
| Build Chrome extension | `pnpm build` |
| Start FastAPI AI service | `pnpm dev:ai` |
| Run all frontend & integration tests | `pnpm test:frontend` |
| Run backend Pytest suite | `pnpm test:ai` |
| Run all automated tests | `pnpm test` |
| Regenerate extension icons | `pnpm generate:icons` |

## 13. How to Load the Extension in Chrome

1. Run `pnpm build`.
2. Open `chrome://extensions/`.
3. Enable **Developer mode**.
4. Click **Load unpacked** and select `apps/extension/dist`.
5. Click the **ReadEase** toolbar icon to open the popup.

## 14. How to Test Each Major Feature

1. **Clean Reading Mode**: Open any news/docs/blog article → open ReadEase popup → toggle **Reading assistance** ON → verify clutter is removed and links/images stay intact → click **Exit reader mode** (or press `Escape`) to restore the original webpage.
2. **Adaptive Reading & Profiles**: Click **Open reading settings** → adjust font size, weight, spacing, theme, Reading Ruler, Focus Mode → create/edit/select a custom profile → verify changes appear in the live preview and on open tabs, and persist across restarts.
3. **In-Page Translation**: Ensure FastAPI is running with IndicTrans2 weights loaded → select Hindi (`hin_Deva`) or Bengali (`ben_Beng`) → click **Translate entire webpage**, **Main article**, or **Selected text** → switch languages → click **Restore original webpage**.
4. **Understanding**: Open **Understanding** in the popup → choose `Basic`, `Intermediate`, or `Detailed` → click **Simplify text**, **Summary**, **Vocabulary**, **Key concepts**, or **Explain selection**.
5. **Audio Narration (TTS)**: Inside Reader Mode, use the audio bar to click **Play / Pause / Resume / Stop**, adjust **Speed**, pick a **Voice**, and follow sentence highlighting.
6. **Comprehension**: Click **Generate questions** in the popup → answer MCQ and short-answer items → submit to view grounded explanations → close and reopen via **Revisit saved results**.

## 15. Screenshots

<img width="1366" height="768" alt="image" src="https://github.com/user-attachments/assets/90616290-07da-41e9-9e1a-18a5268adce2" />
<img width="1366" height="768" alt="image" src="https://github.com/user-attachments/assets/cd72e8fa-ee67-4c74-9133-c4eb3d0f913d" />
<img width="1366" height="768" alt="image" src="https://github.com/user-attachments/assets/60c929eb-0b52-4d0f-bf20-57872b5f3a69" />

## 16. Known Limitations

- **ML model weights are not bundled in the repository**: Without installing `services/ai-service/requirements-ml.txt` and authenticating to the gated `ai4bharat/indictrans2-en-indic-dist-200M` repo, ML-backed endpoints (`/translate`, `/simplify`, `/summarize`, `/explain`, `/comprehension/generate`) intentionally return HTTP `503` (`model_unavailable`) instead of fake or hardcoded outputs.
- **CPU inference latency**: Running IndicTrans2, FLAN-T5, and DistilBART on CPU is suitable for local demos but slower than GPU inference.
- **Browser speech voices**: Hindi and Bengali narration depends on voices installed in Chrome or the host operating system.
- **Restricted browser pages**: Chrome extensions cannot inject content scripts into `chrome://` pages or the Chrome Web Store.
- **Playwright E2E**: Newer branded Google Chrome builds disable `--load-extension`; run `pnpm test:e2e` with Playwright Chromium (`npx playwright install chromium`) or Chrome for Testing.

## 16. AI Disclosure

AI coding assistants were used during the development of ReadEase to help with boilerplate code, debugging, refactoring, testing, and documentation. All architecture decisions, feature integration, and final reviews were done by the project author(s).

*(ReadEase also optionally uses AI/ML models at runtime for translation, simplification, summarization, explanations, and comprehension questions; core accessibility features work without AI.)*
