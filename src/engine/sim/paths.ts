import type { PathNode } from './world';

/** For one goal: how long the shortest way there is from every node, and the first node on it. */
export function waysTo(nodes: readonly PathNode[], goal: number, length: Float32Array = new Float32Array(nodes.length).fill(Infinity), via: Int16Array = new Int16Array(nodes.length).fill(-1)) {
  return search(nodes, goal, length, via, true);
}

/** How long the shortest way is from one node to every other. By train the way back can be much longer, because they all go round the same way. */
export function waysFrom(nodes: readonly PathNode[], start: number): Float32Array {
  return search(nodes, start, new Float32Array(nodes.length).fill(Infinity), new Int16Array(nodes.length).fill(-1), false).length;
}

/** Works its way outwards from `goal`. With `towards`, everybody walks to it and not away from it. */
function search(nodes: readonly PathNode[], goal: number, length: Float32Array, via: Int16Array, towards: boolean) {
  // A heap of nodes still to look at, the nearest on top. A node may be on it more than once.
  const heap: number[] = [], costs: number[] = [];
  const push = (node: number, cost: number) => {
    let i = heap.length;
    for (; i > 0; i = (i - 1) >> 1) {
      const up = (i - 1) >> 1;
      if (costs[up] <= cost) break;
      heap[i] = heap[up];
      costs[i] = costs[up];
    }
    heap[i] = node;
    costs[i] = cost;
  };
  const dropTop = () => {
    const node = heap.pop()!, cost = costs.pop()!, n = heap.length;
    if (!n) return;
    let i = 0;
    for (;;) {
      let k = 2 * i + 1;
      if (k >= n) break;
      if (k + 1 < n && costs[k + 1] < costs[k]) k++;
      if (costs[k] >= cost) break;
      heap[i] = heap[k];
      costs[i] = costs[k];
      i = k;
    }
    heap[i] = node;
    costs[i] = cost;
  };
  length[goal] = 0;
  push(goal, 0);
  while (heap.length) {
    const at = heap[0], cost = costs[0];
    dropTop();
    if (cost > length[at] + 1e-3) continue;
    for (const l of nodes[at].links) {
      const far = length[at] + (towards ? l.back ?? l.cost : l.cost);
      if (far >= length[l.to] - 1e-4) continue;
      length[l.to] = far;
      via[l.to] = at;
      push(l.to, length[l.to]);
    }
  }
  return { length, via };
}

/** Shortest walk to a node, starting from one or more nodes with a head start cost each. Empty if there is none. */
export function findPath({ nodes }: { nodes: readonly PathNode[] }, starts: { node: number; cost: number }[], goal: number): number[] {
  const { length, via } = waysTo(nodes, goal);
  let at = starts.reduce((a, b) => (a.cost + length[a.node] <= b.cost + length[b.node] ? a : b)).node;
  if (length[at] === Infinity) return [];
  const path = [at];
  while (at !== goal) path.push((at = via[at]));
  return path;
}
