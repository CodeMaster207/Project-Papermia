# Papermia

A multi-agent AI study planner that learns from past exam papers, then builds your study schedule and practice questions around them.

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
