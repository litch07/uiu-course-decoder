# Extension website

The [landing page](index.html) helps students choose an installation method, compare display modes, and report problems by email or GitHub. The [student manual](manual.html) covers setup, reading routines, planning courses and exams, managing the catalog, and troubleshooting.

## Update the site

- Edit the pages in this folder. The site uses shared styles and JavaScript, with [manual-specific styles](manual.css) for the guide.
- Reuse screenshots from the [repository’s image folder](../assets/img/). Reference them with relative paths such as `assets/img/extension/light/welcome.png`. For a light and dark pair, put the dark image path in the `data-dark-src` attribute.
- Keep the student manual and the [GitHub manual](../MANUAL.md) aligned with the labels and behavior in the extension.

## Preview locally

With Python 3 installed, run these commands from the repository root.

```sh
python scripts/build_website.py
python -m http.server 8000 --bind 127.0.0.1 --directory dist/website
```

Open the [landing page](http://127.0.0.1:8000/) and [student manual](http://127.0.0.1:8000/manual.html). The [build script](../scripts/build_website.py) copies both pages, their styles and script, and their referenced assets into `dist/website`. Rerun the build and refresh the browser after each edit.

Before publishing, check both themes at phone and desktop widths. Try the install links, open the manual and a full-size screenshot, and verify that the navigation highlights the current section. Check that the reporting buttons open the expected destinations and copy the address.

## Publish on GitHub Pages

1. In **Settings → Pages**, set the source to **GitHub Actions**. [GitHub’s setup instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
2. If branch rules apply in **Settings → Environments → github-pages**, allow deployments from `main` and from `website/landing-page` if you plan to deploy before merging.
3. Push a website change or merge the website pull request into `main`. The [Deploy extension website workflow](../.github/workflows/deploy-website.yml) publishes `dist/website` when website files change on either branch.
4. In **Actions**, open the latest run. If setup failed with **Get Pages site failed**, check that the source is **GitHub Actions**, then select **Re-run jobs → Re-run all jobs**. After the workflow is on `main`, you can also start a fresh deployment with **Run workflow**.
5. Follow the deployment URL in the successful run. Verify the landing page and manual there before adding public links to the [project README](../README.md).

The default project URL is `https://litch07.github.io/uiu-course-decoder/`. The manual is at `manual.html` under that URL. If the repository uses a custom domain, use the deployment URL shown in **Actions**.
