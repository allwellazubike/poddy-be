import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import sql from '../config/neon.js';
import { extractPDF } from '../services/pdfExtractor.js';
import { generatePodcastScript } from '../services/scriptGenerator.js'; 

const router = Router();
// use memory storage so the file is available as a buffer in req.file.buffer
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// POST /api/podcasts/upload
router.post('/upload', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file uploaded.' });
  }

  // clerk middleware provides the authenticated user ID as req.auth.userId
  const userId = req.auth.userId;
  const podcastId = uuidv4();

  try {
    // create a database record for the podcast
    await sql`
      INSERT INTO podcasts (id, user_id, original_filename, status)
      VALUES (${podcastId}, ${userId}, ${req.file.originalname}, 'uploaded')
    `;

    // start the extraction process in the background
    async function processExtraction(podcastId, fileBuffer) {
  try {
    // Phase 1: Adobe Extraction
    await sql`UPDATE podcasts SET status = 'extracting' WHERE id = ${podcastId}`;
    const extractedData = await extractPDF(fileBuffer);
    
    // Save Adobe's JSON and move to the writing phase
    await sql`
      UPDATE podcasts 
      SET extracted_json = ${extractedData}, status = 'writing' 
      WHERE id = ${podcastId}
    `;

    // Phase 2: Gemini Script Generation
    const scriptJson = await generatePodcastScript(extractedData);
    
    // Save Gemini's script array and mark as ready for Text-to-Speech
    await sql`
      UPDATE podcasts 
      SET script = ${scriptJson}, status = 'synthesizing' 
      WHERE id = ${podcastId}
    `;

    console.log(`✅ Highly realistic script generated for ${podcastId}`);

  } catch (error) {
    console.error(`Pipeline failed for podcast ${podcastId}:`, error);
    await sql`UPDATE podcasts SET status = 'failed' WHERE id = ${podcastId}`;
  }
}

    // respond to the client immediately
    res.status(202).json({
      id: podcastId,
      status: 'uploaded',
      message: 'Extraction started. Poll GET /api/podcasts/:id/status to check progress.'
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to initialize podcast generation.' });
  }
});

// background task (would move to a dedicated 'workers/' folder later)
async function processExtraction(podcastId, fileBuffer) {
  await sql`UPDATE podcasts SET status = 'extracting' WHERE id = ${podcastId}`;
  
  const extractedData = await extractPDF(fileBuffer);
  
  await sql`
    UPDATE podcasts
    SET extracted_json = ${extractedData}, status = 'extracted'
    WHERE id = ${podcastId}
  `;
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