import type { Node as SyntaxNode, Tree } from "web-tree-sitter";

export function* walk(node: SyntaxNode): Generator<SyntaxNode> {
  const stack: SyntaxNode[] = [node];
  while (stack.length) {
    const n = stack.pop()!;
    yield n;
    for (let i = n.childCount - 1; i >= 0; i--) {
      const c = n.child(i);
      if (c) stack.push(c);
    }
  }
}

export function textOf(node: SyntaxNode, code: string): string {
  return code.slice(node.startIndex, node.endIndex);
}

export function lineOf(node: SyntaxNode): number {
  return node.startPosition.row + 1;
}
export function colOf(node: SyntaxNode): number {
  return node.startPosition.column + 1;
}

export function findAll(tree: Tree, predicate: (n: SyntaxNode) => boolean): SyntaxNode[] {
  const out: SyntaxNode[] = [];
  for (const n of walk(tree.rootNode)) if (predicate(n)) out.push(n);
  return out;
}

export function hasError(tree: Tree): boolean {
  return tree.rootNode.hasError;
}

export function queryByType(tree: Tree, type: string): SyntaxNode[] {
  return findAll(tree, (n) => n.type === type);
}

export function snippet(code: string, node: SyntaxNode, contextLines = 0): string {
  const lines = code.split("\n");
  const start = Math.max(0, node.startPosition.row - contextLines);
  const end = Math.min(lines.length - 1, node.endPosition.row + contextLines);
  return lines.slice(start, end + 1).join("\n");
}

export function getLineText(code: string, row0: number): string {
  return code.split("\n")[row0] ?? "";
}
