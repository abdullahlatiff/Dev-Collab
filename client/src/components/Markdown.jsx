import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

// kept out of ui.jsx so the markdown library only loads on pages that need it
export default function Markdown({ children }) {
  // react-markdown does not render raw HTML, so user content can't inject scripts
  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{ a: ({ node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer nofollow" /> }}
      >
        {children || ''}
      </ReactMarkdown>
    </div>
  );
}
