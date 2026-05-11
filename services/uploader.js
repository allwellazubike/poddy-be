// services/uploader.js
import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs-extra';

// Configure Cloudinary with your environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function uploadAudioToCloudinary(localFilePath) {
  try {
    console.log("Uploading final podcast to Cloudinary...");
    
    // Cloudinary categorizes audio files under the "video" resource type
    const result = await cloudinary.uploader.upload(localFilePath, {
      resource_type: "video",
      folder: "poddy_audio", // Keeps your Cloudinary dashboard organized
    });

    // The upload was successful! Now, nuke the local file so our server doesn't run out of space
    await fs.unlink(localFilePath);
    console.log("Local staging file deleted.");

    // Return the secure cloud URL
    return result.secure_url;
    
  } catch (error) {
    console.error("Cloudinary Upload Failed:", error);
    throw new Error("Failed to upload audio to cloud storage.");
  }
}