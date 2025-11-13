// This file is at /app/api/assist/route.js
// It handles POST requests to /api/assist

import { NextResponse } from 'next/server';

// Helper for exponential backoff (can be shared)
const fetchWithBackoff = async (url, options, maxRetries = 3) => {
    let delay = 1000;
    for (let i = 0; i < maxRetries; i++) {
        try {
            const response = await fetch(url, options);
            if (response.status === 429 || response.status >= 500) {
                throw new Error(`APIError: Status ${response.status}`);
            }
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(`API Client Error: ${errorData.error?.message || response.statusText}`);
            }
            return response.json();
        } catch (error) {
            if (i === maxRetries - 1 || !error.message.startsWith('APIError')) {
                throw error;
            }
            await new Promise(resolve => setTimeout(resolve, delay));
            delay *= 2;
        }
    }
};

export async function POST(req) {
    const body = await req.json();
    const { type, problemName, problemTags, problemRating, tagName } = body;
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
        return NextResponse.json({ error: 'API key not configured.' }, { status: 500 });
    }
    
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;

    let systemInstruction, userQuery;

    if (type === 'hint') {
        systemInstruction = "You are an expert competitive programming coach. Provide a high-level, conceptual hint for the given problem. Do not give away the solution or write any code. Focus on the *algorithmic idea* or *data structure* the user might be missing. Keep it to 2-3 sentences.";
        userQuery = `I'm stuck on "${problemName}" (Rated: ${problemRating}, Tags: "${problemTags}"). Can you give me a high-level conceptual hint?`;
    } else if (type === 'tag') {
        systemInstruction = "You are an expert computer science tutor. Explain the given topic in the context of competitive programming. Be concise, clear, and highlight common use cases or ideas related to it. Use markdown for formatting.";
        userQuery = `Please explain "${tagName}" in the context of competitive programming.`;
    } else {
        return NextResponse.json({ error: "Invalid 'type' specified." }, { status: 400 });
    }

    const payload = {
        contents: [{ parts: [{ text: userQuery }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
    };

    try {
        const result = await fetchWithBackoff(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        
        const candidate = result.candidates?.[0];
        if (candidate?.content?.parts?.[0]?.text) {
            // Send the raw text back. The client's `apiFetch`
            // will handle this, as it's not JSON.
            return new Response(candidate.content.parts[0].text, {
                status: 200,
                headers: { 'Content-Type': 'text/plain' },
            });
        } else {
             if (candidate?.finishReason === 'SAFETY') {
                 return NextResponse.json({ error: "Generation blocked due to safety settings." }, { status: 400 });
            }
            throw new Error("Invalid API response structure from Gemini.");
        }
    } catch (err) {
        console.error('Error in /api/assist:', err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}