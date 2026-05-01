// services/pdfExtractor.js
import { Readable } from 'stream';
import adobeSdk from "@adobe/pdfservices-node-sdk";

// Destructure exactly what we need from the V4 SDK
const { 
  ServicePrincipalCredentials, 
  PDFServices, 
  MimeType, 
  ExtractPDFJob, 
  ExtractPDFParams, 
  ExtractElementType, 
  ExtractPDFResult 
} = adobeSdk;

export async function extractPDF(fileBuffer) {
  // 1. Modern V4 Credential Setup (No more "Builder")
  const credentials = new ServicePrincipalCredentials({
    clientId: process.env.ADOBE_CLIENT_ID,
    clientSecret: process.env.ADOBE_CLIENT_SECRET
  });

  const pdfServices = new PDFServices({ credentials });

  // 2. Convert multer's Buffer to a Node Stream (Required in V4)
  const readStream = Readable.from(fileBuffer);
  const inputAsset = await pdfServices.upload({
    readStream,
    mimeType: MimeType.PDF
  });

  // 3. Configure the Extraction Job (Text and Tables)
  const params = new ExtractPDFParams({
    elementsToExtract: [
      ExtractElementType.TEXT, 
      ExtractElementType.TABLES
    ]
  });
  
  const job = new ExtractPDFJob({ inputAsset, params });

  // 4. Submit and Wait for Completion
  const pollingURL = await pdfServices.submit({ job });
  const pdfServicesResponse = await pdfServices.getJobResult({ 
    pollingURL, 
    resultType: ExtractPDFResult 
  });

  // download the structured data archive
  const resultAsset = pdfServicesResponse.result.resource;
  const streamAsset = await pdfServices.getContent({ asset: resultAsset });

  // collect the zip chunks
  const chunks = [];
  for await (const chunk of streamAsset.readStream) {
    chunks.push(chunk);
  }
  const zipBuffer = Buffer.concat(chunks);

  // 7. Unzip and extract the structured JSON
  const { unzipSync } = await import('fflate');
  const unzipped = unzipSync(new Uint8Array(zipBuffer));
  const jsonFile = unzipped['structuredData.json'];

  if (!jsonFile) {
    throw new Error('Extraction failed: structuredData.json not found.');
  }

  return JSON.parse(new TextDecoder().decode(jsonFile));
}