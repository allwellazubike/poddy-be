import { Readable } from 'stream';
import adobeSdk from "@adobe/pdfservices-node-sdk";

// 1. We added ClientConfig to the imports here
const { 
  ServicePrincipalCredentials, 
  PDFServices, 
  MimeType, 
  ExtractPDFJob, 
  ExtractPDFParams, 
  ExtractElementType, 
  ExtractPDFResult,
  ClientConfig 
} = adobeSdk;

export async function extractPDF(fileBuffer) {
  const credentials = new ServicePrincipalCredentials({
    clientId: process.env.ADOBE_CLIENT_ID,
    clientSecret: process.env.ADOBE_CLIENT_SECRET
  });

  // 2. Set up the custom timeout rules (60 seconds for connect, 5 mins for reading)
  const clientConfig = new ClientConfig({
    timeout: 300000,       // wait 5 full minutes before crashing
    connectTimeout: 60000, // wait 60 seconds to establish a connection
    readTimeout: 300000    
  });

  // 3. Pass BOTH credentials and clientConfig into PDFServices
  const pdfServices = new PDFServices({ 
    credentials, 
    clientConfig 
  });

  // convert multer's Buffer to a Node Stream (Required in V4)
  const readStream = Readable.from(fileBuffer);
  const inputAsset = await pdfServices.upload({
    readStream,
    mimeType: MimeType.PDF
  });

  // configure the Extraction Job (Text and Tables)
  const params = new ExtractPDFParams({
    elementsToExtract: [
      ExtractElementType.TEXT, 
      ExtractElementType.TABLES
    ]
  });
  
  const job = new ExtractPDFJob({ inputAsset, params });

  // submit and Wait for Completion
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

  // unzip and extract the structured JSON
  const { unzipSync } = await import('fflate');
  const unzipped = unzipSync(new Uint8Array(zipBuffer));
  const jsonFile = unzipped['structuredData.json'];

  if (!jsonFile) {
    throw new Error('Extraction failed: structuredData.json not found.');
  }

  return JSON.parse(new TextDecoder().decode(jsonFile));
}