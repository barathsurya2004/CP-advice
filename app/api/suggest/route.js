// This file is at /app/api/suggest/route.js
// It handles POST requests to /api/suggest

import { NextResponse } from 'next/server';

// Helper for exponential backoff
const fetchWithBackoff = async (url, options, maxRetries = 3) => {
    let delay = 1000;
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(url, options);
            if (response.status === 429 || response.status >= 500) {
                // Throttling or server error, wait and retry
                throw new Error(`APIError: Status ${response.status}`);
            }
            if (!response.ok) {
                // Client error, don't retry
                const errorData = await response.json();
                throw new Error(`API Client Error: ${errorData.error?.message || response.statusText}`);
            }
            return response.json();
        } catch (error) {
            if (i === maxRetries - 1 || !error.message.startsWith('APIError')) {
                throw error; // Last retry failed or it's a client error
            }
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
};

export async function POST(req) {
    const body = await req.json();
    const { solvedTagCounts, solvedRatingDistribution, maxRating, candidateProblems } = body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return NextResponse.json({ error: 'API key not configured.' }, { status: 500 });
    }

    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

    const systemInstruction = `You are an expert Codeforces coach. A user will provide their skill profile (solved problem tags, rating distribution, max rating) and a list of 100 candidate problems.
Your task is to:
1.  Briefly analyze their skill profile. Identify their "comfort zone" (most solved rating band) and any potential "weaknesses" (gaps in important tags).
2.  Select exactly 5 problems from the 'Candidate List' that are best for their improvement.
3.  For each selected problem, provide a *concise reason* explaining why it's a good choice (e.g., "Targets your weakness in 'dp' while being just above your comfort zone.").
4.  Provide your response *only* in the specified JSON format. Do not include any other text, markdown, or explanations.`;

    const userQuery = `
My Skill Profile (Tags):
${JSON.stringify(solvedTagCounts, null, 2)}

My Skill Profile (Ratings):
${JSON.stringify(solvedRatingDistribution, null, 2)}

My Max Solved Rating: ${maxRating}

Candidate List (Choose 5 from here):
${JSON.stringify(candidateProblems, null, 2)}
`;

    const schema = {
        type: "OBJECT",
        properties: {
            analysis: { type: "STRING" },
            suggestions: {
                type: "ARRAY",
                items: {
                    type: "OBJECT",
                    properties: {
                        name: { type: "STRING" },
                        rating: { type: "NUMBER" },
                        tags: { type: "ARRAY", items: { type: "STRING" } },
                        contestId: { type: "NUMBER" },
                        index: { type: "STRING" },
                        reason: { type: "STRING" }
                    },
                    required: ["name", "rating", "tags", "contestId", "index", "reason"]
                }
            }
        },
        required: ["analysis", "suggestions"]
    };

    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: {
            responseMimeType: "application/json",
            responseSchema: schema
        }
    };

    try {
        const result = await fetchWithBackoff(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        const candidate = result.candidates?.[0];
        if (candidate?.content?.parts?.[0]?.text) {
            // The API returns the JSON as a string, parse it before sending
            const responseJson = JSON.parse(candidate.content.parts[0].text);
            return NextResponse.json(responseJson);
        } else {
            if (candidate?.finishReason === 'SAFETY') {
                 return NextResponse.json({ error: "Generation blocked due to safety settings."}, { status: 400 });
            }
            throw new Error("Invalid API response structure from Gemini.");
        }
    } catch (err) {
        console.error('Error in /api/suggest:', err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}