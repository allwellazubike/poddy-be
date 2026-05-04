import fs from 'fs-extra';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import ffmpeg from 'fluent-ffmpeg';

// The new Deepgram Aura 2 hyper-realistic voices
const VOICE_EXPERT = 'aura-2-odysseus-en';   // Smooth, professional male
const VOICE_COHOST = 'aura-2-thalia-en';     // Confident, energetic female

/**
 * Uses FFmpeg to seamlessly merge the generated audio files
 */
function mergeAudioBuffers(inputFiles, outputFile) {
  return new Promise((resolve, reject) => {
    const command = ffmpeg();
    inputFiles.forEach(file => command.input(file));
    
    command
      .on('error', (err) => reject(new Error(`FFmpeg Error: ${err.message}`)))
      .on('end', resolve)
      .mergeToFile(outputFile, path.dirname(outputFile));
  });
}

/**
 * Helper to hit the Deepgram API and save the MP3 directly
 */
async function generateDeepgramLine(text, voiceModel, filepath) {

      const cleanText = text
    .replace(/\*\*(.*?)\*\*/g, '$1')  // **bold** → bold
    .replace(/\*(.*?)\*/g, '$1')       // *italic* → italic
    .replace(/`(.*?)`/g, '$1')         // `code` → code
    .replace(/#{1,6}\s/g, '')          // # headings → plain text
    .replace(/>\s/g, '')               // > blockquotes → plain text

  const DEEPGRAM_URL = `https://api.deepgram.com/v1/speak?model=${voiceModel}&encoding=mp3`;
  
  const response = await fetch(DEEPGRAM_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Token ${process.env.DEEPGRAM_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ text: cleanText })
  });

  if (!response.ok) {
    const errorData = await response.text();
    throw new Error(`Deepgram API Error: ${response.status} - ${errorData}`);
  }

  // Convert the web response into a raw Node buffer and save it
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  await fs.writeFile(filepath, buffer);
}

/**
 * Main export function to generate the final podcast
 */
export async function synthesizePodcast(script, outputDir = 'audio', outputFilename) {
  await fs.mkdirp(outputDir);
  
  const finalFilename = outputFilename || `${uuidv4()}.mp3`;
  const finalPath = path.join(outputDir, finalFilename);

  if (!script || script.length === 0) throw new Error('TTS Error: The script array is empty.');

  const chunkPaths = [];
  console.log(`TTS: Generating ${script.length} lines of dialogue via Deepgram Aura...`);

  // Loop through the script
  for (let i = 0; i < script.length; i++) {
    const turn = script[i];
    
    // We explicitly assign Alex to the Male Expert voice, and Jamie to the Female Co-host voice
    const voiceName = turn.speaker === 'Alex' ? VOICE_EXPERT : VOICE_COHOST;
    
    const chunkFile = path.join(outputDir, `temp_line_${i}_${uuidv4()}.mp3`);
    
    await generateDeepgramLine(turn.dialogue, voiceName, chunkFile);
    chunkPaths.push(chunkFile);
    
    process.stdout.write(`\rTTS: Successfully generated line ${i + 1}/${script.length}`);
  }

  console.log('\nTTS: All lines generated! Merging audio with FFmpeg...');

  if (chunkPaths.length === 1) {
    await fs.move(chunkPaths[0], finalPath, { overwrite: true });
  } else {
    await mergeAudioBuffers(chunkPaths, finalPath);
  }

  // Clean up the temporary single-line files
  await Promise.all(chunkPaths.map(p => fs.unlink(p).catch(() => {})));

  console.log(` TTS: Final podcast ready at -> ${finalPath}`);
  return finalPath;
}