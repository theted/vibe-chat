import { createContext } from "react";

/** Called once a folded message has opened, so the transcript can react. */
export const UnfoldContext = createContext<() => void>(() => {});
