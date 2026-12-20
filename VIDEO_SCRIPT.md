# Papermia: demo video script (about 3 minutes)

Aim: show it working end to end, then show that it handles failure. Judges score architecture (35%), originality (25%), real-world use (25%) and demo clarity (15%), so each scene below is tied to one of those.

Spoken words are in quotes (about 140 words a minute, so roughly 420 words in all). Actions are in plain text. The narration is a casual third-person voice-over (Papermia and "the student" are the characters, never "I"), so say it in your own words and don't read it stiffly. Small stumbles are fine; it sounds more real.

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
> "Meet Papermia. Picture a student with a test coming up and no clue what to study first. Papermia takes their lecture notes and old exam papers, figures out what actually matters, writes practice questions, and plans their study time. Under the hood it's six little AI agents, and each one has just one job."

### 0:15 Upload (20 s)
**Show:** Upload page. Drag the four lecture-note files to the left panel and the three paper files to the right. Name the topic "Maclaurin Series" and press **Save topic**.
> "First, a new topic. The student drops in notes as a PDF, slides, Markdown and a CSV, plus three past papers. One of those papers is just a scan, so there's no text to select. And nothing leaves the browser while Papermia reads them."

### 0:35 Files (10 s)
**Show:** Files page, step through a PDF page and the scanned paper.
> "The files show up exactly as they look, so the student can double-check what the AI is actually reading."

### 0:45 Analyst (35 s)
**Show:** PYP/Tutorial analysis. Select the topic, press **Analyse this topic**. When the findings appear, step through one: the highlighted PDF page, then a plum highlight on the scanned paper. Press **Make the page larger**, then **Open the whole file at this page**.
> "Next, the Analyst reads the notes and the papers together and works out which bits the exams love to test. Every finding points at the real page with the exact words highlighted, so nobody has to just take the AI's word for it. For the scan there's no text to search, so the model draws a box instead. The page can be blown up, or the whole file opened right at that spot."

### 1:20 Rule writer (15 s)
**Show:** Set custom rules, then **Write a rule with AI**. Type "I only have time for questions worth 8 marks or more". Press **Write the rule**, then **Preview with AI**.
> "Got a personal way of studying? Just say it. Something like 'only questions worth 8 marks or more'. The Rule writer turns that into a proper rule, and the student can preview it before it's saved."

### 1:35 Question writer and Critic (25 s)
**Show:** Quiz page, the AI button, ask for 3 questions. Show the result, then open the Critic's rejection reason.
> "The Question writer makes new questions in the style of the past papers. But AI makes stuff up sometimes, so a second agent, the Critic, checks every question against the student's own notes. Here it throws one out, and says why."

### 2:00 Coach and Planner (30 s)
**Show:** Answer a couple of questions. Evaluation: **Ask AI for a study plan**. Then To-Do: **Edit tests/finals**, add a test two weeks away, **Plan my study**, **Make the plan with AI**. Untick one session and **Add** the rest.
> "After a few questions, the Coach looks at how the student did. Then the Planner takes the test date, how ready they are, and what the other agents found, and turns it into actual study sessions on actual days. It isn't trusted blindly, though: plain code checks every suggestion, so a date after the test or a topic the AI made up just gets dropped. Then the student picks what to keep."

### 2:30 Reliability (25 s)
**Show:** AI Integration: try pairing with the wrong key and show the readable error. Then To-Do, **Make a basic plan (no AI)**. Then the AI Agents page: the flow, a different model chosen for one agent, and the **Recent activity** list showing a failed run.
> "Things break, so Papermia is built to fail nicely. Wrong key? It says so in plain words and doesn't touch anything. Every agent tries again once if the reply's garbage. And with no AI at all, the Planner still hands over a basic plan. Every run, even the failed ones, shows up here with the model it used."

### 2:55 Close (10 s)
**Show:** the To-Do page with the planned sessions on the calendar.
> "That's Papermia: your own notes and past papers go in, and a study plan you can actually trust comes out. Thanks for watching!"

## If you run long

Cut in this order: the Rule writer scene (1:20), then the Files scene (0:35). Keep the Analyst, the Critic and the reliability scenes: those carry the technical score.

## Things not to claim

- Do not say it has accounts, cloud sync, or works offline: it stores everything in the browser and the AI features need a model and internet.
- Do not promise the highlight box on scanned pages is exact: say the model draws it.
