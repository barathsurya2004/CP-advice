// This file is at /app/api/profile/[handle]/route.js
// It handles GET requests to /api/profile/some-handle

import { NextResponse } from 'next/server';

export async function GET(req, { params }) {
    const { handle } = params; // Get the dynamic [handle] parameter

    if (!handle || typeof handle !== 'string') {
        return NextResponse.json(
            { error: "Missing or invalid 'handle' parameter." },
            { status: 400 }
        );
    }

    try {
        const url = `https://codeforces.com/api/user.status?handle=${handle}`;
        const cfResponse = await fetch(url, {
            // Revalidate cache every 5 minutes
            next: { revalidate: 300 } 
        });

        if (!cfResponse.ok) {
            throw new Error('Failed to fetch user status from Codeforces.');
        }

        const data = await cfResponse.json();
        if (data.status !== 'OK') {
            throw new Error(`Codeforces API error: ${data.comment || 'User not found'}`);
        }

        // Process the submissions to build the profile
        const solvedProblemIDSet = new Set();
        const solvedTagCounts = {};
        const solvedRatingDistribution = {};
        let maxRating = 0;
        const solvedProblemIDs = [];

        for (const sub of data.result) {
            if (sub.verdict === 'OK' && sub.problem.rating > 0) {
                const problemId = `${sub.problem.contestId}-${sub.problem.index}`;
                
                if (!solvedProblemIDSet.has(problemId)) {
                    solvedProblemIDSet.add(problemId);
                    solvedProblemIDs.push(problemId);

                    if (sub.problem.rating > maxRating) {
                        maxRating = sub.problem.rating;
                    }

                    const ratingBand = String(Math.round(sub.problem.rating / 100) * 100);
                    solvedRatingDistribution[ratingBand] = (solvedRatingDistribution[ratingBand] || 0) + 1;

                    for (const tag of sub.problem.tags) {
                        solvedTagCounts[tag] = (solvedTagCounts[tag] || 0) + 1;
                    }
                }
            }
        }

        if (maxRating === 0) {
            maxRating = 800; 
        }

        // Return the processed profile
        return NextResponse.json({
            handle: handle,
            maxRating: maxRating,
            solvedTagCounts: solvedTagCounts,
            solvedRatingDistribution: solvedRatingDistribution,
            solvedProblemIDs: solvedProblemIDs,
        });

    } catch (err) {
        console.error(`Error in /api/profile/[handle] for ${handle}:`, err.message);
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}