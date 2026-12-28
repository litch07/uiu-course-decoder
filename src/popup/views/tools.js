// All tools: the list of every tool is in the markup. Only Trash says what is in it.
import { trashLine } from "../../shared/catalog-page.js";
import { $ } from "../dom.js";
import { state } from "../store.js";

function render() {
  const count = state.layers.trash.length;
  $("#toolsTrashText").textContent = trashLine(count).text;
  $("#toolsTrashCount").hidden = !count;
  $("#toolsTrashCount").textContent = String(count);
}

export const tools = { enter: render, refresh: render };
