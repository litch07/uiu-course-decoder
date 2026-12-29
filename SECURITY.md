# Security policy

Use the [latest published release](https://github.com/litch07/uiu-course-decoder/releases/latest) when checking whether a security issue still affects the extension.

## Report a vulnerability privately

Open the repository’s [Security advisories page](https://github.com/litch07/uiu-course-decoder/security/advisories) and select **Report a vulnerability** if the option is available. You can also email the maintainer at [ssadidahmed01@gmail.com](mailto:ssadidahmed01@gmail.com).

Include the extension version, browser and operating system, affected feature, and the impact you observed. Describe the conditions needed to see the issue using sample data. Keep technical report details in the private channel and remove student names, IDs, passwords, and private UCAM screenshots from attachments.

The maintainer aims to acknowledge reports within 48 hours and coordinates fixes and disclosure with the reporter. Use [GitHub Issues](https://github.com/litch07/uiu-course-decoder/issues) for ordinary bugs.

## How the extension handles untrusted data

- The decoder runs as a browser content script on enabled sites. It inserts course data as text. The extension ships its scripts with the package.
- Course data downloaded from GitHub is used only if it matches the SHA-256 checksum in `data/meta.json` and passes the same checks as an import.
- Registration PDFs, pasted routines, and the UCAM class schedule are read on the device as plain text. Nothing in them is run.
- UIU’s public exam routines, from UCAM and Google Sheets, are downloaded without your sign-in and read as plain text. A routine whose layout is not recognized is not used, and a new exam slot is saved only when you press **Update exam slots**.
- The import and catalog update paths check JSON structure, duplicate keys, and catalog fields before applying changes. Local imports and downloaded catalog text are checked against a 2 MiB limit.
- The shared catalog validator checks for invalid records, missing prerequisite references, and cycles. [GitHub Actions](.github/workflows/validate-catalog.yml) runs it on pull requests and pushes to `main`.

The [privacy policy](PRIVACY.md) describes browser permissions, local storage, and the requests the extension makes to GitHub, UCAM, and Google Sheets.
