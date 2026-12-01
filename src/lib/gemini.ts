import { GoogleGenAI, Type } from '@google/genai';

export interface CropInsightInput {
  farmerDistrict: string;
  farmerVillage: string;
  products: Array<{
    name: string;
    pricePerUnit: number;
    unit: string;
    availableQty: number;
  }>;
  recentOrderCount: number;
  language: 'en' | 'kn';
}

export interface CropInsightOutput {
  headline: string;
  pricingSuggestion: string;
  seasonalOpportunities: string[];
  bundlingTip: string;
}

export async function generateCropSellingInsights(
  input: CropInsightInput
): Promise<CropInsightOutput> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Please add it in Settings > Secrets to generate AI crop selling insights.'
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const langNote =
    input.language === 'kn'
      ? 'Respond in simple, clear Kannada (ಕನ್ನಡ) suitable for a Karnataka farmer.'
      : 'Respond in clear, practical English suitable for a Karnataka farmer.';

  const prompt = `You are an agricultural marketplace advisor for Karnataka farmers on RaithaConnect.
${langNote}

Farmer location: ${input.farmerVillage}, ${input.farmerDistrict}, Karnataka.
Recent orders received: ${input.recentOrderCount}
Current listed produce:
${input.products.map((p) => `- ${p.name}: ₹${p.pricePerUnit}/${p.unit}, ${p.availableQty} ${p.unit} remaining`).join('\n') || '- No products listed yet'}

Provide practical, concrete selling advice:
1. A concise headline summary.
2. One clear pricing & stock management suggestion based on their current prices and stock levels.
3. Three seasonal crop opportunities suited to ${input.farmerDistrict}, Karnataka right now.
4. One direct-to-consumer bundle tip (e.g. combining vegetables) to increase average order value.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          pricingSuggestion: { type: Type.STRING },
          seasonalOpportunities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          bundlingTip: { type: Type.STRING },
        },
        required: ['headline', 'pricingSuggestion', 'seasonalOpportunities', 'bundlingTip'],
      },
    },
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('AI service returned an empty response.');
  }

  return JSON.parse(rawText) as CropInsightOutput;
}
