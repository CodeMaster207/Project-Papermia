# Papermia: Devpost write-up (draft)

Copy the sections you need into the Devpost form. Replace the bracketed parts.

## Tagline

A multi-agent AI study planner that learns from past exam papers, then builds your study schedule and practice questions around them.

## The problem

Students have lecture notes, past-year papers and a test date, but no clear answer to "what should I study today?". Reading everything evenly wastes time, and practice questions written by a generic AI are often wrong or off-syllabus.

## What it does

1. **Upload** lecture notes and past papers (PDF, Word, PowerPoint, Excel, CSV, Markdown, notebooks, images) into a topic.
2. **Analyst** reads both and finds the notes that past papers test most. Every finding opens the real page with the spot highlighted: exact quotes on text pages, a drawn box on scanned pages.
3. **Rule writer** turns "I only have time for 10-mark questions" into a rule the Analyst follows, and previews it first.
4. **Question writer + Critic** write multiple-choice questions in the style of the past papers, and a second agent rejects any the notes do not support.
5. **Coach** reads quiz results and writes advice with a short plan.
6. **Planner** turns tests, preparation and the other agents' output into dated revision sessions on the To-Do list. Each suggestion is checked in code before the student sees it, and the student keeps only what suits them.

## How it is built

- Next.js 16, React 19, TypeScript, Tailwind v4. One server route; everything else runs in the browser.
- Six agents, each with one job and its own model setting, on a provider-neutral layer (Anthropic, OpenAI, Gemini, Ollama).
- Memory and state: localStorage for app data, IndexedDB for files and extracted text. Nothing leaves the browser except what an agent needs for its job.
- Architecture diagram and details: see the README.

## Error handling and reliability

- Every agent reply is parsed and validated; an unusable reply is retried once, then reported plainly with nothing changed.
- Model output is never trusted blindly: the Critic checks questions against the notes; code checks page labels, graph expressions, topics, dates, times and clashes, and drops bad items with a reason.
- Provider errors (rejected key, quota, unreachable, too slow) become readable messages and appear in the activity trace on the AI Agents page.
- If no model is available the Planner still makes a plan without AI.
- During development I ran 190+ automated browser checks (Playwright, with mocked model replies) covering the agents, failure paths, file formats and phone-width layouts. Those scripts are not in this repository.

## Integrations

Anthropic, OpenAI and Google Gemini through a small server relay (the user's own key, never stored or logged there); Ollama directly from the browser; pdf.js, JSZip and cfb-based readers for files, docx-preview and pptx-preview for previews, and KaTeX for maths.

## What is original

- Findings are tied to the real page and highlighted at the source, including on scanned papers.
- A generator and a critic agent that checks against the student's own notes.
- A planner whose output is validated by code, with a no-AI fallback.

## Real-world use and scale

Built around a real study workflow (notes, past papers, test dates). Private by design: no accounts or server database, so it scales as a static app plus one stateless route. Next steps: accounts and sync, sharing plans, mobile reminders.

## How to run

\`\`\`
pnpm install
pnpm dev
\`\`\`

Open http://localhost:3000, use "Load sample data" in the sidebar, and pair a model on the AI Integration page (Gemini has a free tier) to use the AI buttons.

## Demo video script (about 3 minutes)

1. (0:00) One line on the problem. Show the AI Integration page with a model paired.
2. (0:20) Upload: drop in notes and a past paper; show the topic appear.
3. (0:45) PYP/Tutorial analysis: Analyse this topic; step through a finding; show the highlighted real page, enlarge it, open the whole file at that page.
4. (1:20) Custom rule: Write a rule with AI, Preview with AI.
5. (1:40) Quiz: AI button; show the Critic rejecting one and why.
6. (2:00) Evaluation: Ask AI for a study plan.
7. (2:20) To-Do: Plan my study; untick one, add the rest; show them on the calendar.
8. (2:40) AI Agents page: the flow, recent activity, a different model per agent. Show a failure handled (e.g. a wrong key).
9. (2:55) Close: what is next.

## Submission checklist

- [ ] Live deployed URL (for example Vercel) opens and "Load sample data" works
- [ ] Repository public, `public/pdfjs/` committed
- [ ] Demo video uploaded and linked
- [ ] Write-up pasted into Devpost
- [ ] Licence chosen and added if you want one
- [ ] Rules read for IP and prior-work terms
