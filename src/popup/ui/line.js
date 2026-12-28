// The one line at the top of Home and of Today, with its button and a button that closes it.
import { $ } from "../dom.js";

/** line: { text, button, warning }, or null. run and close: what its two buttons do. The markup is #<name>Line with Text, Btn and Close. */
export function showLine(name, line, run, close) {
  const root = $(`#${name}Line`);
  root.hidden = !line;
  if (!line) return;
  root.classList.toggle("is-warning", line.warning);
  $(`#${name}LineText`).textContent = line.text;
  const button = $(`#${name}LineBtn`);
  button.textContent = line.button;
  button.hidden = !line.button;
  button.onclick = run;
  $(`#${name}LineClose`).onclick = close;
}
