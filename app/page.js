// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
// !! IMPORTANT: This must be a Client Component
// !! because it uses `useState`, `useEffect`, 
// !! and `localStorage`.
// !!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
"use client"; 

import React, { useState, useCallback, useEffect } from 'react';
// We no longer need `Head` from 'next/head'
// Metadata is handled in `layout.jsx`

// --- API Fetch Wrapper ---
/**
 * A robust fetch wrapper for our Next.js API routes.
 * It automatically uses relative paths.
 */
async function apiFetch(endpoint, options = {}) {
    // Note: The /api/ prefix is automatically handled by Next.js
    const url = `/api/${endpoint}`;
    
    const fetchOptions = {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            ...options.headers,
        },
    };

    try {
        const response = await fetch(url, fetchOptions);
        
        // Get the raw text response
        const text = await response.text();

        if (!response.ok) {
            // Try to parse error JSON, fallback to text
            let errorMessage = text;
            try {
                const errorJson = JSON.parse(text);
                errorMessage = errorJson.error || text;
            } catch (e) {
                // Not a JSON error, use text
            }
            throw new Error(errorMessage || `HTTP error! status: ${response.status}`);
        }

        // Try to parse as JSON. If it's not JSON (like /assist),
        // return the raw text.
        try {
            return JSON.parse(text);
        } catch (e) {
            return text; // Return plain text
        }

    } catch (err) {
        console.error(`API Fetch Error (${endpoint}):`, err);
        throw err; // Re-throw to be caught by the component
    }
}


// --- React Components ---

/**
 * Main Application Component (The Page)
 * This component handles authentication routing.
 */
export default function Home() {
    const [loggedInHandle, setLoggedInHandle] = useState(null);
    const [isAuthLoading, setIsAuthLoading] = useState(true);

    // On initial load, check localStorage for an existing session
    // This useEffect only runs on the client-side
    useEffect(() => {
        const storedHandle = localStorage.getItem('cf_handle');
        if (storedHandle) {
            setLoggedInHandle(storedHandle);
        }
        setIsAuthLoading(false);
    }, []);

    const handleLogin = (handle) => {
        localStorage.setItem('cf_handle', handle);
        setLoggedInHandle(handle);
    };

    const handleLogout = () => {
        localStorage.removeItem('cf_handle');
        setLoggedInHandle(null);
    };

    // Show a global loader while checking auth status
    if (isAuthLoading) {
        return (
            <div className="font-sans flex items-center justify-center min-h-screen p-4">
                {/* PageHead is no longer needed, it's in layout.jsx */}
                <Loader size="large" />
            </div>
        );
    }

    // Render LoginPage or DashboardPage based on auth state
    if (!loggedInHandle) {
        return <LoginPage onLogin={handleLogin} />;
    } else {
        return <DashboardPage loggedInHandle={loggedInHandle} onLogout={handleLogout} />;
    }
}

// PageHead component is removed, as this logic is now in `app/layout.jsx`

/**
 * Login Page Component
 */
function LoginPage({ onLogin }) {
    const [handle, setHandle] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [message, setMessage] = useState({ text: '', type: 'error' });

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!handle) return;
        var api = `profile/${handle}`;
        console.log("API: ", api);
        
        setIsLoading(true);
        setMessage({ text: '', type: 'error' });
        
        try {
            // Validate handle by fetching profile from our *own* API route
            // The route is now /api/profile/[handle]
            await apiFetch(api);
            // If successful, call parent's login
            onLogin(handle);
        } catch (err) {
            setMessage({ text: `Login failed: ${err.message}`, type: 'error' });
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="font-sans flex items-center justify-center min-h-screen p-4">
            <div className="bg-white dark:bg-gray-800 p-6 md:p-8 rounded-2xl shadow-lg w-full max-w-lg">
                <h1 className="text-3xl font-bold text-center text-blue-600 dark:text-blue-400 mb-6">
                    Login to AI Codeforces Coach
                </h1>
                <p className="text-gray-600 dark:text-gray-400 text-center mb-6">
                    Enter your Codeforces handle to continue.
                </p>

                {/* Login Form */}
                <form onSubmit={handleSubmit} className="flex w-full mb-6">
                    <input 
                        type="text" 
                        value={handle}
                        onChange={(e) => setHandle(e.target.value)}
                        placeholder="e.g., tourist" 
                        className="flex-grow bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white border-2 border-gray-300 dark:border-gray-600 focus:border-blue-500 focus:ring-blue-500 rounded-l-lg p-3 text-lg outline-none transition-colors"
                        required
                        disabled={isLoading}
                    />
                    <button 
                        type="submit"
                        className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-6 py-3 rounded-r-lg transition-colors flex items-center justify-center w-32"
                        disabled={isLoading}
                    >
                        {isLoading ? <Loader /> : 'Login'}
                    </button>
                </form>

                {/* Message Area */}
                {message.text && (
                    <div className={`text-center p-4 rounded-lg mb-4 ${
                        message.type === 'error' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300'
                    }`}>
                        {message.text}
                    </div>
                )}
            </div>
        </div>
    );
}


/**
 * Main Dashboard Component
 */
function DashboardPage({ loggedInHandle, onLogout }) {
    const [isLoading, setIsLoading] = useState(true); // Load data on mount
    const [message, setMessage] = useState({ text: '', type: 'error' });
    const [results, setResults] = useState(null);
    const [modal, setModal] = useState({ isOpen: false, title: '', content: '', isLoading: false });

    /**
     * Main data fetching logic for the dashboard
     */
    const fetchDashboardData = useCallback(async () => {
        if (!loggedInHandle) return;

        setIsLoading(true);
        setMessage({ text: '', type: 'error' });

        try {
            // 1. Get User Profile
            const userProfile = await apiFetch(`profile/${loggedInHandle}`);
            
            // 2. Get Problemset
            const allProblems = await fetchProblemset(); // Uses client-side session cache

            // 3. Find 100 candidate problems (client-side)
            const candidateProblems = findCandidateProblems(allProblems, userProfile);
            
            if (candidateProblems.length === 0) {
                 throw new Error("Could not find any new problems in your suggested rating range.");
            }

            // 4. Get AI Suggestions
            const suggestPayload = {
                solvedTagCounts: userProfile.solvedTagCounts,
                solvedRatingDistribution: userProfile.solvedRatingDistribution,
                maxRating: userProfile.maxRating,
                candidateProblems: candidateProblems
            };
            
            const suggestionResponse = await apiFetch(`suggest`, {
                method: 'POST',
                body: JSON.stringify(suggestPayload)
            });

            // 5. Set results for rendering
            setResults({
                handle: loggedInHandle,
                maxRating: userProfile.maxRating,
                ...suggestionResponse // This contains { analysis, suggestions }
            });

        } catch (err) {
            setMessage({ text: err.message, type: 'error' });
        } finally {
            setIsLoading(false);
        }
    }, [loggedInHandle]);

    // Fetch data on component mount
    useEffect(() => {
        fetchDashboardData();
    }, [fetchDashboardData]);


    /**
     * Fetches problemset from API or sessionStorage (client-side cache)
     */
    const fetchProblemset = async () => {
        const cacheKey = 'cf_problemset';
        const cachedData = sessionStorage.getItem(cacheKey);

        if (cachedData) {
            return JSON.parse(cachedData);
        }
        
        // Call our Next.js API route
        const problems = await apiFetch('problemset');
        
        sessionStorage.setItem(cacheKey, JSON.stringify(problems));
        return problems;
    };
    
    /**
     * Handles clicking the "Get Hint" button
     */
    const handleHintClick = async (problem) => {
        setModal({ 
            isOpen: true, 
            title: `Hint for "${problem.name}"`, 
            isLoading: true, 
            content: '' 
        });

        try {
            const assistPayload = {
                type: "hint",
                problemName: problem.name,
                problemTags: (problem.tags || []).join(', '),
                problemRating: problem.rating
            };
            
            const hintText = await apiFetch('assist', {
                method: 'POST',
                body: JSON.stringify(assistPayload)
            });
            
            setModal(prev => ({ 
                ...prev, 
                isLoading: false, 
                content: simpleMarkdownToHTML(hintText) 
            }));
            
        } catch (err) {
            setModal(prev => ({
                ...prev,
                isLoading: false,
                content: `<p class="text-red-400">Error: ${err.message}</p>`
            }));
        }
    };

    /**
     * Handles clicking a problem tag
     */
    const handleTagClick = async (tagName) => {
        setModal({ 
            isOpen: true, 
            title: `Explaining: "${tagName}"`, 
            isLoading: true, 
            content: '' 
        });

        try {
            const assistPayload = { type: "tag", tagName: tagName };
            
            const explanationText = await apiFetch('assist', {
                method: 'POST',
                body: JSON.stringify(assistPayload)
            });
            
            setModal(prev => ({ 
                ...prev, 
                isLoading: false, 
                content: simpleMarkdownToHTML(explanationText) 
            }));

        } catch (err) {
            setModal(prev => ({
                ...prev,
                isLoading: false,
                content: `<p class="text-red-400">Error: ${err.message}</p>`
            }));
        }
    };

    const closeModal = () => {
        setModal({ isOpen: false, title: '', content: '', isLoading: false });
    };

    return (
        <div className="min-h-screen p-4">
            <div className="w-full max-w-md mx-auto">
                
                <header className="flex justify-between items-center py-4">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white">AI Coach</h1>
                    <button 
                        onClick={onLogout} 
                        className="flex items-center space-x-2 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 py-2 px-4 rounded-full shadow-sm"
                    >
                        <span className="text-sm font-medium text-gray-900 dark:text-white">{loggedInHandle}</span>
                        <span className="material-symbols-outlined text-gray-600 dark:text-gray-400 !text-xl">logout</span>
                    </button>
                </header>

                <main className="space-y-6 pb-8">
                    {/* Loader for initial data fetch */}
                    {isLoading && !results && (
                        <div className="flex justify-center items-center h-64">
                            <Loader size="large" />
                        </div>
                    )}

                    {/* Message Area */}
                    {message.text && (
                        <div className={`text-center p-4 rounded-2xl ${
                            message.type === 'error' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' : 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900 dark:text-yellow-300'
                        }`}>
                            {message.text}
                        </div>
                    )}
                    
                    {/* Results Area */}
                    {results && (
                        <>
                            <section className="bg-blue-600 p-6 rounded-2xl shadow-lg text-white">
                                <div className="flex justify-between items-start">
                                    <div>
                                        <p className="text-sm opacity-80">Max Solved Rating</p>
                                        <p className="text-4xl font-bold">{results.maxRating}</p>
                                    </div>
                                    <span className="material-symbols-outlined text-3xl opacity-90">insights</span>
                                </div>
                            </section>

                            {/* AI Analysis Section */}
                            {results.analysis && (
                                <section className="space-y-4">
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">AI Coach Analysis</h2>
                                    <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-200 dark:border-gray-700 space-y-3">
                                        <div 
                                            className="gemini-content text-gray-700 dark:text-gray-300 text-sm leading-relaxed"
                                            dangerouslySetInnerHTML={{ __html: simpleMarkdownToHTML(results.analysis) }}
                                        />
                                    </div>
                                </section>
                            )}

                            <section className="space-y-4">
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Your Personalized Suggestions</h2>
                                <div className="space-y-4">
                                    {results.suggestions.map((problem) => (
                                        <SuggestionItem 
                                            key={`${problem.contestId}-${problem.index}`} 
                                            problem={problem}
                                            onHintClick={handleHintClick}
                                            onTagClick={handleTagClick}
                                        />
                                    ))}
                                </div>
                                <button 
                                    className="w-full bg-blue-600 text-white font-semibold py-3.5 px-6 rounded-xl flex items-center justify-center gap-2 shadow-lg hover:opacity-90 transition-opacity disabled:opacity-50"
                                    onClick={fetchDashboardData}
                                    disabled={isLoading}
                                >
                                    {isLoading ? (
                                        <Loader />
                                    ) : (
                                        <>
                                            <span className="material-symbols-outlined !text-2xl">refresh</span>
                                            <span>Get New Suggestions</span>
                                        </>
                                    )}
                                </button>
                            </section>
                        </>
                    )}
                </main>
            </div>
            
            {/* Gemini Modal */}
            <Modal 
                isOpen={modal.isOpen}
                title={modal.title}
                isLoading={modal.isLoading}
                content={modal.content}
                onClose={closeModal}
            />
        </div>
    );
}

/**
 * Renders a single problem suggestion
 */
function SuggestionItem({ problem, onHintClick, onTagClick }) {
    const problemUrl = `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
    const problemTags = problem.tags || [];

    return (
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-200 dark:border-gray-700">
            <div className="flex justify-between items-start mb-2">
                <a href={problemUrl} target="_blank" rel="noopener noreferrer" className="block pr-4">
                    <h3 className="font-semibold text-gray-900 dark:text-white hover:underline">{problem.name}</h3>
                </a>
                <span className="font-bold text-green-600 dark:text-green-400 whitespace-nowrap">{problem.rating}</span>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
                {problemTags.slice(0, 3).map(tag => (
                    <a 
                        href="#" 
                        key={tag}
                        className="text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300 py-1 px-2.5 rounded-full hover:opacity-80"
                        onClick={(e) => { e.preventDefault(); onTagClick(tag); }}
                    >
                        {tag}
                    </a>
                ))}
                <button 
                    className="text-xs font-medium bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-200 py-1 px-2.5 rounded-full flex items-center gap-1 hover:opacity-80"
                    onClick={() => onHintClick(problem)}
                    title="Get a hint"
                >
                    <span className="material-symbols-outlined !text-sm">lightbulb</span>
                </button>
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-400 leading-relaxed">
                <strong className="text-gray-700 dark:text-gray-300">Coach's Reason:</strong>
                <span 
                    className="italic gemini-content ml-1"
                    dangerouslySetInnerHTML={{ __html: simpleMarkdownToHTML(problem.reason) }}
                />
            </p>
        </div>
    );
}

/**
 * Renders the modal window
 */
function Modal({ isOpen, title, isLoading, content, onClose }) {
    if (!isOpen) return null;

    return (
        <div 
            className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
            onClick={onClose}
        >
            <div 
                className="bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 p-6 rounded-2xl shadow-lg w-full max-w-md max-h-[80vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()} // Prevent click-through
            >
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-xl font-semibold text-blue-600 dark:text-blue-400">{title}</h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-white text-3xl leading-none">&times;</button>
                </div>
                <div className="space-y-4">
                    {isLoading && (
                        <div className="flex justify-center items-center h-32">
                            <Loader size="large" />
                        </div>
                    )}
                    {content && (
                         <div 
                            className="gemini-content text-gray-700 dark:text-gray-300 space-y-2"
                            dangerouslySetInnerHTML={{ __html: content }}
                        />
                    )}
                </div>
            </div>
        </div>
    );
}

/**
 * Simple loading spinner
 */
function Loader({ size = 'small' }) {
    const sizeClasses = size === 'large' ? 'w-10 h-10' : 'w-6 h-6';
    return (
        <div className={`loader ${sizeClasses}`} style={{
            border: '4px solid rgba(0, 0, 0, 0.1)',
            borderTopColor: '#3b82f6', // blue-500
            borderRadius: '50%',
            animation: 'spin 1s linear infinite'
        }}></div>
    );
}


// --- Utility Functions (Client-side) ---

/**
 * Finds 100 candidate problems (client-side)
 */
function findCandidateProblems(allProblems, userProfile) {
    const { solvedRatingDistribution, maxRating, solvedProblemIDs } = userProfile;
    
    // Find "comfort zone"
    let comfortZoneRating = 800;
    let maxSolves = 0;
    const entries = Object.entries(solvedRatingDistribution);
    
    if (entries.length > 0) {
        for (const [rating, count] of entries) {
            if (count > maxSolves) {
                maxSolves = count;
                comfortZoneRating = parseInt(rating);
            }
        }
    } else if (maxRating > 800) { 
        comfortZoneRating = Math.max(800, maxRating - 200);
    }

    const targetMinRating = comfortZoneRating + 100;
    const targetMaxRating = maxRating + 300;
    const solvedIdSet = new Set(solvedProblemIDs);

    console.log(`Finding candidates in range: [${targetMinRating}, ${targetMaxRating}] (Comfort: ${comfortZoneRating}, Max: ${maxRating})`);

    const potentialProblems = allProblems.filter(problem => {
        const problemId = `${problem.contestId}-${problem.index}`;
        return (
            problem.rating &&
            problem.rating >= targetMinRating &&
            problem.rating <= targetMaxRating &&
            !solvedIdSet.has(problemId)
        );
    });
    
    const shuffled = shuffleArray(potentialProblems);
    
    return shuffled.slice(0, 100).map(p => ({
        name: p.name,
        rating: p.rating,
        tags: p.tags || [],
        contestId: p.contestId,
        index: p.index
    }));
}

/**
 * Fisher-Yates (aka Knuth) Shuffle
 */
function shuffleArray(array) {
    let currentIndex = array.length,  randomIndex;
    while (currentIndex != 0) {
        randomIndex = Math.floor(Math.random() * currentIndex);
        currentIndex--;
        [array[currentIndex], array[randomIndex]] = [
            array[randomIndex], array[currentIndex]];
    }
    return array;
}

/**
 * Simple markdown to HTML converter
 */
function simpleMarkdownToHTML(text) {
    if (!text) return '';
    
    // Basic replacements
    let html = text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>') // Bold
        .replace(/`(.*?)`/g, '<code class="bg-gray-200 dark:bg-gray-700 px-1 py-0.5 rounded">$1</code>') // Inline code
        .replace(/\n/g, '<br>'); // Newlines

    // Handle lists (basic)
    html = html.replace(/(<br>\* (.*?))+/g, (match) => {
        const items = match.split('<br>* ').slice(1);
        return '<ul class="list-disc list-outside pl-5 space-y-1">' + items.map(item => `<li>${item}</li>`).join('') + '</ul>';
    });

    return html;
}