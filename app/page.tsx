import problems from "../public/data/problems.json";
import { ProblemSpaceApp } from "./problem-space-app";
import type { ProblemRecord } from "./types";

export default function Home() {
  return <ProblemSpaceApp problems={problems as ProblemRecord[]} />;
}
