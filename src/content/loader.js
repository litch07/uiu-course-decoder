// Runs in every frame of an enabled page and loads the page script once per document.
// Content scripts cannot be modules, so this small file imports the module code.
(() => {
  if (typeof chrome === "undefined" || !chrome.runtime?.id || !chrome.storage?.local) return;
  // A reloaded frame gets a new document, so the marker holds the document it ran for.
  const marker = window.__UIU_COURSE_DECODER_INJECTED__;
  if (marker === true || marker === document) return;
  if (document.contentType === "application/pdf" || location.pathname.toLowerCase().endsWith(".pdf")) return;
  window.__UIU_COURSE_DECODER_INJECTED__ = document;
  import(chrome.runtime.getURL("src/content/main.js"))
    .then(module => module.start())
    .catch(error => console.warn("[CourseDecoder] Could not start on this page:", error));
})();
