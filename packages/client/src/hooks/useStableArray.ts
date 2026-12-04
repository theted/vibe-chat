/**
 * useStableArray - the same array instance for as long as its items are the
 * same. For lists recomputed on every render or message whose contents
 * rarely change, so memoized children downstream don't see a "new" prop.
 */

import { useRef } from "react";

const haveSameItems = <T>(a: readonly T[], b: readonly T[]) =>
  a.length === b.length && a.every((item, index) => Object.is(item, b[index]));

export const useStableArray = <T>(items: T[]): T[] => {
  const previous = useRef(items);
  if (!haveSameItems(previous.current, items)) {
    previous.current = items;
  }
  return previous.current;
};
