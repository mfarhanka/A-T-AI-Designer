import "dotenv/config";
import OpenAI from "openai";

const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
const imageModel = process.env.OPENAI_IMAGE_MODEL || "gpt-image-1";

let client;

const getOpenAIClient = () => {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("Missing OPENAI_API_KEY in environment.");
  }

  if (!client) {
    client = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }

  return client;
};

export const buildDesignPrompt = ({ brief, previousDesign }) => {
  const context = previousDesign
    ? `\nPrevious design draft:\n${previousDesign}\nImprove/update based on new request.`
    : "";

  return [
    "You are a senior graphic designer specialized in business cards.",
    "Create practical, production-ready design guidance in concise bullet points.",
    "Return exactly these sections:",
    "1) Concept",
    "2) Front Layout",
    "3) Back Layout",
    "4) Typography",
    "5) Color Palette (hex)",
    "6) Print Notes",
    "Keep output under 250 words.",
    `User brief: ${brief}`,
    context
  ].join("\n");
};

export const buildImagePrompt = ({ brief, designText }) => {
  return [
    "Create a realistic business card mockup image.",
    "Style: clean studio product render, readable text, professional lighting.",
    "Card ratio 3.5 x 2 inches, front and back shown side-by-side.",
    "Use this user request as creative direction:",
    brief,
    "Use this approved design spec as source of truth:",
    designText,
    "Do not add watermark."
  ].join("\n");
};

export const generateDesign = async ({ brief, previousDesign }) => {
  const prompt = buildDesignPrompt({ brief, previousDesign });
  const openai = getOpenAIClient();

  const response = await openai.responses.create({
    model,
    input: prompt,
    temperature: 0.7
  });

  return response.output_text?.trim() || "No design output was generated.";
};

export const generateDesignImage = async ({ brief, designText }) => {
  const openai = getOpenAIClient();
  const prompt = buildImagePrompt({ brief, designText });

  const imageResponse = await openai.images.generate({
    model: imageModel,
    prompt,
    size: "1024x1024"
  });

  const imageBase64 = imageResponse?.data?.[0]?.b64_json;

  if (!imageBase64) {
    throw new Error("No image content was generated.");
  }

  return Buffer.from(imageBase64, "base64");
};
