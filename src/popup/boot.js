// Applies the saved theme and the tab layout before the page paints (the module scripts load later).
const theme = localStorage.getItem("theme");
if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
// "popup.html#import" opens that view in a browser tab, where there is room to choose a file.
if (location.hash) document.documentElement.classList.add("in-tab");
