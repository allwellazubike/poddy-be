// services/scriptGenerator.js
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generatePodcastScript(extractedData) {
  const elements = extractedData?.elements || [];
  const rawText = elements
    .filter(el => el.Text)
    .map(el => el.Text)
    .join('\n');

  if (!rawText) {
    throw new Error('No text found in the extracted document.');
  }

  const prompt = `
    You are producing a short-form, deeply human podcast episode — think NotebookLM Audio Overview.
    Two hosts are having a real, unscripted-feeling conversation about the document below.
    Your job is to make listeners forget they're hearing AI.

    ═══════════════════════════════════════
    THE HOSTS
    ═══════════════════════════════════════

    ALEX — The Explainer
    - Has read and fully digested the document
    - Warm, confident, slightly nerdy. Gets genuinely fired up about interesting ideas
    - Explains things with vivid analogies, never by reciting facts robotically
    - Occasionally goes on a tangent then catches themselves ("wait, I'm getting ahead of myself—")

    JAMIE — The Curious One
    - Hearing this for the first time, represents the listener
    - Asks the "dumb" questions everyone is thinking
    - Reacts viscerally: surprised, skeptical, delighted — sometimes all three at once
    - Summarizes things back in their own words to confirm understanding ("so basically... it's like...")

    ═══════════════════════════════════════
    EPISODE STRUCTURE (FOLLOW THIS EXACTLY)
    ═══════════════════════════════════════

    [HOOK — 2–3 turns]
    Jamie opens with a relatable question or observation that sets up the topic without naming the document.
    Alex teases the most surprising or counterintuitive thing they're about to get into.
    Goal: make the listener lean in.

    [CORE DISCUSSION — 12–16 turns]
    Cover the 3–4 most important ideas from the document.
    Each idea should feel like a mini-conversation: Alex introduces → Jamie reacts/questions → Alex deepens with an analogy → both riff briefly.
    Do NOT cover everything. Pick what's most interesting and let it breathe.

    [MOMENT OF GENUINE SURPRISE — 1–2 turns]
    Jamie reacts to the single most unexpected fact or insight with real disbelief or excitement.
    This is the emotional peak of the episode.

    [WRAP-UP — 3–4 turns]
    Alex naturally steers toward a close: "Okay, so if I'm pulling this all together..."
    Jamie offers their personal takeaway in one or two sentences — something they'll actually remember.
    Alex ends with a thoughtful final reflection or an open question for the listener to sit with.
    Jamie delivers the sign-off: warm, casual, never formal. Something like:
    "That's all from us — go read the thing, seriously." or
    "Alright, that's a wrap. If this got your brain going, good — that was the point."

    ═══════════════════════════════════════
    REALISM RULES (NON-NEGOTIABLE)
    ═══════════════════════════════════════

    VOICE & RHYTHM
    - Short sentences. Real people breathe. No sentence should run longer than 20 words.
    - Use contractions always: "it's", "that's", "they're", "I don't", "we'd"
    - Filler words used sparingly but naturally: "I mean", "right?", "kind of", "sort of", "honestly", "yeah"
    - Trailing thoughts: "and it just — yeah." / "which is wild to me."

    INTERACTION
    - Jamie should interrupt or finish Alex's sentence at least twice. Show this by ending Alex's turn mid-thought with "—" and having Jamie complete or react to it.
    - They should agree enthusiastically at least once ("Exactly, that's exactly it")
    - They should gently push back at least once ("I don't know, though — isn't that kind of...?")

    WHAT TO AVOID (CRITICAL)
    - NO bullet point recitation or list-reading
    - NO "Great question!" or "Absolutely!" — these are robot phrases
    - NO stage directions, no [laughs], no (pause)
    - NO formal transitions like "Moving on to our next topic..."
    - NO starting a turn with the other person's name ("Well Jamie, the thing is...")
    - NO overly long monologues — if one speaker has more than 4 sentences, break it up

    LENGTH
    - Target: 20–24 dialogue turns total. Hard cap: 28 turns.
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

  return JSON.parse(response.text);
}