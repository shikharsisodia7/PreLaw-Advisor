import { compile } from "css-select";
import type { AnyNode, Document, Element } from "domhandler";
import { findAll, findOne, getAttributeValue, removeElement, textContent } from "domutils";
import { parse } from "parse5";
import { adapter } from "parse5-htmlparser2-tree-adapter";

/**
 * The crawlers' HTML toolkit: parse5 (the parser cheerio uses, so pages get the same HTML5
 * tree: implied `<tbody>`, closed `<p>`, and so on), CSS selectors from css-select and text from
 * domutils. These are the libraries cheerio is built on. Using them directly keeps their patched
 * releases; cheerio 1.2.0 pins a domutils with known slow paths on deeply nested pages.
 *
 * `all` and `first` search below `root` and never return `root` itself, as cheerio's `.find()`
 * does. Results come in document order.
 */
export type { AnyNode, Document, Element };

export function parseHtml(html: string): Document {
  return parse(html, { treeAdapter: adapter });
}

type Root = AnyNode | AnyNode[];

/** The nodes below `root`, so a search never returns `root` itself. */
function below(root: Root): AnyNode[] {
  return (Array.isArray(root) ? root : [root]).flatMap((n) => ("children" in n ? n.children : []));
}

/*
 * css-select 7 compiles the selector, and domutils walks the tree. css-select's own selectAll
 * follows the browser and skips `<template>` content, but text extraction still reads it, so a
 * `<style>` inside a template would survive `removeAll("style")` and its CSS would turn up as
 * page text. domutils' walk goes into templates, as cheerio's search did.
 */
export function all(selector: string, root: Root): Element[] {
  return findAll(compile(selector), below(root));
}

export function first(selector: string, root: Root): Element | null {
  return findOne(compile(selector), below(root));
}

/** Concatenated text of a node and everything inside it (comments excluded). */
export function text(node: AnyNode | AnyNode[] | null | undefined): string {
  return node ? textContent(node) : "";
}

export function attr(el: Element | null | undefined, name: string): string | undefined {
  return el ? getAttributeValue(el, name) : undefined;
}

/** Remove every element matching `selector` from the tree. */
export function removeAll(selector: string, root: Root): void {
  for (const el of all(selector, root)) removeElement(el);
}

/** Element ancestors of `el`, nearest first. */
export function ancestors(el: AnyNode): Element[] {
  const out: Element[] = [];
  for (let p = el.parent; p && p.type !== "root"; p = p.parent) out.push(p as Element);
  return out;
}

/** Direct element children of `el` with the given tag name. */
export function childrenNamed(el: Element, name: string): Element[] {
  return el.children.filter((c): c is Element => c.type === "tag" && c.name === name);
}
