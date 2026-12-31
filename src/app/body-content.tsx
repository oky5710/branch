import Markdown from "react-markdown";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";

const schema = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames ?? []), "u"],
};

export function BodyContent({ content }: { content: string }) {
  return <div className="prose">
    {content.startsWith("<div data-branch>") ?
      <Markdown rehypePlugins={[rehypeRaw, [rehypeSanitize, schema]]}>{content}</Markdown> :
      <Markdown remarkPlugins={[remarkGfm]}>{content}</Markdown>}
  </div>;
}
