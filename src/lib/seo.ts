import { cache } from "react";
import { parseFragment, type DefaultTreeAdapterMap } from "parse5";

export const siteUrl = "https://branch.oooc.co.kr";
export const siteName = "branch";
export const siteDescription = "일상에서 건져 올린 산문과 짧은 이야기를 모은 개인 글 모음입니다.";
export const postUrl = (slug: string) => siteUrl + "/posts/" + encodeURIComponent(slug);

export function jsonLd(data: object) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export const postPreview = cache((content: string, summary: string, title: string) => {
  let text = "";
  let image: string | undefined;
  function visit(node: DefaultTreeAdapterMap["node"]) {
    if ("value" in node) text += node.value;
    if ("tagName" in node) {
      if (["script", "style", "template"].includes(node.tagName)) return;
      if (!image && node.tagName === "img") {
        image = node.attrs.find(a => a.name === "src")?.value;
      }
      if (["br", "p", "li", "td", "th", "h2", "h3"].includes(node.tagName)) text += " ";
    }
    if ("childNodes" in node) node.childNodes.forEach(visit);
  }
  if (content.startsWith("<div data-branch>")) {
    visit(parseFragment(content));
  } else {
    image = content.match(/!\[[^\]]*\]\(<?([^\s)>]+)/)?.[1];
    text = content.replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^[#> -]+/gm, "").replace(/[*_`]/g, "");
  }
  const plain = text.replace(/\s+/g, " ").trim();
  const chars = Array.from(plain);
  const description = summary.trim() || (chars.length > 155 ? chars.slice(0, 154).join("") + "…" : plain) || title;
  const url = image && URL.canParse(image, siteUrl) ? new URL(image, siteUrl) : undefined;
  return { description, image: url?.protocol === "https:" ? url.href : undefined };
});
