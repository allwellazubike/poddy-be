import fs from 'fs';
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";

async function testVoices() {
  const saveAudio = (text, voice, filepath) => {
    return new Promise(async (resolve, reject) => {
      try {
        // THE FIX: Create a brand new instance every time we generate audio
        // This prevents the package from crashing when we switch voices
        const tts = new MsEdgeTTS(); 
        
        await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
        const streamData = await tts.toStream(text);
        const audioStream = streamData.audioStream || streamData; 
        
        const chunks = [];
        audioStream.on("data", (data) => chunks.push(data));
        audioStream.on("close", () => {
          fs.writeFileSync(filepath, Buffer.concat(chunks));
          resolve();
        });
        audioStream.on("error", reject);
      } catch (err) {
        reject(err);
      }
    });
  };

  console.log("Testing Christopher...");
  await saveAudio("You ever try to just build something from scratch? Like, really from the ground up? It feels impossible, right?", "en-US-ChristopherNeural", "./test-chris.mp3");
  console.log("✅ Christopher saved as test-chris.mp3");

  console.log("Testing Aria...");
  await saveAudio("It feels impossible because for most people, it really is. What if I told you we're looking at someone today who basically blueprints, welds, and paints the whole thing themselves?", "en-US-AriaNeural", "./test-aria.mp3");
  console.log("✅ Aria saved as test-aria.mp3");
}

testVoices();