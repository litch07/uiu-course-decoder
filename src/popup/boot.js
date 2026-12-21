// Applies the saved theme before the page paints (the module scripts load later).
const theme = localStorage.getItem("theme");
if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
