// Runs on examcon.uiu.ac.bd. Content scripts cannot be modules, so this small file imports the module code.
import(chrome.runtime.getURL("src/content/examcon.js"))
  .then(module => module.start())
  .catch(error => console.warn("[CourseDecoder] Could not start on this page:", error));
