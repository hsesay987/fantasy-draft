import HINTS from "../party/imposterHints.json";
import { setHintBank } from "./hintSource";

setHintBank(HINTS as Record<string, string[]>);
