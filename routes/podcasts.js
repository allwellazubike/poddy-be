// routes/podcasts.js
import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import sql from '../config/neon.js';
import { extractPDF } from '../services/pdfExtractor.js';
import { generatePodcastScript } from '../services/scriptGenerator.js'; 

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// POST /api/podcasts/upload
router.post('/upload', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file uploaded.' });
  }

  const userId = req.auth.userId; 
  const podcastId = uuidv4();

  try {
    // 1. Initial Insert
    await sql`
      INSERT INTO podcasts (id, user_id, original_filename, status)
      VALUES (${podcastId}, ${userId}, ${req.file.originalname}, 'uploaded')
    `;

    // 2. 🔥 THE FIX: Actually CALL the function here
    // We don't 'await' it so the user gets an immediate response
    processExtraction(podcastId, req.file.buffer).catch(err => {
      console.error(`🔴 Critical Pipeline Error for ${podcastId}:`, err);
    });

    // 3. Respond to client
    res.status(202).json({
      id: podcastId,
      status: 'uploaded',
      message: 'Processing started. Watch your terminal for progress.'
    });

  } catch (error) {
    console.error("🔴 Failed to initialize upload:", error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

/**
 * 🎙️ MASTER BACKGROUND WORKER
 * Handles Adobe Extraction -> Gemini Scripting
 */
async function processExtraction(podcastId, fileBuffer) {
  try {
    console.log(`\n--- 🚀 Starting Pipeline for: ${podcastId} ---`);

    // --- PHASE 1: ADOBE ---
    await sql`UPDATE podcasts SET status = 'extracting' WHERE id = ${podcastId}`;
    console.log("⏳ Step 1: Adobe is extracting PDF structure...");
    
    const extractedData = await extractPDF(fileBuffer);
    console.log("✅ Step 1 Complete: Data extracted.");
    
    // Save extraction and move to writing
    await sql`
      UPDATE podcasts 
      SET extracted_json = ${extractedData}, status = 'writing' 
      WHERE id = ${podcastId}
    `;

    // --- PHASE 2: GEMINI ---
    console.log("⏳ Step 2: Gemini is writing the NotebookLM-style script...");
    const scriptJson = await generatePodcastScript(extractedData);
    console.log("✅ Step 2 Complete: Script generated.");
    
    // Save script and mark as ready for TTS
    await sql`
      UPDATE podcasts 
      SET script = ${JSON.stringify(scriptJson)}, status = 'synthesizing' 
      WHERE id = ${podcastId}
    `;

    console.log(`--- ✨ SUCCESS: ${podcastId} is ready for audio! ---\n`);

  } catch (error) {
    console.error(`\n❌ PIPELINE CRASHED for ${podcastId}:`);
    console.error(error);
    await sql`UPDATE podcasts SET status = 'failed' WHERE id = ${podcastId}`;
  }
}

// GET /api/podcasts/:id/status
router.get('/:id/status', async (req, res) => {
  const [podcast] = await sql`
    SELECT id, status FROM podcasts
    WHERE id = ${req.params.id} AND user_id = ${req.auth.userId}
  `;

  if (!podcast) {
    return res.status(404).json({ error: 'Podcast not found or access denied.' });
  }

  res.json({ id: podcast.id, status: podcast.status });
});

export default router;