import { describe, expect, it } from "vitest";
import {
  all,
  ancestors,
  attr,
  childrenNamed,
  first,
  parseHtml,
  removeAll,
  text,
} from "@/ingest/html";

describe("crawler HTML helper", () => {
  it("parses like a browser: implied tbody, closed paragraphs", () => {
    const doc = parseHtml("<table><tr><td>1</td></tr></table><p>a<p>b");
    expect(all("tbody tr td", doc).map((td) => text(td))).toEqual(["1"]);
    expect(all("p", doc).map((p) => text(p))).toEqual(["a", "b"]);
  });

  it("searches below the root, in document order, never returning the root", () => {
    const doc = parseHtml(
      "<div id=x><h2>A</h2><ul><li><a href='/q'>L</a></li></ul></div><h1>H</h1>",
    );
    const div = first("div", doc)!;
    expect(all("div, li", div).map((e) => e.name)).toEqual(["li"]);
    expect(all("h1, h2, li, a", doc).map((e) => e.name)).toEqual(["h2", "li", "a", "h1"]);
    expect(attr(first("a", doc), "href")).toBe("/q");
    expect(childrenNamed(first("li", doc)!, "a")).toHaveLength(1);
    expect(ancestors(first("a", doc)!).map((e) => e.name)).toEqual([
      "li",
      "ul",
      "div",
      "body",
      "html",
    ]);
  });

  it("removes matches inside <template> too, so their CSS never becomes page text", () => {
    const doc = parseHtml(
      "<body><p>Visible</p><template><div><style>.x{color:red}</style>Inside</div></template></body>",
    );
    removeAll("style", doc);
    expect(text(first("body", doc))).toBe("VisibleInside");
  });

  it("reads text without comments and treats missing nodes as empty", () => {
    const doc = parseHtml("<p>one <b>two</b><!-- note --></p>");
    expect(text(first("p", doc))).toBe("one two");
    expect(text(first("h1", doc))).toBe("");
    expect(attr(first("h1", doc), "id")).toBeUndefined();
  });
});
