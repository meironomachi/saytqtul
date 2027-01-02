import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./styles.css";
import { createRoot } from "react-dom/client";
import Planner from "./Planner";

createRoot(document.getElementById("root")!).render(<Planner />);
