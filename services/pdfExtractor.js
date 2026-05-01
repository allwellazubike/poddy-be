import adobeSdk from "@adobe/pdfservices-node-sdk";
const { PDFServices, ExtractPDF } = adobeSdk;

/**
 * Extracts structured content from a PDF file buffer.
 * Now using OAuth Server-to-Server, which is simpler and more secure.
 * @param {Buffer} fileBuffer - The uploaded PDF file as a buffer.
 * @returns {Promise<Object>} - The structured JSON data from Adobe.
 */
export async function extractPDF(fileBuffer) {
  // using OAuth Server-to-Server credentials
  const credentials =
    PDFServices.Credentials.servicePrincipalCredentialsBuilder()
      .withClientId(process.env.ADOBE_CLIENT_ID)
      .withClientSecret(process.env.ADOBE_CLIENT_SECRET)
      .build();

  const pdfServices = new PDFServices({ credentials });

  // upload the file to adobes tempirary cloud storage
  const inputAsset = await pdfServices.upload({
    mediaType: "application/pdf",
    data: fileBuffer,
  });

  // define and submit the extraction job
  const job = new ExtractPDF({ inputAsset });
  const pollingURL = await pdfServices.submit({ job });

  // wait for the job to complete and get the result
  const pdfServicesResponse = await pdfServices.getJobResult(pollingURL);
  const resultAsset = pdfServicesResponse.result.resource;
  const streamAsset = await pdfServices.getContent({ asset: resultAsset });

  // collect the result which is a zip file containing the json
  const chunks = [];
  for await (const chunk of streamAsset.readStream) {
    chunks.push(chunk);
  }
  const zipBuffer = Buffer.concat(chunks);

  const { unzipSync } = await import("fflate");
  const unzipped = unzipSync(new Uint8Array(zipBuffer));
  const jsonFile = unzipped["structuredData.json"];

  if (!jsonFile) {
    throw new Error(
      "Extraction failed: structuredData.json not found in result.",
    );
  }

  return JSON.parse(new TextDecoder().decode(jsonFile));
}
