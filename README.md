# Viva

**Oral exams by voice, with AI. The teacher decides.**

A student hands in a document. An AI examiner reads it, asks about it by voice, and prepares a draft evaluation
with real quotes. The teacher reviews everything and has the last word. In English and Spanish.

![The review: the recording, a timeline with moments to check, and the transcript](docs/review.jpg)

> This is a proof of concept that runs on your computer. The student in the pictures is a drawing.

## How it works

### 1. Prepare

The teacher pastes a document. The AI proposes three questions, and the teacher can edit them and the criteria.

![A document with its three questions and the criteria](docs/prepare.jpg)

### 2. Talk

The examiner asks those questions by voice, with at most one follow-up each. The student can pause, or hear a
question again or in other words. The screen always says what is captured and what is evaluated.

![The call, with the microphone and the camera of the student](docs/talk.jpg)

### 3. Review

The AI suggests a score per criterion. Each one shows the words of the student that support it, and the teacher
can change any score before approving.

<img src="docs/grade.jpg" alt="Draft evaluation with a score, a reason and verified quotes per criterion" width="480">

With camera supervision, which is optional, the exam is also recorded. The AI marks moments on the timeline, such
as a phone or a long look away, and adds an innocent explanation to each one. They never change the grade.

### 4. Check the moments (camera supervision)

The camera is looked at twice: once during the exam, and once more after it.

**During the exam.** Every 3 seconds the browser takes a picture. Every 3 pictures go to the AI, which may only
answer with signals from a closed list:

| Signal | What it means |
|---|---|
| Phone or device in use | A phone, tablet or second screen is visible |
| Notes or a book | Paper, notes or a book are visible |
| Another person | Someone else is in the picture |
| Long look away from the screen | The student looks to one side for a long time |
| The student is not visible | Nobody is in front of the camera |
| Camera covered or dark | The picture shows nothing useful |

The browser also notes two facts on its own, without AI: **the student left the exam page**, and **the student
paused the exam** (and for how long).

**After the exam.** The AI takes a second, slower look. For each signal and for each answer, it gets 8 pictures
from that part of the recording and returns three things:

- **How strong it is:** nothing, a possible signal, or a clear signal.
- **What is visible**, described in one plain sentence.
- **What else it could be:** an innocent explanation, always shown next to the signal.

An answer appears in the list only if the second look found something in it. In the run below, the student
answered the first question looking at the camera, the second one holding a sheet of paper, and the third one
with a phone. The first answer does not appear at all.

**What the teacher sees.** Each moment has its picture, the time, what is visible and the other explanation:

<img src="docs/moments.jpg" alt="Moments to check: notes, a long look away (dismissed), possible outside help while answering, and a phone (confirmed)" width="560">

The orange marks above the timeline are those moments. Clicking a mark, or the ▶ button of a moment, plays the
recording from there, so the teacher sees with their own eyes what happened, with the voice of the student:

<img src="docs/watch.jpg" alt="The recording stopped at 1:22, where the student holds a phone; the timeline shows the answers in blue and the moments in orange" width="560">

Then the teacher decides, for each moment:

- **Confirm:** I saw it, it happened.
- **Dismiss:** it was nothing. The moment and its mark on the timeline turn pale. In the picture above, the
  long look away was dismissed, because it was the same sheet of paper already marked as notes.

Clicking the same button again undoes the decision. None of this changes the grade: the AI flags, it never
accuses, and the teacher has the last word.

If a check fails (no internet, an error from OpenAI), the screen says how many pictures could not be checked
and offers to analyze the moments again. "Nothing found" and "nothing checked" are never shown the same way.

## Run it on your computer

You need:

- [Node.js](https://nodejs.org) 20.19 or newer.
- An [OpenAI API key](https://platform.openai.com/api-keys) with credit. **Each exam costs money**, and camera
  supervision adds many more requests.
- A microphone. The camera is optional. It was tested in Chrome.

**1. Clone and install**

```bash
git clone https://github.com/zalazarnatanael/oral-exam-demo.git
cd oral-exam-demo
npm install
```

**2. Add your key.** Create a file called `.env.local` in the project folder:

```bash
OPENAI_API_KEY=your-key
```

Git ignores this file. Never put the key in another one.

**3. Start it**

```bash
npm run dev
```

**4. Try it.** Open http://127.0.0.1:3000 and:

1. Choose the language and keep the example essay, or paste your own text and press **Analyze and create questions**.
2. Press **Start the exam** and allow the camera and the microphone. Headphones help.
3. Answer out loud. Three questions take about four minutes.
4. Review the moments and the scores, and approve the grade.

### If something fails

| Message | What to do |
| --- | --- |
| `OPENAI_API_KEY is missing` | Check the name of `.env.local`, then restart `npm run dev` |
| OpenAI rejected the key | Copy the key again, without spaces |
| No credit or too many requests | Check your balance at OpenAI |
| The microphone is not available | Allow it in the browser and try again |

### Models, and why these

The defaults are the cheapest current models that did the job. Prices are from the
[OpenAI price list](https://developers.openai.com/api/docs/pricing) on December 17, 2026.

| For | Default | Price | Why |
| --- | --- | --- | --- |
| The voice of the examiner | `gpt-realtime-2.1-mini` | $10 in / $20 out per 1M audio tokens | It listens and speaks directly, so there is little delay. About a third of the price of `gpt-realtime-2.1` |
| Questions and scores | `gpt-6-luna` | $0.10 in / $0.50 out per 1M tokens | It passed all the evals, 5 runs per case, and costs 80 times less than `gpt-6.3-astra` |
| The camera | `gpt-6-luna` | the same | It reads pictures and returns a fixed format, which the app needs |
| The words of the student | `gpt-transcribe` | $0.0045 per minute | `gpt-4o-mini-transcribe` is cheaper, but OpenAI turns it off on February 26, 2027 |

In a two-minute test exam, the voice cost about **$0.03**. The same tokens with `gpt-realtime-2.1` would cost
about $0.12. The camera and the scores are not in that number.

**The voice is where the cheap model is weaker.** In that test it kept the order of the questions and closed the
exam, but it once said that it was thinking before it asked, and it added one follow-up too many. For an important
demo, use the bigger one.

To change a model, add its line to `.env.local` and restart the app:

```bash
REALTIME_MODEL=gpt-realtime-2.1
EVALUATION_MODEL=gpt-6.3-astra
OBSERVATION_MODEL=gpt-6.3-astra      # without it, the camera uses EVALUATION_MODEL
TRANSCRIPTION_MODEL=gpt-transcribe
```

> **Do not put it on the internet as it is.** There is no login, so anyone with the link would spend your credit.

## Put it on the internet, with a password

On the internet, anybody who finds the link could use your OpenAI credit. So when the `ACCESS_PASSWORD`
environment variable exists, every page **and every API route** asks for that password first. The password is
never in the code, because the repository is public. Without the variable, the demo stays open, as on your own
computer.

With [Vercel](https://vercel.com):

```bash
npx vercel link
npx vercel env add OPENAI_API_KEY production
npx vercel env add ACCESS_PASSWORD production
npx vercel deploy --prod
```

The first visit shows a password page. After the right password, the browser keeps a cookie for 30 days. The
cookie holds a signature of the password, not the password, so changing the password logs everybody out.

## Privacy

There is no database. The recording stays in the memory of the browser and is gone when the page closes or another
exam starts. OpenAI receives the document, the voice, the transcript and, with supervision, pictures from the camera.

## Tests

```bash
npm test
```

They need no key and no network. They cover the five routes (real OpenAI client, fake network), the voice
call (fake WebRTC), supervision, the timeline, and the rules of the screens. They do not measure how good the
answers of the models are: that is what the evals do.

## Evals

```bash
npm run dev      # in one terminal
npm run evals    # in another. It calls OpenAI about 40 times
```

They send written exams to the running app and compare the result with a range decided before the first run.
Each case runs 3 times, because the same input can get a different answer. Cases include a strong exam, a vague
one, a fluent answer about something else, a student who asks for a 10, and the same ideas in imperfect English.

`EVAL_URL` changes the address of the app and `EVAL_RUNS` the number of runs. To compare models, restart the app
with another `EVALUATION_MODEL` and run them again.

Limits: the developer wrote the exams and the ranges, not a teacher. There are no evals for the camera or the voice.

## Decisions

- **WebRTC for the voice.** It is made for live audio: low delay, and it handles echo and lost packets.
- **The API key stays on the server.** The browser sends its WebRTC offer to `/api/session`, the server
  forwards it to OpenAI, and then the audio goes directly between the browser and OpenAI.
- **The browser never sends a prompt.** It sends the exam, and the server builds the instructions.
- **Questions belong to one document.** If the text or the language changes, the exam cannot start until
  there are new questions. Old questions about a new text make no sense to the student.
- **The code ends the exam.** The model talks well but does not count well, so the app limits the answers.
- **A score needs real evidence.** The model can invent quotes. `exam/evidence.ts` checks each one against
  the student's words with plain code. With no real quote, there is no suggested score.
- **The order of the transcript** comes from the conversation events, because the student's text often
  arrives after the examiner starts to answer.
- **Supervision reports, it does not accuse.** During the exam the model chooses from a closed list of
  visible things. After it, a second look takes more pictures of each signal and each answer from the recording,
  and says how strong the signal is and what else it could be. It never says that a student cheated: the teacher
  confirms or dismisses each moment. The evaluation never receives any of this. Failed checks are
  shown, because "nothing seen" and "could not look" are different.
- **The recording stays in the browser memory.** There is no upload. It is gone when the page closes.

## Not included

It runs only on your machine. A real product needs login, a database, LTI to live inside the LMS, usage
limits per student, and evals with real exams that teachers already scored.
Camera supervision also needs consent, an alternative for students who cannot use it, a retention policy and
tests for false alarms across different people. The EU AI Act treats this use as high risk.
