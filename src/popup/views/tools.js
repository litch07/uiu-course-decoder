// All tools: the list of tools is in the markup. Only Trash says what is in it, and in the popup the pages that open a browser tab have its icon.
import { trashLine } from "../../shared/catalog-page.js";
import { isTabPage } from "../../shared/tab-pages.js";
import { $, $$, setIcon } from "../dom.js";
import { isPage } from "../router.js";
import { state } from "../store.js";

function render() {
  if (!isPage()) for (const row of $$('[data-view="tools"] .row')) if (isTabPage(row.dataset.open)) setIcon($(".chevron", row), "external");
  const count = state.layers.trash.length;
  $("#toolsTrashText").textContent = trashLine(count).text;
  $("#toolsTrashCount").hidden = !count;
  $("#toolsTrashCount").textContent = String(count);
}

export const tools = { enter: render, refresh: render };
