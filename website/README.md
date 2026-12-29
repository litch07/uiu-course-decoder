# Extension website

The [landing page](index.html) helps students choose an installation method, compare the three display modes for course codes, and report problems. The [guide](guide/) has ten short pages. The info buttons of the extension open them, so keep their file names and the section names `problems`, `alerts`, and `backup`.

## Update the site

- Edit `index.html`, or a page of the guide in `guide/`. A guide page holds only its sections; `guide/_page.html` is the frame around them. The titles and the order are in the [build script](../scripts/build_website.py).
- In the guide, write a name from the extension in `<strong>` and a name from another website or app in `<b>`. A test checks that every `<strong>` name exists in the extension.
- Place a picture of the extension with `[[shot classes|What it shows]]` and a wide one with `[[wide ucam/card|What it shows]]` or `[[wide light/plan|What it shows]]`. They are in the [repository’s image folder](../assets/img/extension/), and every picture in `light` needs one in `dark`.
- Write the steps first and place the picture after them. Put the text beside a `shot` in `<div class="guide-text">`, and short parts with their own title in `<div class="guide-parts">`.
- A phone shows only a part of a wide picture. When `assets/img/site/` has a `<name>-phone.png`, the phone shows that one. Otherwise set the part under `pic-<name>` at the end of `manual.css`.
- `manual.html` only leads to the guide. Version 2.2.0 of the extension and older links still open it.
- The picture for shared links is `assets/img/site/share.png`, 1200 × 630.
- Use only made-up student data in pictures.

## Preview locally

With Python 3 installed, run these commands from the repository root.

```sh
python scripts/build_website.py
python -m http.server 8000 --bind 127.0.0.1 --directory dist/website
```

Open the [landing page](http://127.0.0.1:8000/) and the [guide](http://127.0.0.1:8000/guide/). The [build script](../scripts/build_website.py) puts the pages together and copies them with their pictures into `dist/website`. It stops when a link, a section, or a picture is missing. Run it again and refresh the browser after each edit.

Before publishing, check both themes at phone and desktop widths. Try the install links, open a page of the guide and a full-size picture, and verify that the navigation highlights the current section. Check that the reporting buttons open the expected destinations and copy the address.

## Publish on GitHub Pages

1. In **Settings → Pages**, set the source to **GitHub Actions**. [GitHub’s setup instructions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site#publishing-with-a-custom-github-actions-workflow)
2. If branch rules apply in **Settings → Environments → github-pages**, allow deployments from `main` and from `website/landing-page` if you plan to deploy before merging.
3. Push a website change or merge the website pull request into `main`. The [Deploy extension website workflow](../.github/workflows/deploy-website.yml) publishes `dist/website` when website files change on either branch.
4. In **Actions**, open the latest run. If setup failed with **Get Pages site failed**, check that the source is **GitHub Actions**, then select **Re-run jobs → Re-run all jobs**. After the workflow is on `main`, you can also start a fresh deployment with **Run workflow**.
5. Follow the deployment URL in the successful run and check the landing page and the guide.

The guide is at `guide/` under the site URL. Publish it before a version of the extension that links to a new page goes to the stores. [Public project website](https://litch07.github.io/uiu-course-decoder/)
