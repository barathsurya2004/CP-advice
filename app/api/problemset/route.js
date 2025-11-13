// This file is at /app/api/problemset/route.js
// It handles GET requests to /api/problemset
// This replaces the old in-memory cache with Next.js's built-in fetch caching.

import { NextResponse } from 'next/server';

export async function GET(req) {
    try {
        const url = `https://codeforces.com/api/problemset.problems`;
        
        // Use Next.js's built-in fetch caching
        // Revalidate the cache every 1 hour (3600 seconds)
        const cfResponse = await fetch(url, {
            next: { revalidate: 3600 }
        });

        if (!cfResponse.ok) {
            throw new Error('Failed to fetch problemset from Codeforces.');
        }

        const data = await cfResponse.json();
        if (data.status !== 'OK') {
            throw new Error(`Codeforces API error: ${data.comment}`);
        }

        // Return just the problems array
        return NextResponse.json(data.result.problems);

    } catch (err) {
        console.error('Error in /api/problemset:', err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}