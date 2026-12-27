/**
 * Where in a message's markdown an element sits, which react-markdown does
 * not tell its renderers: an image inside a link must not add a second one.
 */

import { createContext } from "react";

export const InLinkContext = createContext(false);
