// services/scriptGenerator.js
import { GoogleGenAI, Type } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function generatePodcastScript(extractedData) {
  // 1. Clean up the Adobe JSON: Grab just the text content
  const elements = extractedData?.elements || [];
  const rawText = elements
    .filter(el => el.Text)
    .map(el => el.Text)
    .join('\n');

  if (!rawText) {
    throw new Error('No text found in the extracted document.');
  }

  // 2. The Supercharged "NotebookLM" Prompt
  const prompt = `
    You are an expert audio producer writing a highly realistic, unscripted-sounding podcast. 
    Analyze the provided document and create a deeply engaging conversation between two hosts.

    THE HOSTS:
    1. "Expert": The lead host who fully understands the document. They are passionate, explanatory, and drive the narrative.
    2. "Co-founder": The curious color-commentator. They act as the audience surrogate. They ask questions, summarize complex points with metaphors, and get genuinely surprised or excited.

    RULES FOR EXTREME REALISM (CRITICAL):
    - NO ROBOTIC READING: Never just read lists or bullet points. Synthesize the meaning behind the text.
    - BANTER & MESSINESS: People don't speak perfectly. Use filler words ("Um", "Ah", "Like", "I mean", "You know"). 
    - INTERRUPTIONS: Have them occasionally cut each other off or finish each other's sentences.
    - PACING: Keep sentences relatively short so the final Text-to-Speech audio sounds like natural breathing.
    - NO STAGE DIRECTIONS: Output ONLY the spoken dialogue. No [laughs] or (sighs) in the text.
    
    Source Text to Discuss:
    ${rawText}
  `;

  // 3. Call Gemini: Force it to reply in a strict JSON structure
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash', // Flash is perfect for fast, massive text ingestion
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
              enum: ["Expert", "Co-founder"],
              description: "Which host is currently speaking."
            },
            dialogue: {
              type: Type.STRING,
              description: "The highly realistic, conversational words they say."
            }
          },
          required: ["speaker", "dialogue"]
        }
      }
    }
  });

  // 4. Return the parsed JSON array
  return JSON.parse(response.text);
}