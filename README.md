# Papermia

A multi-agent AI study planner that learns from past exam papers, then builds your study schedule and practice questions around them.

## Live demo and Vercel

Papermia is deployed on Vercel: **<https://papermia.vercel.app>**

Open it, choose **Load sample data** in the sidebar, then pair a model on **AI Integration** (Gemini has a free tier). Upload the files from [Sample Files](Sample%20Files) to see the agents work end to end. Your API key stays in your browser.

To deploy your own copy:

1. Fork or import this repository on [Vercel](https://vercel.com/new) with **Import Git Repository** (sign in with GitHub and allow access to the repo).
2. Keep the detected **Next.js** preset and the default build settings. No environment variables are needed.
3. Press **Deploy**. Every later push to `main` redeploys automatically.

Notes:

- The only server code is one stateless route, `/api/ai`, which relays a request to the chosen model provider. It has a 60 second limit (`maxDuration = 60`), which fits Vercel's free Hobby plan, and it never stores or logs keys.
- Vercel rejects request bodies over about 4.5 MB, so Papermia limits how many scanned pages it sends and shows a readable message if a request is still too large.
- Uploaded files and results live in each visitor's browser (localStorage and IndexedDB), so nothing is shared between visitors.

## Getting started

You need Node.js and [pnpm](https://pnpm.io/).

```
pnpm install
pnpm dev
```

Then open <http://localhost:3000>. For a production build, run `pnpm build` and then `pnpm start`.

Built with Next.js, React, Tailwind CSS v4 and Nunito, with a tomato colour theme.

## Current status

All pages from the drafts below are built: To-Do, Upload, PYP/Tutorial analysis, Quiz, Evaluation and Files. Two more pages let you pair AI models (AI Integration) and see the agents that will use them, with the model each one runs on and when it last ran (AI Agents).

- Everything is stored in your browser (localStorage and IndexedDB). There are no accounts or server database yet.
- Uploads accept PDF, Word (.docx and the older .doc), PowerPoint (.pptx and .ppt), Excel (.xlsx and .xls), CSV, Markdown, Jupyter notebooks and images, up to 50 MB each. Everything is read in the browser, and the extracted text is stored with the file. The older Office formats are read as text only (pictures, charts and formatting are skipped, and old Excel dates show as serial numbers). Files are previewed as they look: PDFs and images as pages, Word as a document, PowerPoint as slides, Excel and CSV as grids, and Markdown and notebooks as formatted text with maths. Old .doc and .ppt files can only show their text.
- All six agents are connected, and every "AI" button in the drafts works. They run on any paired provider (Anthropic, OpenAI, Gemini or Ollama), and each agent can use a different model:
  - **Analyst** (PYP/Tutorial analysis): "Analyse this topic" sends the topic's text, and images of scanned pages if the model can read images. Each finding points at a real file and page, which is opened with the spot highlighted. Text is found by its quote (PDF text, slides, Word pages, sheets, Markdown); a scanned page uses a box the model draws, which may be loose. The next finding peeks in faintly beside it.
  - **Rule writer** (custom rules): "Write a rule with AI" turns a plain wish into a rule, and "Preview with AI" tries a rule on a topic without saving anything.
  - **Question writer and Critic** (Quiz): the AI button writes questions from the topic's notes in the style of its past papers, then the Critic checks each against the notes and rejects the wrong or unsupported ones. Questions say who wrote them and whether the Critic checked them.
  - **Coach** (Evaluation): "Ask AI for a study plan" reads the topic's quiz results, test date and important notes, and writes the Smart suggestion with a short plan.
  - **Planner** (To-Do): "Plan my study" reads the tests, preparation and important notes and proposes dated revision sessions. Every suggestion is checked by plain code (real topic, a date inside the study window, no clashes, a cap per day) before you see it, and you untick what you do not want. "Make a basic plan (no AI)" builds a plan from the same facts with no model at all.
- Scanned PDFs use JBIG2/JPEG 2000 decoders that pdf.js loads from `public/pdfjs/wasm`. They are copied from the `pdfjs-dist` package; copy them again if you upgrade it.
- API keys you pair are kept in your browser only, unencrypted. Don't use a key on a shared computer.
- Use "Load sample data" and "Clear all data" at the bottom of the sidebar to reset the app.

## Architecture

```
Browser (Next.js app)                                   Server (one route)
┌──────────────────────────────────────────────┐        ┌────────────────────┐
│ Pages: To-Do · Upload · Analysis · Quiz ·    │        │ /api/ai            │
│        Evaluation · Files · AI · Agents      │        │  models / test /   │
│                                              │        │  generate          │──► Anthropic
│ Agents (src/lib): Analyst · Rule writer ·    │ fetch  │  fixed provider    │──► OpenAI
│   Question writer · Critic · Coach · Planner │───────►│  hosts only, key   │──► Gemini
│        │ shared askJson(): ask, check, retry │        │  never stored/     │
│        ▼                                     │        │  logged            │
│ State: localStorage (app data) +             │        └────────────────────┘
│        IndexedDB (files and extracted text)  │ Ollama is called straight from the browser
└──────────────────────────────────────────────┘
```

- **Orchestration.** Each agent has one job and hands its result on: the Rule writer shapes what the Analyst looks for; the Analyst finds important notes and where they appear; the Question writer drafts questions and the Critic checks each against the notes before it is kept; the Coach reads quiz results; the Planner reads tests, preparation, the Analyst's findings and the Coach's advice to schedule revision. Each agent can run on a different model (AI Agents page).
- **Provider neutral.** `src/lib/ai.ts` turns one request shape into Anthropic, OpenAI, Gemini or Ollama calls, so the model is a setting, not a dependency.
- **State and memory.** Everything the student owns stays in their browser. The agents are given only what their job needs (the Planner sees test dates, topic names and scores, not the files).
- **Grounding.** Findings point at a real file and page, opened with the spot highlighted: text is found by an exact quote, scanned pages by a box. Questions keep the part of the notes they came from.
- **Traces.** The AI Agents page lists recent agent runs, including failures, with the model used.

## Error handling

- **Bad replies:** every agent goes through `askJson` (`src/lib/ask.ts`): parse and check the reply, ask once more if it is unusable, then give a plain error and change nothing.
- **Checking the model:** the Critic rejects questions the notes do not support; question shapes, graph expressions, page labels, topic names, dates and times are all validated in code, and bad items are dropped with a reason.
- **Provider failures** (a rejected key, rate limit or quota, an unreachable provider) come back as short readable messages and are logged in the trace. The Planner offers a no-AI plan when the model is unavailable.
- **Files:** a file that cannot be read (or is over 50 MB) is reported on its own without blocking the rest; scanned pages are sent as images when the model can read them.
- **Storage:** saved data is validated when loaded, and a full or blocked browser store does not stop the app.
- **Keys:** kept in the browser only and sent to the fixed provider hosts through `/api/ai`, which does not log or store them.

## Deploying

The app is a standard Next.js app with one server route (`/api/ai`), so it runs on any Node host, for example Vercel: import the repository, keep the defaults, deploy. No environment variables are needed, because each user pairs their own model on the AI Integration page.

## Sample files

The [Sample Files](Sample%20Files/) folder holds original study material to upload (lecture notes as PDF, PowerPoint, Markdown and CSV; past papers as a typed PDF, a scanned-style PDF and a Word sheet) with a guide and worked answers, so anyone can try the whole app without their own files.

## Trying it without a key

"Load sample data" (bottom of the sidebar) fills in sample topics, questions, results and a test date, so every page can be explored. The Planner's basic plan works with no model. The other AI buttons need a model paired on the AI Integration page; Google Gemini has a free tier.

## Interface Ideation

Before writing any code, I sketched the interface as low-fidelity wireframes. Each screen is drawn with diamonds as placeholders for SVG icons and rounded boxes for content areas. The sketches are in [Interface Drafts](Interface%20Drafts/). They moved from the shared layout, to getting study material in, to analysing it, to practising, and finally to planning and reviewing progress.

### 1. Navigation bar

I started with the navigation bar because every other screen sits next to it. It has the Papermia logo at the top and six destinations: To-Do, Upload, PYP/Tutorial analysis, Quiz, Evaluation and Files. An account-details block is pinned to the bottom. The bar can collapse to icons only, and the highlighted icon marks the current page on every later draft.

![Navigation bar, expanded](Interface%20Drafts/Navigation%20Bar.png)

### 2. Upload

Everything in the app depends on the user's own material, so I designed Upload next. Lecture notes go in the left panel and past-year-paper (PYP) or tutorial questions go in the right panel. Each panel shows a page-by-page preview that can be scrolled to the next slide or document. A toggle lets the user add the files to an existing topic instead of creating a new one. Below the panels, a sortable table lists the topics with their counts of notes and papers and their page totals.

| Blank state | With a topic uploaded |
|---|---|
| ![Upload page, blank](Interface%20Drafts/Upload%20page%20%28blank%29.png) | ![Upload page, with a topic](Interface%20Drafts/Upload%20page%20%28not%20blank%29.png) |

### 3. Files

Once material is uploaded, users need to manage it. The Files page lists the topics on the left. Selecting one shows its lecture notes and its tutorial/PYP pages on the right, with options to delete a page, replace a file or delete it. The sketch also includes a detail line showing how many PYP points relate to the chosen page. That line carries the app's central idea of linking notes to exam questions.

![Files page](Interface%20Drafts/Files%20page.png)

### 4. PYP / Tutorial analysis

This is the core feature. For the selected topic, the app shows the **most important notes**, highlighted in red, and **where each one appears** in the past papers, highlighted in purple. The user steps through the next important section or the next set of similar questions. A summary box at the bottom is marked as a place for AI. A "set custom rules" control shows that the default rules are in use.

![Analysis page, findings](Interface%20Drafts/Analysis%20page%20%28findings%29.png)

The second draft covers custom rules. The rules are listed with their date added and who added them (the app by default, or the user), and each one has a description of how it decides what is important. A preview shows what the chosen rule would highlight, and an AI button can help write a rule.

![Analysis page, custom rules](Interface%20Drafts/Analysis%20page%20%28custom%20rules%29.png)

### 5. Quiz

After the analysis, the user practises. The quiz list shows how many quizzes each topic has, how many are available and how many are done. The view screen shows a multiple-choice question with four answers. It also has a calculator, an optional hint, an optional graph and buttons to edit the question or create a new one.

![Quiz page, view](Interface%20Drafts/Quiz%20page%20%28view%29.png)

The add/update draft is used to create or edit questions. It has a question counter, answer fields, checkboxes to show a calculator or graph, a notes area for a memory-refresher, an AI button and a Done button.

![Quiz page, add/update](Interface%20Drafts/Quiz%20page%20%28update%29.png)

### 6. To-Do

The To-Do page turns the plan into daily actions. On the left is a task list, for example "Do quiz on 7pm" for each topic. An editing panel for reminder settings appears when a task is selected and is hidden otherwise. On the right are a clock, a calendar, a table of upcoming tests and exams (next date and preparation %) with the related topics beneath, and an optional live countdown to the next one.

![To-do page](Interface%20Drafts/To-do%20page.png)

### 7. Evaluation

The last screen shows how the user is doing. It lists each topic with its preparation percentage and next test date. For the selected topic, it shows quiz accuracy, how often the user revises, the next test date (editable), the quiz questions the user often gets wrong, and a smart suggestion for how to keep preparing before the next test.

![Evaluation page](Interface%20Drafts/Evaluation%20page.png)

## Browser support

Tested in current Chromium (Edge), Firefox and WebKit (Safari's engine): upload and reading of every file type, page rendering, analysis highlights, the Planner, and phone-width layouts. The app needs a recent browser (Tailwind v4 asks for Chrome/Edge 111, Safari 16.4 or Firefox 128 and newer). Highlighting on slides, Word pages and grids uses the CSS Custom Highlight API (Chrome 105, Safari 17.2, Firefox 140); older browsers mark the whole line instead. Files are stored in IndexedDB as raw bytes, which also works in Safari and private windows.

## Licence

MIT, see [LICENSE](LICENSE). The PDF decoders in `public/pdfjs` keep their own licences, which sit beside them.
