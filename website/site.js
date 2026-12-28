const themeKey = "uiu-decoder-site-theme";
const systemTheme = matchMedia("(prefers-color-scheme: dark)");

function savedTheme() {
  try {
    return localStorage.getItem(themeKey);
  } catch {
    return null;
  }
}

function preferredTheme() {
  return savedTheme() || (systemTheme.matches ? "dark" : "light");
}

document.documentElement.dataset.theme = preferredTheme();

function configureInstallLink() {
  const link = document.getElementById("install-link");
  if (!link) return;

  const manual = document.getElementById("manual-install");
  const manualHash = "#" + manual.id;

  function openLinkedGuide() {
    if (location.hash === manualHash) manual.open = true;
  }

  openLinkedGuide();
  window.addEventListener("hashchange", openLinkedGuide);

  const { userAgent, userAgentData } = navigator;
  const brands = userAgentData?.brands ?? [];
  const mobile = userAgentData?.mobile || userAgentData?.platform === "Android"
    || /\b(?:Android|iPhone|iPad|iPod|Mobile|Tablet)\b/i.test(userAgent);
  if (mobile) {
    document.getElementById("mobile-install-note").hidden = false;
    link.href = "guide/start.html#phone";
    link.textContent = "What works on a phone";
    return;
  }

  const edge = brands.some(({ brand }) => brand === "Microsoft Edge") || /\bEdg\//.test(userAgent);
  const firefox = /\bFirefox\//.test(userAgent) && !/\bSeaMonkey\//i.test(userAgent);
  const chromium = brands.some(({ brand }) => brand === "Chromium") || /\b(?:Chrome|Chromium|OPR)\//.test(userAgent);
  if (edge) {
    link.href = document.getElementById("edge-store").href;
    link.textContent = "Get for Microsoft Edge";
  } else if (firefox) {
    link.href = document.getElementById("firefox-store").href;
    link.textContent = "Get for Firefox";
  } else if (chromium) {
    link.href = manualHash;
    link.textContent = "View manual install steps";
    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      manual.open = true;
    });
  }
}

function configureReportCopy() {
  const button = document.getElementById("copy-report-address");
  if (!button) return;

  const feedback = document.getElementById("report-feedback");
  const compose = document.getElementById("report-compose");
  const address = new URL(compose.href).searchParams.get("to");

  button.hidden = false;
  button.addEventListener("click", async () => {
    feedback.textContent = "";
    try {
      await navigator.clipboard.writeText(address);
      feedback.textContent = "Email address copied.";
    } catch {
      feedback.textContent = "Clipboard access is unavailable. Use Compose in Gmail to open a draft.";
    }
  });
}

function configureSectionNavigation() {
  const links = [...document.querySelectorAll("[data-scroll-nav] a[href^='#']")]
    .map(link => ({ link, section: document.getElementById(link.hash.slice(1)) }))
    .filter(item => item.section);
  const topicMenu = document.querySelector(".manual-menu");
  if (!links.length && !topicMenu) return;

  const topicLabel = topicMenu?.querySelector(".manual-current-topic");
  const pageName = topicLabel?.textContent;
  let active;
  let frame = 0;

  function update() {
    frame = 0;
    const root = document.documentElement;
    const anchorOffset = parseFloat(getComputedStyle(root).scrollPaddingTop);
    const readingLine = Math.max(anchorOffset + 24, innerHeight * 0.24);
    let current = links.findLast(({ section }) => section.getBoundingClientRect().top <= readingLine);
    if (scrollY > 0 && scrollY + innerHeight >= root.scrollHeight - 2) current = links.at(-1);
    if (current === active) return;

    active?.link.removeAttribute("aria-current");
    active = current;
    active?.link.setAttribute("aria-current", "location");
    if (topicLabel) topicLabel.textContent = active?.link.textContent.trim() ?? pageName;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  window.addEventListener("pageshow", schedule);
  window.addEventListener("hashchange", schedule);
  document.addEventListener("toggle", schedule, true);

  if (topicMenu) {
    const compact = matchMedia("(max-width: 50rem)");
    const summary = topicMenu.querySelector("summary");
    const syncMenu = () => { topicMenu.open = !compact.matches; };

    syncMenu();
    compact.addEventListener("change", syncMenu);
    document.addEventListener("click", event => {
      if (!compact.matches || !topicMenu.open) return;
      if (!topicMenu.contains(event.target) || event.target.closest("[data-scroll-nav] a")) {
        topicMenu.open = false;
      }
    });
    topicMenu.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !compact.matches || !topicMenu.open) return;
      event.preventDefault();
      topicMenu.open = false;
      summary.focus();
    });

    if ("ResizeObserver" in window) {
      const header = document.querySelector(".site-header");
      new ResizeObserver(() => {
        document.documentElement.style.setProperty("--manual-header", header.getBoundingClientRect().height + "px");
        schedule();
      }).observe(header);
    }
  }

  schedule();
}

function configureModeTabs() {
  const tabList = document.querySelector(".mode-tabs");
  if (!tabList) return;

  const tabs = [...tabList.querySelectorAll("[role=tab]")];
  const description = document.getElementById("mode-description");
  const defaultDescription = description?.textContent;

  function selectMode(index) {
    for (const [position, tab] of tabs.entries()) {
      const selected = position === index;
      tab.setAttribute("aria-selected", selected);
      tab.tabIndex = selected ? 0 : -1;
      document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
    }
    if (description) description.textContent = tabs[index].dataset.description ?? defaultDescription;
  }

  for (const [index, tab] of tabs.entries()) {
    tab.addEventListener("click", () => selectMode(index));
    tab.addEventListener("keydown", event => {
      const previews = {
        ArrowLeft: (index + tabs.length - 1) % tabs.length,
        ArrowRight: (index + 1) % tabs.length,
        Home: 0,
        End: tabs.length - 1,
      };
      if (!Object.hasOwn(previews, event.key)) return;
      event.preventDefault();
      const next = previews[event.key];
      selectMode(next);
      tabs[next].focus();
    });
  }
  selectMode(0);
  tabList.hidden = false;
}

document.addEventListener("DOMContentLoaded", () => {
  configureInstallLink();
  configureReportCopy();
  configureSectionNavigation();
  configureModeTabs();

  const themeButton = document.getElementById("theme-toggle");
  // A <source> holds the picture for a phone, in srcset.
  const themeImages = [...document.querySelectorAll("[data-dark-src]")].map(image => {
    const key = image.localName === "source" ? "srcset" : "src";
    return { image, key, lightSrc: image.getAttribute(key) };
  });

  function showTheme(theme) {
    const dark = theme === "dark";
    document.documentElement.dataset.theme = theme;
    const action = dark ? "Switch to light mode" : "Switch to dark mode";
    themeButton.setAttribute("aria-label", action);
    themeButton.title = action;
    for (const { image, key, lightSrc } of themeImages) {
      image[key] = dark ? image.dataset.darkSrc : lightSrc;
    }
  }

  showTheme(preferredTheme());
  themeButton.hidden = false;
  themeButton.addEventListener("click", () => {
    const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      // The theme still applies in the current tab when storage is unavailable.
    }
    showTheme(theme);
  });
  systemTheme.addEventListener("change", () => {
    if (!savedTheme()) showTheme(preferredTheme());
  });

  if (matchMedia("(prefers-reduced-motion: no-preference)").matches && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.intersectionRatio < 0.15) continue;
        if (!entry.target.contains(document.activeElement)) entry.target.classList.add("reveal");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.15 });
    for (const section of document.querySelectorAll("[data-reveal]")) observer.observe(section);
  }
});
