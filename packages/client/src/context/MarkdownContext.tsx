/**
 * Where in a message's markdown an element sits, which react-markdown does
 * not tell its renderers: inside a fence (a one-line fence looks like inline
 * code otherwise) or inside a link (an image there must not add a second one).
 */

import { createContext } from "react";

export const InFenceContext = createContext(false);
export const InLinkContext = createContext(false);
