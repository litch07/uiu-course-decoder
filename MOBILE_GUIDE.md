# Mobile Extension Engineering & Deployment Guide

> **Document Version:** 1.0.0  
> **Target Platforms:** Mozilla Firefox for Android & Microsoft Edge for Android  
> **Status:** Specification & Implementation Roadmap for Mobile Runtimes  
> **Applies to:** UIU Course Code Decoder v2.0+

---

## 1. Executive Summary & Mobile Landscape

While desktop browsers dominate traditional extension usage, university students frequently check course routines, grades, and advising schedules on **smartphones**. Both **Mozilla Firefox** and **Microsoft Edge** now officially support WebExtensions on Android.

| Browser | Extension Engine | Store Channel | Manifest Type Required | Current Mobile Support Status |
| :--- | :--- | :--- | :--- | :--- |
| **Mozilla Firefox for Android** | GeckoView (Fenix) | Mozilla Add-ons (AMO) | MV3 (`gecko_android` declared) | Full public ecosystem (General Availability) |
| **Microsoft Edge for Android** | Chromium Mobile | Microsoft Edge Add-ons | MV3 (`service_worker`) | Rolling rollout / Developer flag support |

This guide outlines the architectural, UX, and store configuration steps required to optimize and distribute **UIU Course Code Decoder** across mobile devices.

---

## 2. Platform 1: Mozilla Firefox for Android

Mozilla Firefox for Android features an open extension ecosystem where any approved add-on can be installed directly from `addons.mozilla.org` (AMO) onto a phone.

### 2.1 Manifest Configuration
To make the add-on visible and installable on Android devices, Mozilla requires the `gecko_android` property within `browser_specific_settings` in `manifest.json`:

```json
{
  "manifest_version": 3,
  "browser_specific_settings": {
    "gecko": {
      "id": "uiu-course-decoder@ssadidahmed01",
      "strict_min_version": "142.0"
    },
    "gecko_android": {
      "strict_min_version": "142.0"
    }
  }
}
```

* **`gecko_android.strict_min_version`**: Declares the minimum Android Firefox version supported. Setting this to match desktop or `120.0+` ensures compatibility with modern GeckoView WebExtension APIs.
* **AMO Flag**: When submitting or updating the add-on in the AMO Developer Hub, ensure the **Android** platform compatibility checkbox is enabled under the listing settings.

### 2.2 Background Script Architecture on Firefox Android
* Firefox MV3 on mobile utilizes non-persistent background event scripts (`"background": { "scripts": ["background.js"] }`).
* Ensure state persistence uses `browser.storage.local` rather than in-memory global variables, as mobile operating systems aggressively suspend background workers to conserve battery.

### 2.3 How to Test on Real Android Hardware
1. Install **Firefox for Android** (Release, Beta, or Nightly) from Google Play.
2. Open the browser and navigate to the public listing:  
   `https://addons.mozilla.org/en-US/firefox/addon/uiu-course-code-decoder/`
3. Tap the blue **Add to Firefox** button.
4. Confirm permissions in the native Android bottom sheet.
5. Navigate to `ucam.uiu.ac.bd` to verify DOM decoding.
6. Open the extension popup via Firefox's **Three-dot Menu (⋮) → Extensions → UIU Course Code Decoder**.

---

## 3. Platform 2: Microsoft Edge for Android

Microsoft Edge for Android is built on Chromium and has introduced extension support directly powered by the desktop **Microsoft Edge Add-ons Store**.

### 3.1 Manifest Compatibility
Edge mobile strictly adheres to standard Chromium Manifest V3:
* **Background Context:** Requires `"background": { "service_worker": "background.js" }`.
* **Disallowed Properties:** Do not include `"background.scripts"` in the Chromium package, as Chromium mobile will reject it with `'background.scripts' requires manifest version of 2 or lower`.
* **Permissions:** Edge mobile natively supports `storage`, `activeTab`, `scripting`, and `tabs`.

### 3.2 Enabling Extensions in Edge Mobile (Testing & User Guide)
In current stable and preview builds of Edge for Android:
1. Open Edge on Android.
2. In the URL bar, type:
   ```text
   edge://flags
   ```
3. Search for:
   ```text
   #edge-extensions-android
   ```
4. Set the flag to **Enabled** and restart the browser.
5. Alternatively, open **Menu (☰) → Settings → Developer options (or Extensions)** and toggle extension support.
6. Visit the [Microsoft Edge Add-ons Store](https://microsoftedge.microsoft.com/addons/detail/uiu-course-code-decoder/dnahpleadipkgknggmeeljcnmhcodpgk?hl=en-US) on mobile to install.

---

## 4. Mobile UX & Interaction Challenges

Desktop browser extensions assume a mouse pointer, a physical keyboard, and a wide 1080p+ display. Mobile runtimes require specific adaptations:

### 4.1 Touch vs. Mouse Hover (The #1 Mobile Challenge)
* **Desktop Behavior:** Hovering over a course code with a mouse opens a tooltip card without clicking.
* **Mobile Reality:** Touchscreens have no native hover state. Tapping a link or text node triggers click/focus events.

#### Solutions by Display Mode:
1. **Inline Mode (Recommended Mobile Default):**
   * Automatically replaces or appends full titles directly into table cells (e.g., `CSE 1110 (Introduction to Computer Systems)`).
   * **Why it shines on mobile:** Requires zero tapping or hovering. Students can read routine schedules immediately upon scrolling.
2. **Tooltip & Highlight Modes (Tap-to-Inspect):**
   * Implement a tap-to-toggle mechanism in `content.js`:
     * First tap on a decoded code opens the detail card.
     * Tapping outside or tapping another code closes the open card.
     * Ensure the touch hit area has a minimum touch target of **44 × 44 pixels** to prevent accidental clicks.

### 4.2 Popup Responsiveness (`popup.css`)
On desktop, `popup.html` has fixed dimensions:
```css
/* Desktop fixed dimensions */
html, body {
  width: 360px;
  height: 500px;
  max-height: 500px;
  overflow: hidden;
}
```

On mobile, the extension popup renders inside a mobile bottom sheet or a full tab. If hardcoded to a fixed desktop width, it can cause horizontal clipping on 320px–360px phone viewports.

#### Responsive CSS Patch:
Add this media query to `popup.css`:

```css
@media (max-width: 480px), (hover: none) and (pointer: coarse) {
  html, body {
    width: 100vw;
    height: 100vh;
    max-height: 100vh;
    border-radius: 0;
  }

  /* Expand navigation tabs for comfortable touch targets */
  .tab-btn, .nav-item {
    min-height: 48px;
    padding: 12px 16px;
    font-size: 15px;
  }

  /* Improve tap targets for search inputs and action buttons */
  input[type="text"], button {
    min-height: 44px;
  }
}
```

### 4.3 Screen-Edge Viewport Clamping
When viewing large advising spreadsheets or UCAM tables, students pinch-zoom and pan horizontally.
* Ensure floating tooltip cards calculate screen boundaries dynamically using `window.innerWidth` and `window.scrollX`.
* The card must clamp its X position so it never renders off the left or right edges of mobile screens.

### 4.4 Alternative to Keyboard Shortcuts
* On desktop, `Alt + Shift + D` toggles the extension on/off.
* Smartphones do not have physical `Alt` or `Shift` keys.
* Ensure all critical toggles are accessible via:
  1. The extension popup UI from the browser's extension menu.
  2. The quick-access switch on the Home tab.

---

## 5. Technical Implementation Checklist for Next Release

When packaging the next version (v2.0.1 or future update), complete this checklist:

- [ ] **Manifest Update (Firefox):** Add `"gecko_android": { "strict_min_version": "142.0" }` to `browser_specific_settings`.
- [ ] **CSS Responsiveness:** Add `@media (max-width: 480px)` rule to `popup.css` for full-width touch display.
- [ ] **Touch Event Binding:** Verify `touchstart` / `pointerdown` events in `content.js` dismiss active tooltip cards when tapping outside.
- [ ] **AMO Listing Setting:** Verify the "Android" checkbox is enabled in Mozilla Developer Hub.
- [ ] **Physical Device Verification:**
  - [ ] Test on Firefox for Android (verify UCAM routine decoding and popup tab view).
  - [ ] Test on Edge for Android (verify `service_worker` initialization and popup display).

---

## 6. Remote Debugging Mobile Extensions

To inspect logs and DOM elements on a mobile device from your desktop:

### For Firefox for Android:
1. Enable **USB Debugging** in Android Developer Options.
2. In Firefox Android: Go to **Settings → About Firefox** → Tap the Firefox logo 7 times to enable developer tools → Enable **Remote debugging via USB**.
3. Connect the phone to your PC via USB cable.
4. On Desktop Firefox, navigate to:
   ```text
   about:debugging#/setup
   ```
5. Click **Connect** next to your Android device to inspect extension background scripts and content scripts in real-time.

### For Microsoft Edge for Android:
1. Connect your Android phone to your PC via USB with USB Debugging enabled.
2. Open desktop Edge or Chrome and navigate to:
   ```text
   edge://inspect/#devices
   ```
   *(or `chrome://inspect/#devices`)*.
3. Locate the Edge mobile tab running `ucam.uiu.ac.bd` and click **Inspect** to access Chrome DevTools for the mobile session.

