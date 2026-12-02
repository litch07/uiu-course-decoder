# UIU Course Code Decoder — Official Landing Page & Web Specification

> **Specification Version:** 2.0.0  
> **Target Audience for this Document:** Frontend developers, UI/UX designers, and AI models (such as Gemini 3.1 Pro) generating the official product landing page.  
> **Architecture Goal:** A high-converting, responsive, modern, and accessible single-page product website. Pure HTML5, modern CSS (or Tailwind CSS), and vanilla JavaScript. Zero mandatory external build tools required.

---

## 1. Project Overview & Identity

### 1.1 Product Summary
* **Product Name:** UIU Course Code Decoder
* **Tagline:** Decode courses. Map prerequisites. Avoid exam clashes.
* **Secondary Pitch:** The essential, privacy-first academic companion for United International University (UIU) students and faculty.
* **Target Audience:** UIU undergraduate and graduate students, faculty members, and academic advisors navigating course registration, trimester advising, class routines, and exam schedules on university portals.
* **Core Value Proposition:** UIU student portals (UCAM and eLMS) and official exam routines published as HTML from Google Sheets display course codes as cryptic identifiers (e.g., `CSE 1110`, `DS 1501`, `BMT 1103`). This extension automatically translates them in real-time into complete titles, visualizes prerequisite dependency trees, calculates personal exam schedules, and detects schedule collisions—all running 100% offline with zero user tracking.

### 1.2 Key Links & Distribution Channels
* **Mozilla Firefox Add-ons (Live & Approved):**  
  `https://addons.mozilla.org/en-US/firefox/addon/uiu-course-code-decoder/`
* **Microsoft Edge Add-ons (In Store Review):**  
  `https://microsoftedge.microsoft.com/addons/detail/uiu-course-code-decoder/dnahpleadipkgknggmeeljcnmhcodpgk?hl=en-US`
* **Opera Add-ons (In Moderation):**  
  *(Manual download and installation available)*
* **Official GitHub Repository:**  
  `https://github.com/litch07/uiu-course-decoder`
* **Direct Source / Release Zip Download:**  
  `https://github.com/litch07/uiu-course-decoder/releases/latest/download/uiu-course-code-decoder-v2.0.0-chromium.zip`
* **Lead Maintainer:** Sadid Ahmed (`https://github.com/litch07`)
* **License:** Open Source under the [MIT License](https://github.com/litch07/uiu-course-decoder/blob/main/LICENSE)

---

## 2. Brand Identity & Design System

### 2.1 Color Palette
* **Primary Brand Accent (UIU Signature Orange):** `#f36523` (Hover: `#d95316`, Light Tint: `#fff5f0`)
* **Dark Background (OLED/Slate):** `#0b0f19` (Base background)
* **Surface Background (Cards / Modals):** `#161e2e` (Dark) / `#ffffff` (Light)
* **Border Color:** `rgba(255, 255, 255, 0.08)` (Dark) / `rgba(0, 0, 0, 0.08)` (Light)
* **Text High Contrast:** `#f8fafc` (Dark) / `#0f172a` (Light)
* **Text Muted / Subtitle:** `#94a3b8` (Dark) / `#64748b` (Light)
* **Status Badges:**
  * Success / Active: `#10b981` (Emerald)
  * Warning / Prerequisite: `#f59e0b` (Amber)
  * Conflict / Exam Clash: `#ef4444` (Crimson)
  * Accent Blue: `#38bdf8` (Cyan / Sky)

### 2.2 Typography
* **Primary Font Family:** `Inter`, `Plus Jakarta Sans`, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif.
* **Code / Monospace:** `JetBrains Mono`, `Fira Code`, "SF Mono", Consolas, monospace.
* **Typographic Scale:**
  * Display Headline: 48px – 64px, Extra Bold (800)
  * Section Title: 32px – 40px, Bold (700)
  * Card Heading: 20px – 24px, Semi-Bold (600)
  * Body: 16px – 18px, Regular (400), Line height 1.6
  * Captions / Meta: 13px – 14px, Medium (500)

### 2.3 Visual Vibe
Modern, ultra-clean developer/academic aesthetic (similar to Linear, Raycast, Vercel, or Tailwind UI). Sleek gradients, subtle glowing borders, rounded cards (`border-radius: 16px`), micro-interactions on hover, and smooth tab transitions. Includes a Light/Dark theme toggle.

---

## 3. Page Structure & Section-by-Section Blueprint

The landing page must follow a clean, high-converting single-page narrative:

```
[ Sticky Navbar with Logo, Links & Smart Install CTA ]
                      ↓
[ Hero Section: Headline, Smart Browser Detection CTA, Live Interactive Preview ]
                      ↓
[ Social Proof / Trust Bar: Privacy First • All Departments • Zero Telemetry ]
                      ↓
[ Interactive Display Modes Switcher: Inline vs. Tooltip vs. Highlight ]
                      ↓
[ Core Capabilities Grid: 6 Distinct Power Tools ]
                      ↓
[ Step-by-Step Trimester Exam Conflict Detector Showcase ]
                      ↓
[ Privacy & Offline Architecture Manifesto ]
                      ↓
[ Multi-Browser Installation Tabs (Firefox, Edge, Chrome/Opera Developer Mode) ]
                      ↓
[ Interactive FAQ Accordion ]
                      ↓
[ Community & Open Source Footer ]
```

---

### Detailed Section Specifications

### Section 1: Sticky Navigation Bar
* **Left:** App Icon (`icons/icon128.png` or SVG puzzle icon) + App Name: `UIU Course Code Decoder` + version badge `v2.0.0`.
* **Center (Nav Links):** Features, Display Modes, Exam Planner, Privacy, Install, FAQ.
* **Right Actions:**
  * GitHub Star Button (links to `https://github.com/litch07/uiu-course-decoder` with real-time star count if possible).
  * Dark / Light mode toggle icon (Sun/Moon).
  * Quick CTA button: `Add to Browser` (scrolls to install or opens direct store link).

---

### Section 2: Hero Section
* **Release Announcement Badge:**  
  `Version 2.0.0 is live on Firefox Add-ons & Edge Store` (Clickable chip linking to release notes).
* **Main Headline:**  
  `Never Guess a UIU Course Code Again.`
* **Sub-headline:**  
  `The intelligent academic companion for United International University. Automatically decode cryptic course codes into full names on UCAM and eLMS, trace prerequisite flowcharts, and eliminate exam routine clashes.`
* **Smart Browser-Detecting CTA Button:**
  * Use a small JavaScript snippet that reads `navigator.userAgent`:
    * If **Firefox**: Display `Add to Firefox — It's Free` (links directly to AMO).
    * If **Edge**: Display `Get for Microsoft Edge` (links to Edge Add-ons).
    * If **Chrome / Opera / Brave / Other**: Display `Download for Chromium (v2.0.0)` with a small link beneath: *"Also available on Firefox & Edge"*.
* **Secondary Button:**  
  `View Source on GitHub` (Outlined button with GitHub Octocat icon).
* **Key Proof Badges:**  
  `100% Offline • Zero Telemetry • Covers All Departments (CSE, EEE, BBA, Civil, Data Science)`
* **Hero Image Mockup:**  
  A prominent browser frame mockup showing an official UCAM routine table with course codes magically expanded into rich, clear titles.  
  *(Use placeholder: `assets/img/extension/ucam/class-routine/inline.png`)*.

---

### Section 3: Interactive Display Modes Showcase
Provide an interactive tab switcher allowing students to test the three distinct display modes before installing:

* **Tab 1: Inline Mode (Default)**
  * *Description:* Expands course codes directly in the document flow. Great for reading routines and exam schedules at a glance.
  * *Live Demo Text:* `CSE 1110` expands to `CSE 1110 (Introduction to Computer Systems)`.
  * *Associated Image:* `assets/img/extension/ucam/class-routine/inline.png`
* **Tab 2: Tooltip Mode**
  * *Description:* Keeps tables ultra-compact with subtle dotted underlines. Hovering reveals a high-contrast card with title, credits, exam slot, and prerequisites.
  * *Live Demo Text:* Hovering `CSE 1110` displays a sleek floating card: *[Core • 1.0 Cr • Intro to Computer Systems]*.
  * *Associated Image:* `assets/img/extension/ucam/class-routine/tooltip-course-card.png`
* **Tab 3: Highlight Mode**
  * *Description:* Applies a soft colored badge around detected course codes for rapid visual scanning across dense advising grids.
  * *Associated Image:* `assets/img/extension/ucam/class-routine/highlight.png`

---

### Section 4: Core Capabilities (Feature Grid)
A 6-card responsive feature grid (3 columns on desktop, 2 on tablet, 1 on mobile):

1. **Smart Exam Clash Detector**
   * *Icon:* Calendar / Alert Triangle
   * *Copy:* Add your enrolled trimester courses to generate your personalized exam timetable. Instant alerts flag date and timeslot collisions (e.g. Day 4 T2) before registration closes.
   * *Preview Image Placeholder:* `assets/img/extension/light/exam-clash.png`

2. **Bidirectional Prerequisite Roadmaps**
   * *Icon:* Git Branch / Flowchart
   * *Copy:* Trace academic progression trees backward to see foundational dependencies, or forward to discover advanced electives unlocked downstream.
   * *Preview Image Placeholder:* `assets/img/extension/light/prerequisite-roadmap.png`

3. **UCAM Attendance Analytics Integration**
   * *Icon:* Bar Chart / Trending Up
   * *Copy:* Directly enriches UCAM attendance Highcharts. Hover over attendance bars to inspect present, absent, and safe-skip projections alongside course titles.
   * *Preview Image Placeholder:* `assets/img/extension/ucam/attendance/attendance-bar-details.png`

4. **University-Wide Course Catalog**
   * *Icon:* Search / Book Open
   * *Copy:* Instant offline search across all academic departments (CSE, EEE, Civil, BBA, Data Science). Filter by credit count, prerequisites, or exam day.
   * *Preview Image Placeholder:* `assets/img/extension/light/catalog.png`

5. **Personal Course Manager & JSON Export**
   * *Icon:* Sliders / Download
   * *Copy:* Add custom elective sections, track your current trimester registrations, and export your timetable as JSON or Markdown for easy sharing.
   * *Preview Image Placeholder:* `assets/img/extension/light/catalog-export-full.png`

6. **100% Offline & Isolated Client Privacy**
   * *Icon:* Shield Check / Lock
   * *Copy:* Runs strictly on your machine. Zero tracking scripts, zero remote databases, and zero analytics. Your academic data never leaves your browser profile.
   * *Preview Image Placeholder:* `assets/img/extension/light/settings.png`

---

### Section 5: Step-by-Step Installation Matrix
Tabs or cards for different browser environments:

* **Tab 1: Mozilla Firefox**
  1. Click the official [Firefox Add-ons Store](https://addons.mozilla.org/en-US/firefox/addon/uiu-course-code-decoder/) link.
  2. Click **Add to Firefox**.
  3. Confirm the permission prompt. The extension pins automatically.
* **Tab 2: Microsoft Edge**
  1. Open the [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/uiu-course-code-decoder/dnahpleadipkgknggmeeljcnmhcodpgk?hl=en-US) page.
  2. Click **Get** and then **Add extension**.
* **Tab 3: Google Chrome / Opera / Brave (Developer Mode Load)**
  1. Download [`uiu-course-code-decoder-v2.0.0.zip`](https://github.com/litch07/uiu-course-decoder/releases/latest/download/uiu-course-code-decoder-v2.0.0.zip) and extract it.
  2. Open `chrome://extensions/` (or `opera://extensions/`).
  3. Enable **Developer mode** toggle in the top-right.
  4. Click **Load unpacked** in the row below.
  5. Select the extracted folder that contains `manifest.json`.
  6. Confirm the selection by clicking **Select Folder** on Windows.

  Display the Chrome and Windows screenshots below the instructions in a single column.

---

### Section 6: Frequently Asked Questions (FAQ)
Interactive accordion with these exact questions:

* **Q: Does this extension send my grades or student ID to any server?**  
  *A:* **No.** The extension does not have an external server or telemetry. All course decoding, attendance analytics, and schedule planning happen 100% locally on your device within `chrome.storage.local`.

* **Q: Does it work inside published Google Sheets exam routines?**  
  *A:* **Yes.** The extension detects course codes in exam routines published as HTML (links containing /pubhtml), including routines embedded in UCAM. Hover over a detected code to see the course name and available details. Support is limited to the published view. A regular Google Sheets link shared with Viewer access uses a different grid that the extension cannot read.

* **Q: Will it break charts, graphs, or editable inputs on UCAM?**  
  *A:* **No.** The DOM parser utilizes non-destructive `TreeWalker` algorithms that explicitly bypass SVG graphics, canvas elements, input fields, and password fields.

* **Q: How do I toggle the extension off quickly?**  
  *A:* Press the global keyboard shortcut **Alt + Shift + D** to instantly toggle decoding on or off for the active tab.

* **Q: What if a course code is missing or a curriculum changes?**  
  *A:* Use **Suggest this update** in the extension to open a prefilled GitHub issue. Review it and add your source before submitting.

---

### Section 7: Footer
* **Left:** UIU Course Code Decoder logo, copyright notice, MIT License badge.
* **Middle Columns:**
  * **Product:** Features, Display Modes, Exam Planner, Manual.
  * **Community:** GitHub Repository, Report an Issue, Suggest a Course, Changelog.
  * **Official:** Privacy Policy, Security Architecture, Firefox Add-on, Edge Add-on.
* **Disclaimer:**  
  *“UIU Course Code Decoder is an open-source, student-led community project and is not officially affiliated with, maintained by, or endorsed by United International University (UIU).”*
* **Maintainer Tag:**  
  *Crafted by Sadid Ahmed ([@litch07](https://github.com/litch07)).*

---

## 4. Visual Assets & Screenshot Reference Catalog

When implementing the website, developers and models should place image tags referencing these paths (or use responsive placeholders with the indicated aspect ratios and labels):

| Image Asset Filename | Recommended Section | Aspect Ratio / Size | Visual Description / Alt Text |
| :--- | :--- | :--- | :--- |
| `icons/icon128.png` | Navbar & Hero Brand Icon | `128x128` (1:1) | Official high-resolution extension icon |
| `assets/img/extension/ucam/class-routine/inline.png` | Hero Mockup / Display Modes | `480x600` (Portrait) | Course names and details shown inline in the UCAM class routine |
| `assets/img/extension/ucam/class-routine/tooltip-course-card.png` | Display Modes (Tooltip) | `480x600` (Portrait) | Software Engineering course card open over the UCAM class routine |
| `assets/img/extension/ucam/class-routine/highlight.png` | Display Modes (Highlight) | `480x600` (Portrait) | Recognized course codes marked with a pale orange highlight |
| `assets/img/extension/light/home.png` | Capabilities / Dashboard | `720x1000` (Mobile/Popup) | Popup Home tab with master switch, mode selector, and quick search |
| `assets/img/extension/light/exam-clash.png` | Exam Clash Planner Card | `720x1000` (Mobile/Popup) | My Courses highlights Day 5 and marks the courses whose exam times overlap |
| `assets/img/extension/light/catalog.png` | Course Catalog Card | `720x1000` (Mobile/Popup) | Searchable course catalog across UIU departments with credit tags |
| `assets/img/extension/light/prerequisite-roadmap.png` | Prerequisite Roadmap Card | `720x1000` (Mobile/Popup) | Prerequisite stages for System Analysis and Design |
| `assets/img/extension/ucam/attendance/attendance-bar-details.png` | Attendance Integration Card | `480x456` (Landscape) | UCAM attendance chart with course details and attendance counts |
| `assets/img/extension/light/settings.png` | Privacy & Settings Card | `720x1000` (Mobile/Popup) | Appearance preference and the list of websites enabled for decoding |
| `assets/img/extension/light/catalog-export-full.png` | Course Manager / Export Card | `720x1000` (Mobile/Popup) | JSON export dialog with the full catalog selected |
| `assets/img/installation/chrome-developer-mode-enable.png` | Install guide, steps 3–4 | `1200x400` (3:1) | Chrome Extensions with Developer mode and Load unpacked highlighted |
| `assets/img/installation/chrome-developer-mode-load-unpacked.png` | Install guide, steps 5–6 | `1200x400` (3:1) | Windows folder picker close-ups of the extracted folder and Select Folder button |

### Developer Instruction for Image Placeholders:
If raw images are not directly served during the initial frontend draft, use semantic HTML figures with CSS glassmorphism frames and clear fallback captions:
```html
<figure class="mockup-frame">
  <img src="assets/img/extension/ucam/class-routine/inline.png"
       alt="Inline mode decoding course codes on UCAM" 
       loading="lazy" 
       onerror="this.parentElement.classList.add('placeholder-active')">
  <figcaption>Inline Mode: Translates course codes directly inside active routines</figcaption>
</figure>
```

---

## 5. Technical Implementation Guidelines

1. **Lightweight & Dependency-Free:**  
   Build the website using semantic HTML5, clean CSS (Tailwind CSS CDN or vanilla CSS variables), and lightweight vanilla JavaScript. No heavy frontend frameworks (React, Vue, Angular) are needed for a fast, SEO-friendly landing page.
2. **Dynamic Browser Detection Script:**  
   Include this clean, fail-safe detection helper in the page scripts:
   ```javascript
   function detectBrowser() {
     const ua = navigator.userAgent;
     if (ua.includes("Firefox/")) return "firefox";
     if (ua.includes("Edg/")) return "edge";
     if (ua.includes("OPR/") || ua.includes("Opera/")) return "opera";
     if (ua.includes("Chrome/")) return "chrome";
     return "other";
   }
   ```
3. **SEO & Social Share Metadata:**
   The `<head>` must include OpenGraph and Twitter Card tags:
   * Title: `UIU Course Code Decoder — Decode Courses, Map Prerequisites, Avoid Clashes`
   * Description: `Free, open-source, privacy-first browser extension for United International University (UIU) students. Expands course codes on UCAM and eLMS, traces prerequisite trees, and calculates exam routines.`
   * OpenGraph Type: `website`
   * Image: `assets/img/extension/light/home.png`
4. **Accessibility (WCAG 2.1 AA):**
   * Proper `aria-expanded` and `aria-controls` attributes for accordions and mobile menus.
   * High color contrast ratios on all text elements (minimum 4.5:1).
   * Visual `:focus-visible` focus rings on all interactive buttons and links.

---

*(This specification is ready to be shared with Gemini 3.1 Pro or any frontend engineer to generate the complete website code).*

