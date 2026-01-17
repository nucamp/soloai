import { json, type RequestHandler } from '@sveltejs/kit';
import { OPENAI_API_KEY, OPENAI_ORG_ID } from "$env/static/private";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";

const openai = new OpenAI({
    apiKey: OPENAI_API_KEY,
    organization: OPENAI_ORG_ID
});

const VerificationSchema = z.object({
    status: z.enum(['verified', 'disputed', 'unverified']),
    confidence: z.number().min(0).max(100),
    context: z.string(),
    sources: z.array(z.string())  // Required field - return empty array if no sources
});

export const POST: RequestHandler = async ({ request, locals }) => {
    try {
        // Require authentication via Better Auth session cookie
        if (!locals.user) {
            return json({
                error: "Unauthorized. Please sign in at besmartonsocial.com",
                redirectUrl: "https://www.besmartonsocial.com/auth/signin"
            }, { status: 401 });
        }

        const { text } = await request.json();

        if (!text || typeof text !== 'string') {
            return json({ error: "Missing or invalid 'text' field" }, { status: 400 });
        }

        if (text.length < 10) {
            return json({
                status: 'unverified',
                confidence: 0,
                context: 'Text too short to verify.',
                sources: []
            }, { status: 200 });
        }

        const systemPrompt = `You are a fact-checking assistant. Analyze the given claim and determine its veracity.

Your response must include:
- status: "verified" if the claim is factually accurate, "disputed" if it's false or misleading, "unverified" if you cannot determine its accuracy
- confidence: a number from 0-100 indicating how confident you are in your assessment
- context: a brief explanation (2-3 sentences) of why you reached this conclusion
- sources: an array of relevant source names or URLs (use empty array [] if no sources available)

Be objective and base your analysis on factual information. If the claim is about recent events you're unsure of, mark it as "unverified" with low confidence.`;

        const response = await openai.chat.completions.create({
            model: "gpt-4o-mini",
            messages: [
                { role: "system", content: systemPrompt },
                { role: "user", content: `Please fact-check this claim: "${text}"` }
            ],
            response_format: zodResponseFormat(VerificationSchema, "verification")
        });

        const content = response.choices[0].message?.content;
        if (!content) {
            throw new Error("No response from AI");
        }

        const result = JSON.parse(content);
        return json(result, { status: 200 });

    } catch (error: any) {
        console.error('[RefCheckr API] Verification error:', error);
        return json({
            status: 'unverified',
            confidence: 0,
            context: 'An error occurred while verifying the claim.',
            sources: []
        }, { status: 500 });
    }
};
