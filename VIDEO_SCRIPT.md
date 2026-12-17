# Papermia: demo video script (about 3 minutes)

Aim: show it working end to end, then show that it handles failure. Judges score architecture (35%), originality (25%), real-world use (25%) and demo clarity (15%), so each scene below is tied to one of those.

Spoken words are in quotes (about 140 words a minute, so roughly 420 words in all). Actions are in plain text.

## Before you record

- Pair a model on **AI Integration** (Gemini Flash is free and reads scanned pages). Keep your key off screen: blur the field, or pair it before recording and do not reopen that page.
- Start with a clean app: **Clear all data** at the bottom of the sidebar.
- Have the `Sample Files/` folder open in a second window, ready to drag from.
- Do one dry run of "Analyse this topic" first so you know it works and how long it takes (about 10 to 30 seconds). In the video, speed that part up or cut it.
- Set the browser zoom to 110 to 125% and close other tabs. Record at 1080p.
- Have a wrong key ready (for example `abcdefgh12345678`) for the failure scene.

## Script

### 0:00 Opening (15 s)
**Show:** the To-Do page.
> "This is Papermia, a multi-agent AI study planner. You give it your lecture notes and past exam papers, and it works out what to study, writes practice questions, and builds a schedule. Six agents, each with one job."

### 0:15 Upload (20 s)
**Show:** Upload page. Drag the four lecture-note files to the left panel and the three paper files to the right. Name the topic "Maclaurin Series" and press **Save topic**.
> "I'll upload a topic: PDF, PowerPoint, Markdown and CSV notes, and three past papers. One of them is a scan with no selectable text. Everything is read in the browser and stays there."

### 0:35 Files (10 s)
**Show:** Files page, step through a PDF page and the scanned paper.
> "Every file shows as it really looks, so I can check what the AI is reading."

### 0:45 Analyst (35 s)
**Show:** PYP/Tutorial analysis. Select the topic, press **Analyse this topic**. When the findings appear, step through one: the highlighted PDF page, then a plum highlight on the scanned paper. Press **Make the page larger**, then **Open the whole file at this page**.
> "The Analyst reads the notes and the papers together and finds which notes the exams test most. Each finding points at the real page, with the exact words highlighted. On the scanned paper, where there's no text to search, the model draws a box. And I can open the whole file at that spot."

### 1:20 Rule writer (15 s)
**Show:** Set custom rules, then **Write a rule with AI**. Type "I only have time for questions worth 8 marks or more". Press **Write the rule**, then **Preview with AI**.
> "I can tell it in plain words what matters to me. The Rule writer turns that into a rule, and I can preview it before anything is saved."

### 1:35 Question writer and Critic (25 s)
**Show:** Quiz page, the AI button, ask for 3 questions. Show the result, then open the Critic's rejection reason.
> "The Question writer drafts questions in the style of my past papers. Then a second agent, the Critic, checks each one against my own notes and rejects the ones the notes don't support. Here it rejected one, and tells me why."

### 2:00 Coach and Planner (30 s)
**Show:** Answer a couple of questions. Evaluation: **Ask AI for a study plan**. Then To-Do: **Edit tests/finals**, add a test two weeks away, **Plan my study**, **Make the plan with AI**. Untick one session and **Add** the rest.
> "The Coach reads my quiz results. The Planner then turns my test date, my preparation, and what the other agents found into dated study sessions. Code checks every suggestion, so a date after the test or an invented topic is dropped, and I choose what to keep."

### 2:30 Reliability (25 s)
**Show:** AI Integration: try pairing with the wrong key and show the readable error. Then To-Do, **Make a basic plan (no AI)**. Then the AI Agents page: the flow, a different model chosen for one agent, and the **Recent activity** list showing a failed run.
> "When something goes wrong, it says so in plain words and changes nothing. Every agent retries once on a bad reply. If there's no model at all, the Planner still makes a plan without AI. And every agent run, including failures, shows up here with the model it used."

### 2:55 Close (10 s)
**Show:** the To-Do page with the planned sessions on the calendar.
> "Papermia: your own notes and past papers in, a grounded study plan out. Thanks for watching."

## If you run long

Cut in this order: the Rule writer scene (1:20), then the Files scene (0:35). Keep the Analyst, the Critic and the reliability scenes: those carry the technical score.

## Things not to claim

- Do not say it has accounts, cloud sync, or works offline: it stores everything in the browser and the AI features need a model and internet.
- Do not promise the highlight box on scanned pages is exact: say the model draws it.
