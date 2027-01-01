import { createContext, useContext, useEffect, useRef, type ReactNode, type RefObject } from "react";

/** False until the study's first screen is on the page. */
export const Moved = createContext<RefObject<boolean>>({ current: false });

// The button that led here is gone, so focus would fall to the body. Not on first load.
export function Heading({ children }: { children: ReactNode }) {
  const moved = useContext(Moved);
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (moved.current) ref.current?.focus(); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}
