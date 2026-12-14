import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkDirective from "remark-directive";
import remarkRehype from "remark-rehype";
import rehypeKatex from "rehype-katex";
import { defaultUrlTransform } from "react-markdown";
import { urlAttributes } from "html-url-attributes";
import { visit } from "unist-util-visit";
import type { Plugin } from "unified";
import type { Root } from "mdast";
import type { Element, Root as HtmlTree, Text } from "hast";

export type Heading = { id: string; label: string; level: number };
export type WritingDocument = { tree: HtmlTree; headings: Heading[]; words: number };

function slugifyHeading(text: string) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

type DirectiveNode = {
  type?: string;
  name?: string;
  value?: string;
  attributes?: Record<string, string | null | undefined>;
  data?: Record<string, unknown>;
  children?: DirectiveNode[];
};

const writingDirectives: Plugin<[], Root> = () => (tree) => {
  const visit = (node: DirectiveNode) => {
    // Keep ordinary prose such as ratios (5:1) and DOIs (doi:10...) literal.
    if (node.type === "textDirective" && node.name) {
      node.type = "text";
      node.value = `:${node.name}`;
      delete node.name;
      delete node.attributes;
      delete node.children;
      return;
    }
    if (node.type === "containerDirective" && node.name) {
      const kind = node.name === "interactive" ? "interactive" : node.name;
      const anchorByType: Record<string, string> = {
        "jpeg-overview": "figure-1",
        "jpeg": "figure-3",
        "artifact-zoom": "figure-4",
        "jpeg-graph": "figure-8",
        "jpeg-fidelity": "figure-9",
        "audio": "figure-10",
        "mp3-graph": "figure-14",
      };
      const type = node.attributes?.type || "";
      node.data = {
        ...node.data,
        hName: "div",
        hProperties: {
          "data-writing-directive": kind,
          "data-type": type,
          "data-writing-anchor": node.attributes?.anchor || anchorByType[type] || "",
        },
      };
    }
    node.children?.forEach(visit);
  };
  visit(tree as unknown as DirectiveNode);
};

const compiler = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkDirective)
  .use(writingDirectives)
  .use(remarkRehype, {
    handlers: {
      html: (_state, node) => ({ type: "text", value: node.value }),
    },
  })
  .use(rehypeKatex);

function headingText(element: Element): string {
  return element.children.map((child) =>
    child.type === "text" ? child.value : child.type === "element" ? headingText(child) : "",
  ).join("");
}

export function compileWriting(markdown: string): WritingDocument {
  const tree = compiler.runSync(compiler.parse(markdown));
  const headings: Heading[] = [];
  let tableNumber = 0;
  visit(tree, (node) => {
    delete node.position;
    delete node.data;
    if (node.type !== "element") return;

    if (node.tagName === "table") {
      tableNumber += 1;
      node.properties.id = `table-${tableNumber}`;
    }
    if (node.tagName === "img") {
      const match = String(node.properties.alt || "").match(/^Figure\s+(\d+)/i);
      if (match) node.properties.id = `figure-${match[1]}`;
    }

    const text = headingText(node);
    if (text.startsWith("Q50.")) node.properties.id = "figure-5";
    if (text.startsWith("Q30.")) node.properties.id = "figure-6";
    if (text.startsWith("Q10.")) node.properties.id = "figure-7";
    if (text.startsWith("16 kbps.")) node.properties.id = "figure-13";

    if (node.properties["data-writing-directive"] === "sources") {
      const sourceList = node.children.find(
        (child): child is Element =>
          child.type === "element" && (child.tagName === "ul" || child.tagName === "ol"),
      );
      if (sourceList) {
        sourceList.tagName = "ol";
        let sourceNumber = 0;
        for (const child of sourceList.children) {
          if (child.type !== "element" || child.tagName !== "li") continue;
          sourceNumber += 1;
          child.properties.id = `source-${sourceNumber}`;
        }
      }
    }

    // Preserve react-markdown's URL policy when shipping the compiled document.
    for (const key of Object.keys(node.properties)) {
      if (!Object.hasOwn(urlAttributes, key)) continue;
      const tags = urlAttributes[key];
      if (!tags || tags.includes(node.tagName)) {
        node.properties[key] = defaultUrlTransform(String(node.properties[key] ?? ""));
      }
    }
    if (/^h[1-4]$/.test(node.tagName)) {
      const label = headingText(node);
      const id = slugifyHeading(label);
      node.properties.id = id;
      const level = Number(node.tagName.slice(1));
      if (level > 1) headings.push({ id, label, level });
    }
  });
  visit(tree, "text", (node, index, parent) => {
    if (index === undefined || !parent) return;
    const pattern = /(Figures?|Tables?)\s+(\d+(?:\s*(?:-|–|to)\s*\d+)?)\b/gi;
    const text = node.value;
    let cursor = 0;
    let match: RegExpExecArray | null;
    const replacements: Array<Text | Element> = [];
    while ((match = pattern.exec(text))) {
      if (match.index > cursor) {
        replacements.push({ type: "text", value: text.slice(cursor, match.index) });
      }
      const type = match[1].toLowerCase().replace(/s$/, "");
      const number = match[2].match(/\d+/)?.[0];
      replacements.push({
        type: "element",
        tagName: "a",
        properties: { href: `#${type}-${number}` },
        children: [{ type: "text", value: match[0] }],
      });
      cursor = match.index + match[0].length;
    }
    if (cursor === 0) return;
    if (cursor < text.length) replacements.push({ type: "text", value: text.slice(cursor) });
    parent.children.splice(index, 1, ...replacements);
  });
  return { tree, headings, words: markdown.trim().split(/\s+/).length };
}
