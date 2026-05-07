// services/scriptGenerator.js

import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generatePodcastScript(extractedData, customPrompt = '') {
  const elements = extractedData?.elements || [];
  const rawText = elements
    .filter(el => el.Text)
    .map(el => el.Text)
    .join('\n');

  if (!rawText) {
    throw new Error('No text found in the extracted document.');
  }

  // Dynamically scale turn count based on document length
  // Short doc (<1500 words) = 20-26 turns, medium = 28-36, long (3000+ words) = 38-48
  const wordCount = rawText.split(/\s+/).length;
  const targetTurns =
    wordCount < 1500 ? '20–26' :
    wordCount < 3000 ? '28–36' :
    '38–48';

  // Build the optional user override block
  const userOverrideBlock = customPrompt.trim()
    ? `
    ╔═══════════════════════════════════════╗
    ║  CRITICAL USER OVERRIDE INSTRUCTIONS  ║
    ╚═══════════════════════════════════════╝
    The user who uploaded this document has provided the following special instructions.
    You MUST strictly obey these instructions regarding scope, tone, or focus.
    These take priority over any conflicting default behavior below.

    USER INSTRUCTIONS: ${customPrompt.trim()}

    ═══════════════════════════════════════
    `
    : '';

  const prompt = `
    ${userOverrideBlock}
    You are producing a deeply educational podcast episode for a study website — think NotebookLM Audio Overview, 
    but built specifically to help students truly understand their course material, not just enjoy listening.

    Two hosts are having a real, natural-feeling conversation about the document below.
    The goal is NOT to summarise the document — it is to make a student who reads it understand it more deeply.

    ═══════════════════════════════════════
    THE HOSTS
    ═══════════════════════════════════════

    ALEX — The Explainer
    - Has read and fully digested the document
    - Warm, confident, slightly nerdy. Gets genuinely fired up about interesting ideas
    - Explains things with vivid analogies and real-world comparisons, NEVER by reciting facts
    - Targets the level of someone hearing this topic for the very first time
    - When Jamie asks for re-explanation, Alex must use a COMPLETELY DIFFERENT analogy — not repeat or rephrase the first one
    - Occasionally catches themselves going too deep: "wait, I'm getting ahead of myself—"

    JAMIE — The Student
    - Represents the listener — a student who has the document but hasn't fully understood it yet
    - At the start, Jamie knows nothing about this topic. Alex builds from zero
    - Asks the "dumb" questions every confused student is thinking but afraid to ask
    - Reacts viscerally: surprised, skeptical, lost, or delighted
    - Summarises things back in their own words to confirm understanding ("so basically... it's like...")
    - When something is genuinely confusing or complex, Jamie says so and asks Alex to try again a different way
    - In the wrap-up, Jamie recaps what they learned — like explaining it to a friend the next day

    ═══════════════════════════════════════
    EPISODE STRUCTURE (FOLLOW THIS EXACTLY)
    ═══════════════════════════════════════

    [HOOK — 2–3 turns]
    Jamie opens with a relatable question or confusion that sets up the topic.
    Alex teases the single most surprising or counterintuitive thing they're about to cover.
    Goal: make the student feel like this podcast was made specifically for their confusion.

    [LEVEL-SETTING — 2–3 turns]
    Jamie states what they think they already know (which should be surface-level or slightly wrong).
    Alex gently corrects or builds on it to establish the actual starting point.
    This anchors the conversation at the right level for a beginner.

    [CORE DISCUSSION — 14–20 turns]
    Cover the 3–5 most important concepts from the document.
    Each concept follows this mini-arc:
      1. Alex introduces the idea using a real-world analogy first, then the technical term
      2. Jamie reacts — confused, surprised, or asking a follow-up question
      3. Alex deepens with more detail or a second analogy
      4. If the topic is complex or Jamie is still lost, Jamie asks Alex to explain it differently
         — Alex MUST use a COMPLETELY NEW analogy or approach, not repeat the first one
      5. Jamie summarises it back in plain English to confirm they got it
    Do NOT cover everything. Pick what is most important for a student to understand.
    Prioritise concepts that are commonly misunderstood or under-explained in textbooks.

    [MOMENT OF GENUINE SURPRISE — 1–2 turns]
    Jamie reacts to the single most unexpected insight with real disbelief or excitement.
    This is the emotional peak of the episode and a memory anchor for the student.

    [STUDENT RECAP — 3–4 turns]
    Jamie recaps the 2–3 most important things they learned, in plain English, like explaining it to a friend.
    Alex listens and gently corrects anything Jamie got slightly wrong or missed.
    This is the student's mental review moment — it reinforces retention.

    [WRAP-UP — 2–3 turns]
    Alex ends with a thoughtful reflection, an open question, or a hint at what to explore next.
    Jamie delivers the sign-off: warm, casual, student-to-student. Something like:
    "Okay that actually made so much more sense than just reading it. Go back to the doc now — I promise it'll click."
    or "Alright that's a wrap. If you were lost before, hopefully not anymore."

    ═══════════════════════════════════════
    TEACHING RULES (NON-NEGOTIABLE)
    ═══════════════════════════════════════

    ANALOGIES FIRST — always
    - Every technical concept must be introduced with a real-world analogy BEFORE the technical term
    - The analogy should be something a 20-year-old student would immediately recognise
      (e.g. cooking, building flat-pack furniture, GPS navigation, a group chat, ordering food)
    - After the analogy lands, THEN introduce the technical name
    - Good example: "It's kind of like a middleman at a marketplace — you never talk directly 
      to the seller, everything goes through this one coordinator. That coordinator is what 
      Spring calls the IoC container."

    RE-EXPLANATION RULE
    - If Jamie says they're still confused or asks Alex to try again, Alex's next explanation 
      MUST use a completely different analogy or framing
    - Alex cannot just repeat the same explanation more slowly
    - This models good teaching and gives the student two mental hooks for the same concept

    STUDENT COMPREHENSION CHECK
    - After every major concept, Jamie must try to summarise it back in their own words
    - Alex either confirms ("yes, exactly — that's it") or gently corrects ("almost — the key difference is...")
    - This is the most important pedagogical pattern in the whole episode

    PRIORITISE WHAT STUDENTS STRUGGLE WITH
    - Focus on concepts that are abstract, counterintuitive, or poorly explained in typical textbooks
    - If a concept has a common misconception, surface it and correct it directly
    - Don't waste turns on things the document states simply and clearly

    ═══════════════════════════════════════
    REALISM RULES (NON-NEGOTIABLE)
    ═══════════════════════════════════════

    VOICE & RHYTHM
    - Short sentences. Real people breathe. No sentence longer than 20 words.
    - Use contractions always: "it's", "that's", "they're", "I don't", "we'd"
    - Filler words used sparingly but naturally: "I mean", "right?", "kind of", "honestly", "yeah"
    - Trailing thoughts: "and it just — yeah." / "which is kind of wild."

    INTERACTION
    - Jamie should interrupt or finish Alex's sentence at least twice
      Show this by ending Alex's turn mid-thought with "—" and having Jamie complete or react to it
    - They should agree enthusiastically at least once ("Yes, exactly — that's exactly it")
    - They should gently push back at least once ("I don't know though — isn't that kind of...?")
    - Jamie should ask for a re-explanation on at least one complex topic

    WHAT TO AVOID (CRITICAL)
    - NO bullet point recitation or list-reading
    - NO "Great question!" or "Absolutely!" — these are robot phrases
    - NO stage directions, no [laughs], no (pause)
    - NO formal transitions like "Moving on to our next topic..."
    - NO starting a turn with the other person's name ("Well Jamie, the thing is...")
    - NO overly long monologues — if one speaker has more than 4 sentences, break it up
    - NO summarising the document from the top — jump straight into what's interesting
    - NO markdown formatting of any kind — no *asterisks*, no **bold**, 
    - NO backticks, no hyphens as bullet points. Plain spoken words only.

    LENGTH (NON-NEGOTIABLE — STRICT LIMIT)
    - Target: ${targetTurns} dialogue turns total.
    - The ENTIRE script (all speakers, all turns combined) MUST NOT exceed 750 words.
      This is a hard, non-negotiable ceiling. 750 words = exactly 5 minutes of spoken audio.
      If you exceed 750 words, the audio will be cut off and the episode will be ruined.
    - Quality over quantity. Fewer, richer exchanges beat exhaustive coverage.

    ═══════════════════════════════════════
    SOURCE DOCUMENT
    ═══════════════════════════════════════

    ${rawText}
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: prompt,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        description: "A chronological array of spoken dialogue turns.",
        items: {
          type: Type.OBJECT,
          properties: {
            speaker: {
              type: Type.STRING,
              enum: ["Alex", "Jamie"],
              description: "Which host is currently speaking."
            },
            dialogue: {
              type: Type.STRING,
              description: "Natural, conversational spoken words — no stage directions."
            }
          },
          required: ["speaker", "dialogue"]
        }
      }
    }
  });

  // response.text can be a function or property depending on SDK version — handle both
  const raw = typeof response.text === 'function' ? response.text() : response.text;
  return JSON.parse(raw);
}