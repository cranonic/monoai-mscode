// Branching message tree helpers supporting edit-and-resend, regenerate, and < prev / next > history navigation.
// Seamlessly handles legacy linear sessions where parentId may be omitted.

import type { NeutralMessage } from '../types';

export const ROOT_PARENT_KEY = '__root__';

export interface BranchInfo {
  parentKey: string;
  siblingIds: string[];
  index: number; // 0-based active sibling index
  total: number;
}

export interface NormalizedTreeNode {
  message: NeutralMessage;
  parentKey: string;
}

/**
 * Normalizes a message list into explicit parent links.
 * Messages with an explicit `parentId` (string or null) keep it.
 * Legacy messages with `parentId === undefined` chain linearly from the previous message.
 */
export function normalizeTreeNodes(messages: NeutralMessage[]): {
  byId: Map<string, NeutralMessage>;
  parentKeyById: Map<string, string>;
  childrenByParent: Map<string, string[]>;
} {
  const byId = new Map<string, NeutralMessage>();
  const parentKeyById = new Map<string, string>();
  const childrenByParent = new Map<string, string[]>();

  let prevId: string | null = null;
  for (const msg of messages) {
    byId.set(msg.id, msg);
    let parentKey: string;
    if (msg.parentId === null) {
      parentKey = ROOT_PARENT_KEY;
    } else if (typeof msg.parentId === 'string' && msg.parentId.length > 0 && byId.has(msg.parentId)) {
      parentKey = msg.parentId;
    } else if (typeof msg.parentId === 'string' && msg.parentId.length > 0) {
      // Explicit parentId missing (e.g. after compaction/import) -> attach as root so it stays visible
      parentKey = ROOT_PARENT_KEY;
    } else {
      parentKey = prevId ?? ROOT_PARENT_KEY;
    }
    parentKeyById.set(msg.id, parentKey);
    const list = childrenByParent.get(parentKey);
    if (list) list.push(msg.id);
    else childrenByParent.set(parentKey, [msg.id]);
    prevId = msg.id;
  }

  return { byId, parentKeyById, childrenByParent };
}

/**
 * Walks the active branch from root to leaf using `activeChildByParent`
 * (defaulting to the most recently added child at each split point).
 */
export function getActiveBranch(
  messages: NeutralMessage[],
  activeChildByParent?: Record<string, string>,
): {
  activeMessages: NeutralMessage[];
  branchInfoById: Map<string, BranchInfo>;
} {
  const { byId, childrenByParent } = normalizeTreeNodes(messages);
  const activeMessages: NeutralMessage[] = [];
  const branchInfoById = new Map<string, BranchInfo>();
  const visited = new Set<string>();

  let parentKey = ROOT_PARENT_KEY;
  while (true) {
    const siblings = childrenByParent.get(parentKey);
    if (!siblings || siblings.length === 0) break;

    const preferredId = activeChildByParent?.[parentKey];
    let idx = preferredId ? siblings.indexOf(preferredId) : -1;
    if (idx < 0) idx = siblings.length - 1; // default to newest branch

    const chosenId = siblings[idx]!;
    if (visited.has(chosenId)) break;
    visited.add(chosenId);

    const msg = byId.get(chosenId);
    if (!msg) break;

    activeMessages.push(msg);
    branchInfoById.set(chosenId, {
      parentKey,
      siblingIds: siblings,
      index: idx,
      total: siblings.length,
    });

    parentKey = chosenId;
  }

  return { activeMessages, branchInfoById };
}

/**
 * Returns the ancestor chain leading up to (and excluding) `targetMessageId`,
 * plus its resolved `parentKey` and raw `parentId` (string | null).
 */
export function getAncestorsBeforeMessage(
  messages: NeutralMessage[],
  targetMessageId: string,
): {
  ancestors: NeutralMessage[];
  parentId: string | null;
  parentKey: string;
} {
  const { byId, parentKeyById } = normalizeTreeNodes(messages);
  const targetParentKey = parentKeyById.get(targetMessageId) ?? ROOT_PARENT_KEY;
  const parentId = targetParentKey === ROOT_PARENT_KEY ? null : targetParentKey;

  const chain: NeutralMessage[] = [];
  const visited = new Set<string>();
  let curKey = targetParentKey;
  while (curKey !== ROOT_PARENT_KEY && !visited.has(curKey)) {
    visited.add(curKey);
    const node = byId.get(curKey);
    if (!node) break;
    chain.push(node);
    curKey = parentKeyById.get(curKey) ?? ROOT_PARENT_KEY;
  }
  chain.reverse();
  return { ancestors: chain, parentId, parentKey: targetParentKey };
}
