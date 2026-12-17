# Sample files for trying Papermia

Original study material on one topic, **Maclaurin series**, made for this project (nothing here is copied from a real course). Use it to try the whole app without gathering your own files.

## What is here

| File | Goes in | What it shows |
|---|---|---|
| `Topic 5 - Maclaurin Series/Lecture notes/Topic 5 notes.pdf` | Lecture notes | A 4-page typed PDF with maths: definition, standard series, radius of convergence, remainder |
| `Topic 5 - Maclaurin Series/Lecture notes/Topic 5 slides.pptx` | Lecture notes | A 6-slide PowerPoint deck on the same topic |
| `Topic 5 - Maclaurin Series/Lecture notes/Topic 5 formula sheet.md` | Lecture notes | Markdown with LaTeX maths and a table |
| `Topic 5 - Maclaurin Series/Lecture notes/Topic 5 flashcards.csv` | Lecture notes | A small spreadsheet-style file |
| `Past papers and tutorials/Sample Paper 2025 (typed).pdf` | Tutorial / PYP | A typed past paper (4 questions with marks) |
| `Past papers and tutorials/Sample Paper 2024 (scanned).pdf` | Tutorial / PYP | A **scanned-style** paper: pictures only, no selectable text, a little skewed and noisy. Papermia detects this and sends page images to a model that can read images |
| `Past papers and tutorials/Tutorial 5 questions.docx` | Tutorial / PYP | A Word tutorial sheet |

## Try it

1. Open **Upload**. Drop the four lecture-note files in the left panel and the three paper files in the right panel. Name the topic "Maclaurin Series" and press **Save topic**.
2. **Files** shows every file as it looks, page by page.
3. Pair a model on **AI Integration** (Gemini has a free tier; use a model that can read images for the scanned paper), then open **PYP/Tutorial analysis** and press **Analyse this topic**. Each finding opens the real page with the spot highlighted.
4. Try **Quiz** (the AI button writes questions, and the Critic checks them), **Evaluation** (Ask AI for a study plan) and **To-Do** (Plan my study, which needs a test date: use "Edit tests/finals" first).

## What a good result looks like

The papers test these notes most, so the Analyst should rank them high:

- **Series of $e^x$ and by substitution** ($e^{2x}$, $e^{-x^2}$): Papers 2025 Q1, 2024 Q5, Tutorial Q1, Q2 (notes 5.2 to 5.4)
- **Radius of convergence by the ratio test**: 2025 Q2, 2024 Q3, Tutorial Q4, Q5 (notes 5.5)
- **Lagrange remainder and error bounds**: 2025 Q4, 2024 Q4, Tutorial Q6 (notes 5.6)
- **Standard series for $\sin x$, $\cos x$, $\ln(1+x)$**: 2025 Q3, 2024 Q1, Q2 (notes 5.3)
- **Limits using series**: 2025 Q3(b), Tutorial Q7 (notes 5.7)

## Worked answers (to check the AI against)

**Sample Paper 2025**

1. $e^{2x}=1+2x+2x^2+\tfrac43x^3$
2. $R=2$
3. (a) $\sin x=x-\tfrac{x^3}{6}+\tfrac{x^5}{120}$. (b) The limit is $\tfrac16$.
4. $e^{0.5}\approx1.6458$; the error is at most $\tfrac{2\times0.5^4}{4!}\approx0.0052$.

**Sample Paper 2024**

1. $\cos x=1-\tfrac{x^2}{2}+\tfrac{x^4}{24}$
2. $\ln(1+x)=x-\tfrac{x^2}{2}+\tfrac{x^3}{3}$, valid for $-1<x\le1$
3. $R=\infty$ (the ratio $\tfrac{|x|}{n+1}\to0$)
4. $e^{0.2}\approx1.22$; the error is at most $\tfrac{e^{0.2}\times0.2^3}{3!}<\tfrac{1.25\times0.008}{6}\approx0.00167<0.002$.
5. $e^{-x^2}=1-x^2+\tfrac{x^4}{2}$

**Tutorial 5**

1. $e^{3x}=1+3x+\tfrac92x^2+\tfrac92x^3$
2. $\sin2x=2x-\tfrac43x^3+\tfrac{4}{15}x^5$
3. $\tfrac1{1+x^2}=1-x^2+x^4-x^6$
4. $R=1$
5. $R=\tfrac13$
6. $\cos0.3\approx1-\tfrac{0.09}{2}=0.955$; the error is at most $\tfrac{0.3^3}{3!}=0.0045$.
7. The limit is $\tfrac12$.
