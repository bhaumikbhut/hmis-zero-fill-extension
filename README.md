# HMIS Blank Zero Filler

A small Chrome extension for the HMIS Monthly Service Delivery page. It adds a floating button that visits the Part tabs and fills **blank, editable inputs in each section's month-value column** with `0`.

It does not change existing entries, calculated/disabled fields, Remarks, or submit the form. It returns to the section that was open when you clicked the button. Check the values before using HMIS's Submit button.

The extension reads and updates HMIS form fields locally in the browser. It does not send, store, or share form data. See [PRIVACY.md](PRIVACY.md).

## Install in Chrome

1. Open `chrome://extensions`.
2. Turn on **Developer mode**.
3. Select **Load unpacked** and choose this `hmis-zero-fill-extension` folder.
4. Open or reload `https://www.hmis.mohfw.gov.in/#!/monthlyConsolidated_new2`.

## Updating an existing unpacked install

After changing the extension files, open `chrome://extensions`, select the
extension's **Reload** button, then reload the HMIS form tab. Save any HMIS
changes before reloading that tab.

The extension requests no broad browser permissions. Chrome may show the site access associated with the content script when loading the unpacked extension.
