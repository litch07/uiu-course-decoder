// Applies the saved theme and the tab layout before the page paints (the module scripts load later).
const theme = localStorage.getItem("theme");
if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
// "popup.html#import-courses" opens that view in a browser tab, where there is room to choose a file.
if (location.hash) document.documentElement.classList.add("in-tab");
// A browser on a phone shows the popup as a page or a sheet, so it takes the size it gets there.
if (/\bAndroid\b/.test(navigator.userAgent)) document.documentElement.classList.add("on-phone");
