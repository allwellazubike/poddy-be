import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import sql from '../config/neon.js';
import { extractPDF } from '../services/pdfExtractor.js';
import { generatePodcastScript } from '../services/scriptGenerator.js'; 
import { synthesizePodcast } from '../services/ttsSynthesizer.js';
import { uploadAudioToCloudinary } from '../services/uploader.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

// POST /api/podcasts/upload
router.post('/upload', upload.single('pdf'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No PDF file uploaded.' });
  }

  const userId = req.auth.userId;
  const customPrompt = req.body.customPrompt || '';
  
  // 🚨 NEW: Extract the public toggle from the frontend (FormData sends it as a string)
  const isPublic = req.body.isPublic === 'true'; 
  const category = req.body.category || 'General';
  
  const podcastId = uuidv4();

  try {
    // 🚨 NEW: Added is_public to the initial Insert
    await sql`
      INSERT INTO podcasts (id, user_id, original_filename, status, is_public, category)
      VALUES (${podcastId}, ${userId}, ${req.file.originalname}, 'uploaded', ${isPublic}, ${category})
    `;

    // we don't 'await' it so the user gets an immediate response
    processExtraction(podcastId, req.file.buffer, customPrompt).catch(err => {
      console.error(`Critical Pipeline Error for ${podcastId}:`, err);
    });

    // respond to client
    res.status(202).json({
      id: podcastId,
      status: 'uploaded',
      message: 'Processing started. Watch your terminal for progress.'
    });

  } catch (error) {
    console.error(" Failed to initialize upload:", error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// adobe handles extracting and gemini handles scripting 
async function processExtraction(podcastId, fileBuffer, customPrompt) {
  try {
    console.log(`\n--- Starting Pipeline for: ${podcastId} ---`);

    // phase 1 adobe
    await sql`UPDATE podcasts SET status = 'extracting' WHERE id = ${podcastId}`;
    console.log("Adobe is extracting PDF structure...");
    
    const extractedData = await extractPDF(fileBuffer);
    console.log("Data extracted.");
    
    // save extraction and move to writing
    await sql`
      UPDATE podcasts 
      SET extracted_json = ${extractedData}, status = 'writing' 
      WHERE id = ${podcastId}
    `;

    // phase 2 gemini 
    console.log("Gemini is writing the script...");
    const scriptJson = await generatePodcastScript(extractedData, customPrompt);
    console.log("Script generated.");
    
    // save script and mark as ready for TTS
    await sql`
      UPDATE podcasts 
      SET script = ${JSON.stringify(scriptJson)}, status = 'synthesizing' 
      WHERE id = ${podcastId}
    `;

    // phase 3 deepgram TTS
    console.log("Deepgram is generating the audio...");
    const audioFilename = `${podcastId}.mp3`;
    
    // 1. Generate the local file
    const localAudioPath = await synthesizePodcast(scriptJson, 'audio', audioFilename);

    // 2. Upload to Cloudinary and delete the local file
    const cloudAudioUrl = await uploadAudioToCloudinary(localAudioPath);

    // 3. Save the CLOUD URL to your Neon Database
    await sql`
      UPDATE podcasts 
      SET audio_url = ${cloudAudioUrl}, status = 'done' 
      WHERE id = ${podcastId}
    `;

    console.log(`--- SUCCESS: ${podcastId} is fully complete and in the cloud! ---\n`);

  } catch (error) {
    console.error(`\n PIPELINE CRASHED for ${podcastId}:`);
    console.error(error);
    await sql`UPDATE podcasts SET status = 'failed' WHERE id = ${podcastId}`;
  }
}

// GET /api/podcasts/:id/status
router.get('/:id/status', async (req, res) => {
  // added audio url to the query
  const [podcast] = await sql`
    SELECT id, status, audio_url FROM podcasts
    WHERE id = ${req.params.id} AND user_id = ${req.auth.userId}
  `;

  if (!podcast) {
    return res.status(404).json({ error: 'Podcast not found or access denied.' });
  }

  //send audio_url back to the frontend
  res.json({ 
    id: podcast.id, 
    status: podcast.status,
    audioUrl: podcast.audio_url
  });
});

// 🚨 NEW: GET /api/podcasts (The "My Library" route)
router.get('/', async (req, res) => {
  try {
    const podcasts = await sql`
      SELECT id, original_filename, status, audio_url, created_at, category
      FROM podcasts 
      WHERE user_id = ${req.auth.userId}
      ORDER BY created_at DESC
    `;
    res.json(podcasts);
  } catch (error) {
    console.error("GET / library error:", error);
    res.status(500).json({ error: 'Failed to fetch your library' });
  }
});

// 🚨 NEW: GET /api/podcasts/feed (The "Community Feed" & Search route)
router.get('/feed', async (req, res) => {
  try {
    const { category, random, q } = req.query;
    let feed;
    
    if (q) {
      // Search functionality
      const searchQuery = `%${q}%`;
      feed = await sql`
        SELECT id, original_filename, status, audio_url, created_at, category
        FROM podcasts 
        WHERE is_public = true 
          AND status = 'done' 
          AND (original_filename ILIKE ${searchQuery} OR category ILIKE ${searchQuery})
        ORDER BY created_at DESC
        LIMIT 50
      `;
    } else if (category) {
      feed = await sql`
        SELECT id, original_filename, status, audio_url, created_at, category
        FROM podcasts 
        WHERE is_public = true AND status = 'done' AND category = ${category}
        ORDER BY created_at DESC
        LIMIT 50
      `;
    } else if (random === 'true') {
      feed = await sql`
        SELECT id, original_filename, status, audio_url, created_at, category
        FROM podcasts 
        WHERE is_public = true AND status = 'done'
        ORDER BY RANDOM()
        LIMIT 10
      `;
    } else {
      feed = await sql`
        SELECT id, original_filename, status, audio_url, created_at, category
        FROM podcasts 
        WHERE is_public = true AND status = 'done'
        ORDER BY created_at DESC
        LIMIT 50
      `;
    }
    res.json(feed);
  } catch (error) {
    console.error("GET /feed error:", error);
    res.status(500).json({ error: 'Failed to fetch community feed' });
  }
});

export default router;