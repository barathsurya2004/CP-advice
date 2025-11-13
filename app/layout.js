// This file replaces the old `pages/_app.js` and `_document.js`.
// It's the root layout for the entire application.

// We import the global styles here
import '../styles/globals.css';

// We can define our root metadata (HTML head) here
export const metadata = {
  title: 'AI Codeforces Coach',
  description: 'Get AI-powered problem suggestions for Codeforces.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      {/* This <head> tag is automatically managed by Next.js.
        We add the fonts here, just as we did in the <Head> component.
      */}
      <head>
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <link href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined" rel="stylesheet" />
        <style>{`
            body { font-family: 'Poppins', sans-serif; }
            .material-symbols-outlined {
                font-variation-settings: 'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 24;
                font-size: 20px; line-height: 1; vertical-align: middle;
            }
        `}</style>
      </head>
      
      {/* The `children` prop will be our `page.jsx` component */}
      <body className="bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100">
        {children}
      </body>
    </html>
  );
}