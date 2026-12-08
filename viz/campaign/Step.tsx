import type { ReactNode } from "react";
import styles from "./campaign.module.css";

export interface StepProps {
  /** Joins the prose to its staging in the campaign's `stages`. */
  id: string;
  when: string;
  title: string;
  children?: ReactNode;
}

/** One step's prose. `Campaign` shows the current one in its panel. */
export const Step = ({ children }: StepProps) => <>{children}</>;
/** Survives hot reloads, which replace the component and break an identity test. */
Step.campaignStep = true;

/** A quotation from the sources, set in the display face. */
export const Q = ({ children }: { children: ReactNode }) => <span className={styles.q}>{children}</span>;

/** An aside on how to read the map. */
export const Note = ({ children }: { children: ReactNode }) => <div className={styles.note}>{children}</div>;
