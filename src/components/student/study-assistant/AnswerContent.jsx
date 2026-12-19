"use client";

import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import styles from "./answer-content.module.css";

const components = {
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  // Answers never load arbitrary model-provided remote images.
  img: ({ alt }) => <span>{alt ? `[${alt}]` : ""}</span>,
};

export default function AnswerContent({ content }) {
  return (
    <div className={styles.answer}>
      <Markdown
        skipHtml
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[
          [
            rehypeKatex,
            { trust: false, strict: "ignore", maxSize: 10, maxExpand: 1000 },
          ],
        ]}
        components={components}
      >
        {content}
      </Markdown>
    </div>
  );
}
