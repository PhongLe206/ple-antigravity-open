---
name: agk-show-off
description: "Create a self-contained HTML showcase with local screenshots"
category: engineering
keywords: ["show-off"]
---
# Create a self-contained HTML showcase with local screenshots

## Local procedure

From the plugin root, use the following example with your own paths.

~~~sh
python scripts/studio.py showcase first.png second.png --subject "Project" --theme portfolio --output gallery.html
~~~

Choose a theme and capture local HTML sections with studio.py capture page.html --output shots. Arrange the images in narrative order. Inspect the gallery offline and check for confidential data and missing images before publishing.
